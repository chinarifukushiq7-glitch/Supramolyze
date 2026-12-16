import "./style.css";
// Sample data inlined as strings so it works both on the web and in the
// packaged desktop app (file:// cannot fetch local files).
import sampleMol from "./sample/mol.pdb?raw";
import sampleCPs from "./sample/CPs.pdb?raw";
import samplePaths from "./sample/paths.pdb?raw";
import sampleCPprop from "./sample/CPprop.txt?raw";
import sampleFunc1 from "./sample/func1.cub?raw";
import sampleFunc2 from "./sample/func2.cub?raw";
import { Viewer } from "./viewer";
import { parseCPprop } from "./parseCPprop";
import { parsePdb } from "./parsePdb";
import {
  renderCPInfo,
  buildSelectionTable,
  buildCSV,
  buildExportHTML,
  downloadFile,
  setUnitMode,
  type UnitMode,
} from "./sidebar";
import { ELEMENT_COLORS, schemeColors, type ColorScheme } from "./elements";
import { defaultCPStyles, CP_COLORS } from "./cpTypes";
import { GroupStore } from "./groups";
import { ScatterPlot, DEFAULT_SCATTER, type ScatterConfig } from "./scatter";
import { parseCube, type CubeGrid } from "./parseCube";
import {
  parseAtmdg,
  parseIbsiw,
  type AtmdgData,
  type IbsiwData,
} from "./parseIgmhContrib";
import {
  parseAtomSpec,
  formatAtomSpec,
  computeTypeContributions,
  type AtomSite,
  type InteractionType,
} from "./igmhSites";
import { nciColor01, sequentialHot } from "./nciColorMap";
import { initLang, setLang, getLang, applyStaticTranslations, t } from "./i18n";
import type {
  CPKind,
  CPProperties,
  CPShape,
  CPStyleKind,
  MaterialChoice,
  MaterialOverrides,
  PdbModel,
  Preferences,
} from "./types";

// ----------------------------------------------------------------- state
interface AppData {
  mol?: PdbModel;
  cps?: PdbModel;
  cpProps?: CPProperties[];
  paths?: PdbModel;
}
const data: AppData = {};
let selectMode = false;
const selected = new Map<number, CPProperties>();
const groups = new GroupStore();
let rdgLoadedPoints = 0; // >0 once an output.txt has been parsed for the scatter
// IGMH contribution outputs present on disk / loaded (for status + re-save).
const igmhContribLoaded: { "atmdg.txt": boolean; "IBSIW.txt": boolean; "atmdg.pdb": boolean } = {
  "atmdg.txt": false,
  "IBSIW.txt": false,
  "atmdg.pdb": false,
};

/** Push current group styling into the viewer (re-colors/reshapes members). */
function applyGroupStyles(): void {
  viewer.setGroupStyles(groups.styleByCpNumber());
}

const defaultPrefs: Preferences = {
  backgroundColor: "#000000",
  material: "opaque",
  drawStyle: "ball-stick",
  drawParams: {
    ballAtomScale: 1.0,
    ballBondRadius: 0.12,
    stickRadius: 0.18,
    wireWidth: 1,
    vdwScale: 2.4,
  },
  atomScale: 0.35,
  bondScale: 0.12,
  cpScale: 0.2,
  atomColors: { ...ELEMENT_COLORS },
  atomElementScale: {},
  atomElementVisible: {},
  cpStyles: defaultCPStyles(),
  pathColor: "#888888",
  pathOpacity: 1,
  focusStyle: { color: "#00e5ff", ringScale: 1.9, labelSize: 0.9 },
  selectStyle: { color: "#ffcc00", intensity: 0.9, scale: 1.6 },
  groups: [],
  lighting: { headlight: true, ambient: 0.6, key: 0.9, hemisphere: 0.5 },
  fog: { enabled: false, density: 0.03 },
  materialOverrides: { mol: "inherit", NCP: "inherit", BCP: "inherit", RCP: "inherit", CCP: "inherit" },
};
const prefs: Preferences = structuredClone(defaultPrefs);

// ----------------------------------------------------------------- viewer
const canvas = document.getElementById("scene") as HTMLCanvasElement;
const viewer = new Viewer(canvas, prefs, {
  onCPClick: (cp, number) => {
    renderCPInfo(cp, number);
  },
  onCPDoubleClick: (cp, number) => {
    if (number < 0) return;
    toggleSelection(cp, number);
  },
  onMeasure: (dist, a, b) => {
    const el = document.getElementById("measure-hint")!;
    el.hidden = false;
    el.textContent = `${t("measure.distance")} ${a} – ${b} : ${dist.toFixed(3)} Å（${t("measure.again")}）`;
  },
  onBondPick: (step) => {
    const hint = document.getElementById("bond-hint")!;
    const span = hint.querySelector("span")!;
    span.textContent = step === 1 ? t("view.bondPick2") : t("view.bondHint");
  },
  onBondAdded: () => {
    updateFileStatus();
  },
  onPick: (what) => {
    handleClipPick(what);
  },
});

// ----------------------------------------------------------------- tabs
// Only buttons with a data-tab drive the tab panels (excludes lang-toggle, bond).
const tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>(".tab-btn[data-tab]"));
const panels = Array.from(document.querySelectorAll<HTMLElement>(".tab-panel"));
let activeTab: string | null = "file";
function setTab(tab: string | null): void {
  activeTab = tab;
  tabButtons.forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  panels.forEach((p) => (p.hidden = p.dataset.panel !== tab));
}
tabButtons.forEach((b) =>
  b.addEventListener("click", () => setTab(activeTab === b.dataset.tab ? null : b.dataset.tab!)),
);
setTab("file");

// ----------------------------------------------------------------- file load
const dropZone = document.getElementById("drop-zone")!;
const folderInput = document.getElementById("folder-input") as HTMLInputElement;
const fileInput = document.getElementById("file-input") as HTMLInputElement;

folderInput.addEventListener("change", () => handleFiles(folderInput.files));
fileInput.addEventListener("change", () => handleFiles(fileInput.files));

["dragenter", "dragover"].forEach((ev) =>
  dropZone.addEventListener(ev, (e) => {
    e.preventDefault();
    dropZone.classList.add("dragover");
  }),
);
["dragleave", "drop"].forEach((ev) =>
  dropZone.addEventListener(ev, (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");
  }),
);
dropZone.addEventListener("drop", (e) => {
  const dt = (e as DragEvent).dataTransfer;
  if (dt?.files) handleFiles(dt.files);
});

async function handleFiles(files: FileList | null): Promise<void> {
  if (!files) return;
  for (const file of Array.from(files)) {
    const name = file.name.toLowerCase();
    // Large RDG scatter file: parse in a worker, don't read it on the main thread.
    if (name.includes("output") && name.endsWith(".txt")) {
      void loadRDG(file);
      continue;
    }
    // cube files. Route IGMH cubes (dg*/sl2r) to the IGMH store; everything
    // else is an NCI cube (func1 = sign(λ2)ρ, func2 = RDG).
    if (name.endsWith(".cub") || name.endsWith(".cube")) {
      const igmhKey = igmhCubeKeyFromName(name);
      if (igmhKey) void loadIgmhCube(file, igmhKey);
      else void loadCube(file, name.includes("func2") || name.includes("rdg") ? "func2" : "func1");
      continue;
    }
    // IGMH contribution outputs: parse the δg / IBSIW tables (don't misroute
    // them as molecule/CPprop). atmdg.pdb carries per-atom δg in Occupancy.
    if (name === "atmdg.txt") {
      igmhContrib.atmdg = parseAtmdg(await file.text());
      igmhContribLoaded["atmdg.txt"] = true;
      renderContribTables();
      renderTypeResults();
      applyAtomColoring();
      continue;
    }
    if (name === "ibsiw.txt") {
      igmhContrib.ibsiw = parseIbsiw(await file.text());
      igmhContribLoaded["IBSIW.txt"] = true;
      renderContribTables();
      renderTypeResults();
      continue;
    }
    if (name === "atmdg.pdb") {
      igmhContribLoaded["atmdg.pdb"] = true;
      loadAtmdgPdb(await file.text());
      applyAtomColoring();
      continue;
    }
    const text = await file.text();
    if (name.endsWith("cpprop.txt") || name === "cpprop.txt") {
      data.cpProps = parseCPprop(text);
    } else if (name.includes("cps") && name.endsWith(".pdb")) {
      data.cps = parsePdb(text);
    } else if (name.includes("path") && name.endsWith(".pdb")) {
      data.paths = parsePdb(text, { asPaths: true });
    } else if (name.endsWith(".pdb")) {
      // treat any other .pdb as the molecule (e.g. mol.pdb)
      data.mol = parsePdb(text);
    } else if (name.endsWith(".txt")) {
      data.cpProps = parseCPprop(text);
    }
  }
  rebuildScene();
  updateFileStatus();
}

function updateFileStatus(): void {
  const root = document.getElementById("file-status")!;
  const entry = (label: string, ok: boolean, detail = "") =>
    `<li class="${ok ? "ok" : "missing"}">${label}${ok && detail ? ` (${detail})` : ""}</li>`;
  const dim = (g: CubeGrid | null) => (g ? `${g.nx}×${g.ny}×${g.nz}` : "");

  // One group = a heading + a <ul> of entries, tagged loaded/partial/empty so
  // the user can see at a glance which analyses have data loaded.
  const group = (titleKey: string, entries: string, anyOk: boolean, allOk: boolean) => {
    const state = allOk ? "loaded" : anyOk ? "partial" : "empty";
    return (
      `<div class="fs-group ${state}">` +
      `<div class="fs-head">${t(titleKey)}</div>` +
      `<ul>${entries}</ul>` +
      `</div>`
    );
  };

  // AIM (QTAIM) files.
  const aim = [
    { ok: !!data.mol, html: entry("mol.pdb", !!data.mol, data.mol ? `${data.mol.atoms.length} atoms` : "") },
    { ok: !!data.cps, html: entry("CPs.pdb", !!data.cps, data.cps ? `${data.cps.atoms.length} CPs` : "") },
    { ok: !!data.paths, html: entry("paths.pdb", !!data.paths, data.paths ? `${data.paths.atoms.length} pts / ${data.paths.polylines?.length ?? 0} paths` : "") },
    { ok: !!data.cpProps, html: entry("CPprop.txt", !!data.cpProps, data.cpProps ? `${data.cpProps.length} CPs` : "") },
  ];
  // NCI files.
  const nci = [
    { ok: rdgLoadedPoints > 0, html: entry("output.txt", rdgLoadedPoints > 0, rdgLoadedPoints > 0 ? `${rdgLoadedPoints.toLocaleString()} pts` : "") },
    { ok: !!cubeFunc1, html: entry("func1.cub", !!cubeFunc1, dim(cubeFunc1)) },
    { ok: !!cubeFunc2, html: entry("func2.cub", !!cubeFunc2, dim(cubeFunc2)) },
  ];
  // IGMH files (δg cubes + colour + contribution outputs).
  const igmh = [
    { ok: !!igmhCubes.dg_inter, html: entry("dg_inter.cub", !!igmhCubes.dg_inter, dim(igmhCubes.dg_inter)) },
    { ok: !!igmhCubes.dg_intra, html: entry("dg_intra.cub", !!igmhCubes.dg_intra, dim(igmhCubes.dg_intra)) },
    { ok: !!igmhCubes.dg, html: entry("dg.cub", !!igmhCubes.dg, dim(igmhCubes.dg)) },
    { ok: !!igmhCubes.sl2r, html: entry("sl2r.cub", !!igmhCubes.sl2r, dim(igmhCubes.sl2r)) },
    { ok: igmhContribLoaded["atmdg.txt"], html: entry("atmdg.txt", igmhContribLoaded["atmdg.txt"]) },
    { ok: igmhContribLoaded["IBSIW.txt"], html: entry("IBSIW.txt", igmhContribLoaded["IBSIW.txt"]) },
    { ok: igmhContribLoaded["atmdg.pdb"], html: entry("atmdg.pdb", igmhContribLoaded["atmdg.pdb"]) },
  ];
  const sum = (arr: { ok: boolean; html: string }[]) => ({
    any: arr.some((e) => e.ok),
    all: arr.every((e) => e.ok),
    html: arr.map((e) => e.html).join(""),
  });
  const a = sum(aim), n = sum(nci), i = sum(igmh);
  root.innerHTML =
    group("file.statusAim", a.html, a.any, a.all) +
    group("file.statusNci", n.html, n.any, n.all) +
    group("file.statusIgmh", i.html, i.any, i.all);
}

function rebuildScene(): void {
  if (data.mol) viewer.setMolecule(data.mol);
  if (data.cps) viewer.setCPs(data.cps, data.cpProps ?? []);
  if (data.paths) viewer.setPaths(data.paths);
  applyGroupStyles();
  applySelectionToViewer();
  renderGroups();
  renderLegend();
  renderCPList();
  renderRangeGroupSelect();
}

// ----------------------------------------------------------------- layer toggles
const layerToggles: Array<[string, () => void]> = [
  ["toggle-mol", () => viewer.setLayerVisible("mol", checkbox("toggle-mol"))],
  ["toggle-paths", () => viewer.setLayerVisible("paths", checkbox("toggle-paths"))],
  ["toggle-ncp", () => viewer.setCPKindVisible("NCP", checkbox("toggle-ncp"))],
  ["toggle-bcp", () => viewer.setCPKindVisible("BCP", checkbox("toggle-bcp"))],
  ["toggle-rcp", () => viewer.setCPKindVisible("RCP", checkbox("toggle-rcp"))],
  ["toggle-ccp", () => viewer.setCPKindVisible("CCP", checkbox("toggle-ccp"))],
];
for (const [id, fn] of layerToggles) {
  document.getElementById(id)!.addEventListener("change", () => {
    fn();
    renderLegend();
    recordHistory();
  });
}
function checkbox(id: string): boolean {
  return (document.getElementById(id) as HTMLInputElement).checked;
}

// Overlay atom numbers (mol.pdb / atmdg.pdb serials) on the molecule.
document.getElementById("toggle-atomnum")!.addEventListener("change", () => {
  viewer.setAtomNumbers(checkbox("toggle-atomnum"));
  recordHistory();
});

// ----------------------------------------------------------------- preferences
function wirePref(id: string, apply: (v: string) => void): void {
  const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement;
  el.addEventListener("input", () => {
    apply((el as HTMLInputElement).value);
    reapplyPrefs();
  });
}
wirePref("pref-bg", (v) => (prefs.backgroundColor = v));
wirePref("pref-material", (v) => (prefs.material = v as Preferences["material"]));

// Projection: perspective (depth) vs orthographic — applied directly on the viewer.
document.getElementById("pref-projection")!.addEventListener("change", (e) => {
  viewer.setProjection((e.target as HTMLSelectElement).value as "perspective" | "orthographic");
});

// Molecule drawing style + its per-style tuning rows.
function showDrawParams(style: string): void {
  document.querySelectorAll<HTMLElement>(".draw-params").forEach((el) => {
    el.hidden = el.dataset.draw !== style;
  });
}
document.getElementById("pref-draw-style")!.addEventListener("change", (e) => {
  prefs.drawStyle = (e.target as HTMLSelectElement).value as Preferences["drawStyle"];
  showDrawParams(prefs.drawStyle);
  reapplyPrefs();
});

// Per-style tuning sliders.
wirePref("dp-ball-atom", (v) => (prefs.drawParams.ballAtomScale = parseFloat(v)));
wirePref("dp-ball-bond", (v) => (prefs.drawParams.ballBondRadius = parseFloat(v)));
wirePref("dp-stick", (v) => (prefs.drawParams.stickRadius = parseFloat(v)));
wirePref("dp-wire", (v) => (prefs.drawParams.wireWidth = parseFloat(v)));
wirePref("dp-vdw", (v) => (prefs.drawParams.vdwScale = parseFloat(v)));
showDrawParams(prefs.drawStyle);

// Atom colour scheme: load the chosen palette into atomColors, then re-render.
document.getElementById("pref-color-scheme")!.addEventListener("change", (e) => {
  const scheme = (e.target as HTMLSelectElement).value as ColorScheme;
  prefs.atomColors = { ...schemeColors(scheme) };
  reapplyPrefs();
  buildAtomColorEditors(); // refresh the per-element swatches to match
});
wirePref("pref-atom-scale", (v) => (prefs.atomScale = parseFloat(v)));
wirePref("pref-bond-scale", (v) => (prefs.bondScale = parseFloat(v)));
wirePref("pref-cp-scale", (v) => (prefs.cpScale = parseFloat(v)));
wirePref("pref-path-color", (v) => (prefs.pathColor = v));
wirePref("pref-path-opacity", (v) => (prefs.pathOpacity = parseFloat(v)));
wirePref("pref-focus-color", (v) => (prefs.focusStyle.color = v));
wirePref("pref-focus-ring", (v) => (prefs.focusStyle.ringScale = parseFloat(v)));
wirePref("pref-focus-label", (v) => (prefs.focusStyle.labelSize = parseFloat(v)));
wirePref("pref-select-color", (v) => (prefs.selectStyle.color = v));
wirePref("pref-select-intensity", (v) => (prefs.selectStyle.intensity = parseFloat(v)));
wirePref("pref-select-scale", (v) => (prefs.selectStyle.scale = parseFloat(v)));

function reapplyPrefs(): void {
  viewer.applyPreferences(prefs, data);
  applySelectionToViewer();
  renderLegend();
  recordHistory();
}

// ----------------------------------------------------------------- undo / redo
// History of Preferences + Layers settings only (not groups, camera, data).
interface SettingsSnapshot {
  prefs: Preferences;
  layers: Record<string, boolean>; // checkbox id -> checked
  labelKinds: Record<CPStyleKind, boolean>;
  unit: string;
}
const undoStack: SettingsSnapshot[] = [];
const redoStack: SettingsSnapshot[] = [];
let restoringHistory = false;
let historyTimer: number | undefined;

const LAYER_CHECKBOX_IDS = [
  "toggle-mol", "toggle-paths", "toggle-atomnum", "toggle-ncp", "toggle-bcp", "toggle-rcp", "toggle-ccp",
  "nci-visible", "grouped-cp-visible",
];

function captureSnapshot(): SettingsSnapshot {
  const layers: Record<string, boolean> = {};
  for (const id of LAYER_CHECKBOX_IDS) {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (el) layers[id] = el.checked;
  }
  const unitEl = document.getElementById("unit-mode") as HTMLSelectElement | null;
  return {
    prefs: structuredClone(prefs),
    layers,
    labelKinds: { ...labelKinds },
    unit: unitEl ? unitEl.value : "au",
  };
}

/** Record the current settings state (debounced, skipped while restoring). */
function recordHistory(): void {
  if (restoringHistory) return;
  window.clearTimeout(historyTimer);
  historyTimer = window.setTimeout(() => {
    undoStack.push(captureSnapshot());
    if (undoStack.length > 100) undoStack.shift();
    redoStack.length = 0; // a new change invalidates the redo branch
  }, 250);
}

function applySnapshot(s: SettingsSnapshot): void {
  restoringHistory = true;
  // Restore prefs
  Object.assign(prefs, structuredClone(s.prefs));
  // Restore layer checkboxes + viewer visibility
  for (const [id, checked] of Object.entries(s.layers)) {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (el) el.checked = checked;
  }
  viewer.setLayerVisible("mol", s.layers["toggle-mol"] ?? true);
  viewer.setLayerVisible("paths", s.layers["toggle-paths"] ?? true);
  viewer.setCPKindVisible("NCP", s.layers["toggle-ncp"] ?? true);
  viewer.setCPKindVisible("BCP", s.layers["toggle-bcp"] ?? true);
  viewer.setCPKindVisible("RCP", s.layers["toggle-rcp"] ?? true);
  viewer.setCPKindVisible("CCP", s.layers["toggle-ccp"] ?? true);
  viewer.setNCIVisible(s.layers["nci-visible"] ?? true);
  viewer.setGroupedCPVisible(s.layers["grouped-cp-visible"] ?? true);
  viewer.setAtomNumbers(s.layers["toggle-atomnum"] ?? false);
  // Restore label kinds
  Object.assign(labelKinds, s.labelKinds);
  for (const [id, kind] of LABEL_IDS) {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (el) el.checked = labelKinds[kind];
  }
  viewer.setPersistentLabels(labelKinds);
  // Restore unit
  const unitEl = document.getElementById("unit-mode") as HTMLSelectElement | null;
  if (unitEl) { unitEl.value = s.unit; setUnitMode(s.unit as UnitMode); }
  // Re-apply to the viewer and refresh all editors/inputs
  viewer.applyPreferences(prefs, data);
  applySelectionToViewer();
  renderLegend();
  renderSelection();
  renderCPList();
  syncPrefInputs();
  buildCPStyleEditors();
  buildAtomColorEditors();
  buildMaterialOverrideEditors();
  restoringHistory = false;
}

function doUndo(): void {
  // Need a baseline: ensure the current state is on the stack first.
  if (undoStack.length < 2) return;
  const current = undoStack.pop()!;
  redoStack.push(current);
  const prev = undoStack[undoStack.length - 1];
  applySnapshot(prev);
}

function doRedo(): void {
  const next = redoStack.pop();
  if (!next) return;
  undoStack.push(next);
  applySnapshot(next);
}

// Keyboard shortcuts (browser + desktop): Ctrl/Cmd+Z undo, +Shift+Z redo.
document.addEventListener("keydown", (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (!mod) return;
  const k = e.key.toLowerCase();
  if (k === "z" && !e.shiftKey) { e.preventDefault(); doUndo(); }
  else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); doRedo(); }
});

// Desktop (Electron) Edit-menu Undo/Redo.
interface SupraDesktop { onEdit?: (cb: (a: string) => void) => void }
const desktop = (window as unknown as { supramolyze?: SupraDesktop }).supramolyze;
desktop?.onEdit?.((action: string) => {
  if (action === "undo") doUndo();
  else if (action === "redo") doRedo();
});

// Build per-CP-kind style editors (color / size / shape).
const CP_KIND_KEYS: Record<CPStyleKind, string> = {
  NCP: "cp.ncp",
  BCP: "cp.bcp",
  RCP: "cp.rcp",
  CCP: "cp.ccp",
};
const CP_SHAPE_KEYS: Array<[CPShape, string]> = [
  ["sphere", "shape.sphere"],
  ["cube", "shape.cube"],
  ["octahedron", "shape.octahedron"],
  ["diamond", "shape.diamond"],
];
function buildCPStyleEditors(): void {
  const container = document.getElementById("cp-styles")!;
  const kinds: CPStyleKind[] = ["NCP", "BCP", "RCP", "CCP"];
  container.innerHTML = kinds
    .map((k) => {
      const s = prefs.cpStyles[k];
      const opts = CP_SHAPE_KEYS.map(
        ([val, key]) =>
          `<option value="${val}" ${s.shape === val ? "selected" : ""}>${t(key)}</option>`,
      ).join("");
      return `<div class="cp-style-block">
        <div class="cp-style-head">${t(CP_KIND_KEYS[k])}</div>
        <div class="pref-row">
          <label>${t("f.color")}</label>
          <input type="color" data-kind="${k}" data-field="color" value="${s.color}" />
        </div>
        <div class="pref-row">
          <label>${t("f.size")}</label>
          <input type="range" data-kind="${k}" data-field="scale"
            min="0.3" max="3" step="0.1" value="${s.scale}" />
        </div>
        <div class="pref-row">
          <label>${t("f.shape")}</label>
          <select data-kind="${k}" data-field="shape">${opts}</select>
        </div>
      </div>`;
    })
    .join("");

  container
    .querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-kind]")
    .forEach((inp) => {
      inp.addEventListener("input", () => {
        const kind = inp.dataset.kind as CPStyleKind;
        const field = inp.dataset.field as keyof typeof prefs.cpStyles[CPStyleKind];
        const style = prefs.cpStyles[kind];
        if (field === "scale") style.scale = parseFloat((inp as HTMLInputElement).value);
        else if (field === "color") style.color = (inp as HTMLInputElement).value;
        else if (field === "shape") style.shape = (inp as HTMLSelectElement).value as CPShape;
        reapplyPrefs();
      });
    });
}

// Build per-target material selectors (molecule + each CP kind).
const MATERIAL_TARGETS: Array<[keyof MaterialOverrides, string]> = [
  ["mol", "mat.mol"],
  ["NCP", "cp.ncpShort"],
  ["BCP", "cp.bcpShort"],
  ["RCP", "cp.rcpShort"],
  ["CCP", "cp.ccpShort"],
];
const MATERIAL_CHOICES: Array<[MaterialChoice, string]> = [
  ["inherit", "mat.follow"],
  ["opaque", "Opaque"],
  ["transparent", "Transparent"],
  ["diffuse", "Diffuse"],
];
function buildMaterialOverrideEditors(): void {
  const container = document.getElementById("material-overrides")!;
  container.innerHTML = MATERIAL_TARGETS.map(([key, labelKey]) => {
    const cur = prefs.materialOverrides[key];
    const opts = MATERIAL_CHOICES.map(
      ([v, l]) => `<option value="${v}" ${cur === v ? "selected" : ""}>${t(l)}</option>`,
    ).join("");
    return `<div class="pref-row"><label>${t(labelKey)}</label>
      <select data-mat="${key}">${opts}</select></div>`;
  }).join("");
  container.querySelectorAll<HTMLSelectElement>("[data-mat]").forEach((sel) => {
    sel.addEventListener("change", () => {
      const key = sel.dataset.mat as keyof MaterialOverrides;
      prefs.materialOverrides[key] = sel.value as MaterialChoice;
      reapplyPrefs();
    });
  });
}

// Build per-element color + radius editors for elements present in the molecule.
function buildAtomColorEditors(): void {
  const container = document.getElementById("atom-colors")!;
  const elements = data.mol ? Array.from(new Set(data.mol.atoms.map((a) => a.element))).sort() : [];
  if (elements.length === 0) {
    container.innerHTML = `<p class="hint">${t("msg.atomColorEditorEmpty")}</p>`;
    return;
  }
  container.innerHTML = elements
    .map((el) => {
      const color = prefs.atomColors[el] ?? ELEMENT_COLORS[el] ?? "#ff69b4";
      const scale = prefs.atomElementScale[el] ?? 1;
      const shown = prefs.atomElementVisible[el] !== false;
      return `<div class="cp-style-block">
        <div class="cp-style-head">${el}</div>
        <div class="pref-row">
          <label>${t("f.show")}</label>
          <input type="checkbox" data-element="${el}" data-field="visible" ${shown ? "checked" : ""} />
        </div>
        <div class="pref-row">
          <label>${t("f.color")}</label>
          <input type="color" data-element="${el}" data-field="color" value="${color}" />
        </div>
        <div class="pref-row">
          <label>${t("f.radius")}</label>
          <input type="range" data-element="${el}" data-field="scale"
            min="0.2" max="3" step="0.1" value="${scale}" />
        </div>
      </div>`;
    })
    .join("");
  container
    .querySelectorAll<HTMLInputElement>("[data-element]")
    .forEach((inp) => {
      const handler = () => {
        const el = inp.dataset.element!;
        const field = inp.dataset.field;
        if (field === "color") prefs.atomColors[el] = inp.value;
        else if (field === "scale") prefs.atomElementScale[el] = parseFloat(inp.value);
        else if (field === "visible") prefs.atomElementVisible[el] = inp.checked;
        reapplyPrefs();
      };
      inp.addEventListener("input", handler);
      inp.addEventListener("change", handler);
    });
}

// ----------------------------------------------------------------- selection
function toggleSelection(cp: CPProperties | null, number: number): void {
  const active = groups.getActive();
  if (active) {
    // Register / unregister this CP in the active group.
    groups.toggleMember(active.id, number);
    if (cp) selected.set(number, cp); // keep it in the export set
    applyGroupStyles();
    renderGroups();
    if (!selectMode) enterSelectMode();
    renderSelection();
    return;
  }

  // No active group: plain selection toggle.
  if (!selectMode) enterSelectMode();
  if (selected.has(number)) {
    selected.delete(number);
  } else if (cp) {
    selected.set(number, cp);
  }
  applySelectionToViewer();
  renderSelection();
  if (selected.size === 0) exitSelectMode();
}

function enterSelectMode(): void {
  selectMode = true;
  document.getElementById("select-mode-badge")!.hidden = false;
  document.getElementById("selection-section")!.hidden = false;
}
function exitSelectMode(): void {
  selectMode = false;
  document.getElementById("select-mode-badge")!.hidden = true;
}

function applySelectionToViewer(): void {
  viewer.setSelected(new Set(selected.keys()));
}

function groupResolver(): (n: number) => string {
  return (n: number) => groups.groupNamesOf(n);
}

function renderSelection(): void {
  const list = Array.from(selected.values()).sort((a, b) => a.number - b.number);
  document.getElementById("sel-count")!.textContent = `(${list.length})`;
  document.getElementById("selection-table")!.innerHTML = buildSelectionTable(list, groupResolver());
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && selectMode) {
    exitSelectMode();
  }
});

/** CPs to export = currently selected ∪ every grouped CP. */
function exportList(): CPProperties[] {
  const map = new Map<number, CPProperties>(selected);
  for (const g of groups.list()) {
    for (const n of g.members) {
      if (!map.has(n)) {
        const p = data.cpProps?.find((cp) => cp.number === n);
        if (p) map.set(n, p);
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => a.number - b.number);
}

document.getElementById("export-csv")!.addEventListener("click", () => {
  downloadFile("selected_cps.csv", buildCSV(exportList(), groupResolver()), "text/csv");
});
document.getElementById("export-html")!.addEventListener("click", () => {
  const win = window.open("", "_blank");
  if (win) win.document.write(buildExportHTML(exportList(), groupResolver()));
});
document.getElementById("clear-selection")!.addEventListener("click", () => {
  selected.clear();
  applySelectionToViewer();
  renderSelection();
  exitSelectMode();
});

// Rebuild editors when the prefs tab is opened (molecule may have loaded).
document.querySelector<HTMLButtonElement>('[data-tab="prefs"]')!.addEventListener("click", () => {
  buildAtomColorEditors();
  buildCPStyleEditors();
  buildMaterialOverrideEditors();
});
// Build editors once at startup so they exist even before opening the tab.
buildCPStyleEditors();
buildMaterialOverrideEditors();

// ----------------------------------------------------------------- CP groups
const GROUP_SHAPE_OPTS: Array<[CPShape, string]> = [
  ["sphere", "shape.sphere"],
  ["cube", "shape.cube"],
  ["octahedron", "shape.octahedron"],
  ["diamond", "shape.diamond"],
];

function renderActiveGroupSelect(): void {
  const sel = document.getElementById("active-group") as HTMLSelectElement;
  const active = groups.getActiveId();
  const opts = [`<option value="">${t("msg.groupNone")}</option>`].concat(
    groups.list().map(
      (g) => `<option value="${g.id}" ${g.id === active ? "selected" : ""}>${escapeHtml(g.name)} (${g.members.length})</option>`,
    ),
  );
  sel.innerHTML = opts.join("");
}

function renderGroupsList(): void {
  const container = document.getElementById("groups-list")!;
  const list = groups.list();
  if (list.length === 0) {
    container.innerHTML = `<p class="hint">${t("msg.noGroups")}</p>`;
    return;
  }
  container.innerHTML = list
    .map((g) => {
      const opts = GROUP_SHAPE_OPTS.map(
        ([v, l]) => `<option value="${v}" ${g.style.shape === v ? "selected" : ""}>${t(l)}</option>`,
      ).join("");
      return `<div class="cp-style-block" data-group="${g.id}">
        <div class="group-head">
          <input type="text" class="group-rename" data-group="${g.id}" value="${escapeAttr(g.name)}" />
          <button class="group-del" data-group="${g.id}" title="${t("f.delete")}">✕</button>
        </div>
        <div class="group-members">${t("msg.registeredCp")}: ${g.members.length} ${g.members.length ? `(#${g.members.join(", #")})` : ""}</div>
        <div class="pref-row">
          <label>${t("f.color")}</label>
          <input type="color" data-group="${g.id}" data-field="color" value="${g.style.color}" />
        </div>
        <div class="pref-row">
          <label>${t("f.size")}</label>
          <input type="range" data-group="${g.id}" data-field="scale" min="0.3" max="3" step="0.1" value="${g.style.scale}" />
        </div>
        <div class="pref-row">
          <label>${t("f.shape")}</label>
          <select data-group="${g.id}" data-field="shape">${opts}</select>
        </div>
      </div>`;
    })
    .join("");

  // style edits
  container.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-field]").forEach((inp) => {
    inp.addEventListener("input", () => {
      const id = inp.dataset.group!;
      const field = inp.dataset.field!;
      if (field === "scale") groups.updateStyle(id, { scale: parseFloat((inp as HTMLInputElement).value) });
      else if (field === "color") groups.updateStyle(id, { color: (inp as HTMLInputElement).value });
      else if (field === "shape") groups.updateStyle(id, { shape: (inp as HTMLSelectElement).value as CPShape });
      applyGroupStyles();
    });
  });
  // rename
  container.querySelectorAll<HTMLInputElement>(".group-rename").forEach((inp) => {
    inp.addEventListener("change", () => {
      groups.rename(inp.dataset.group!, inp.value);
      renderActiveGroupSelect();
    });
  });
  // delete
  container.querySelectorAll<HTMLButtonElement>(".group-del").forEach((btn) => {
    btn.addEventListener("click", () => {
      groups.remove(btn.dataset.group!);
      renderGroups();
      applyGroupStyles();
      renderSelection();
    });
  });
}

function renderGroups(): void {
  renderActiveGroupSelect();
  renderGroupsList();
  renderLegend();
  renderRangeGroupSelect();
}

document.getElementById("group-add")!.addEventListener("click", () => {
  const input = document.getElementById("group-name") as HTMLInputElement;
  groups.create(input.value);
  input.value = "";
  renderGroups();
});
(document.getElementById("group-name") as HTMLInputElement).addEventListener("keydown", (e) => {
  if (e.key === "Enter") document.getElementById("group-add")!.click();
});
document.getElementById("active-group")!.addEventListener("change", (e) => {
  const v = (e.target as HTMLSelectElement).value;
  groups.setActive(v || null);
});
// Show/hide ALL grouped CPs at once (independent of per-kind layer toggles).
document.getElementById("grouped-cp-visible")!.addEventListener("change", (e) => {
  viewer.setGroupedCPVisible((e.target as HTMLInputElement).checked);
  recordHistory();
});

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/"/g, "&quot;");
}

// Restore any persisted groups on load.
renderGroups();

// ----------------------------------------------------------------- labels & units
const labelKinds: Record<CPStyleKind, boolean> = { NCP: false, BCP: false, RCP: false, CCP: false };
const LABEL_IDS: Array<[string, CPStyleKind]> = [
  ["label-ncp", "NCP"],
  ["label-bcp", "BCP"],
  ["label-rcp", "RCP"],
  ["label-ccp", "CCP"],
];
for (const [id, kind] of LABEL_IDS) {
  document.getElementById(id)!.addEventListener("change", (e) => {
    labelKinds[kind] = (e.target as HTMLInputElement).checked;
    viewer.setPersistentLabels(labelKinds);
    recordHistory();
  });
}
document.getElementById("unit-mode")!.addEventListener("change", (e) => {
  setUnitMode((e.target as HTMLSelectElement).value as UnitMode);
  renderSelection();
  renderCPList();
  recordHistory();
});

// ----------------------------------------------------------------- lighting & fog
function wireLighting(id: string, apply: (v: string | boolean) => void): void {
  const el = document.getElementById(id) as HTMLInputElement;
  const handler = () => {
    apply(el.type === "checkbox" ? el.checked : el.value);
    viewer.applyLighting(prefs.lighting);
    viewer.applyFog(prefs.fog, prefs.backgroundColor);
  };
  el.addEventListener("input", handler);
  el.addEventListener("change", handler);
}
wireLighting("light-headlight", (v) => (prefs.lighting.headlight = v as boolean));
wireLighting("light-ambient", (v) => (prefs.lighting.ambient = parseFloat(v as string)));
wireLighting("light-key", (v) => (prefs.lighting.key = parseFloat(v as string)));
wireLighting("light-hemi", (v) => (prefs.lighting.hemisphere = parseFloat(v as string)));
wireLighting("fog-enabled", (v) => (prefs.fog.enabled = v as boolean));
wireLighting("fog-density", (v) => (prefs.fog.density = parseFloat(v as string)));

// ----------------------------------------------------------------- view toolbar
document.getElementById("view-reset")!.addEventListener("click", () => viewer.resetView());
document.getElementById("view-preset")!.addEventListener("change", (e) => {
  const v = (e.target as HTMLSelectElement).value;
  if (v) viewer.setViewPreset(v as "front" | "back" | "top" | "bottom" | "left" | "right");
  (e.target as HTMLSelectElement).value = "";
});
const measureBtn = document.getElementById("view-measure") as HTMLButtonElement;
measureBtn.addEventListener("click", () => {
  const on = !viewer.isMeasuring();
  viewer.setMeasureMode(on);
  measureBtn.classList.toggle("active", on);
  const hint = document.getElementById("measure-hint")!;
  hint.hidden = !on;
  if (on) hint.textContent = t("view.measureHint");
});
function savePNG(transparent: boolean): void {
  const url = viewer.capturePNG({ scale: 2, transparent });
  const a = document.createElement("a");
  a.href = url;
  a.download = transparent ? "supramolyze_view_transparent.png" : "supramolyze_view.png";
  a.click();
}
document.getElementById("view-png")!.addEventListener("click", () => savePNG(false));
document.getElementById("view-png-alpha")!.addEventListener("click", () => savePNG(true));

// Bond-add mode.
const bondBtn = document.getElementById("view-bond") as HTMLButtonElement;
const bondHint = document.getElementById("bond-hint")!;
bondBtn.addEventListener("click", () => {
  const on = !viewer.isBonding();
  // bond and measure modes are mutually exclusive
  if (on && viewer.isMeasuring()) {
    viewer.setMeasureMode(false);
    document.getElementById("view-measure")!.classList.remove("active");
    document.getElementById("measure-hint")!.hidden = true;
  }
  viewer.setBondMode(on);
  bondBtn.classList.toggle("active", on);
  bondHint.hidden = !on;
  if (on) bondHint.querySelector("span")!.textContent = t("view.bondHint");
});
document.getElementById("bond-undo")!.addEventListener("click", () => {
  const bonds = viewer.getManualBonds();
  bonds.pop();
  viewer.setManualBonds(bonds, data.mol);
  updateFileStatus();
});
document.getElementById("bond-clear")!.addEventListener("click", () => {
  viewer.setManualBonds([], data.mol);
  updateFileStatus();
});

// ----------------------------------------------------------------- rendering tab
function renderOptions(): { scale: number; transparent: boolean; fog: boolean } {
  const scale = parseInt((document.getElementById("render-scale") as HTMLSelectElement).value, 10);
  const transparent = (document.getElementById("render-bg") as HTMLSelectElement).value === "transparent";
  const fog = (document.getElementById("render-fog") as HTMLInputElement).checked;
  return { scale, transparent, fog };
}

let lastRenderURL: string | null = null;

document.getElementById("render-preview")!.addEventListener("click", () => {
  const opts = renderOptions();
  lastRenderURL = viewer.capturePNG(opts);
  const img = document.getElementById("render-preview-img") as HTMLImageElement;
  img.src = lastRenderURL;
  img.hidden = false;
  document.getElementById("render-preview-hint")!.textContent =
    `${t("preview.label")}（${opts.scale}x / ${opts.transparent ? t("preview.transparent") : t("preview.withBg")}${opts.transparent ? "" : opts.fog ? t("preview.fogOn") : t("preview.fogOff")}）`;
});

document.getElementById("render-download")!.addEventListener("click", () => {
  const opts = renderOptions();
  // Always capture fresh so the download matches current scene/settings.
  const url = viewer.capturePNG(opts);
  const a = document.createElement("a");
  a.href = url;
  a.download = opts.transparent ? "supramolyze_render_transparent.png" : "supramolyze_render.png";
  a.click();

  // Optionally export selected legends, each as its own PNG.
  if ((document.getElementById("render-legend") as HTMLInputElement).checked) {
    const wantCp = (document.getElementById("render-legend-cp") as HTMLInputElement).checked;
    const wantNci = (document.getElementById("render-legend-nci") as HTMLInputElement).checked;
    const saved: string[] = [];
    if (wantCp) {
      const u = renderCpLegendImage(opts.scale, opts.transparent);
      if (u) { downloadDataUrl(u, "supramolyze_legend_cp.png"); saved.push("cp"); }
    }
    if (wantNci) {
      const u = renderNciLegendImage(opts.scale, opts.transparent);
      if (u) { downloadDataUrl(u, "supramolyze_legend_nci.png"); saved.push("nci"); }
    }
    if (saved.length === 0) alert(t("render.noLegend"));
  }
});

function downloadDataUrl(url: string, filename: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
}

/** Pick a text colour that reads on the (opaque) background, else black. */
function legendTextColor(transparent: boolean): string {
  if (transparent) return "#000000";
  return isDarkColor(prefs.backgroundColor) ? "#ffffff" : "#000000";
}

/** CP legend (visible CP kinds + paths + groups). Null if nothing to show. */
function renderCpLegendImage(scale: number, transparent: boolean): string | null {
  interface Row { shape: CPShape | "line"; color: string; label: string }
  const rows: Row[] = [];
  const kinds: Array<[CPKind, string, string]> = [
    ["NCP", t("cp.ncpShort"), "toggle-ncp"],
    ["BCP", t("cp.bcpShort"), "toggle-bcp"],
    ["RCP", t("cp.rcpShort"), "toggle-rcp"],
    ["CCP", t("cp.ccpShort"), "toggle-ccp"],
  ];
  for (const [k, label, toggle] of kinds) {
    if (!checkbox(toggle)) continue;
    const s = prefs.cpStyles[k as CPStyleKind];
    rows.push({ shape: s?.shape ?? "sphere", color: s?.color ?? "#aaaaaa", label });
  }
  if (data.paths && checkbox("toggle-paths")) {
    rows.push({ shape: "line", color: prefs.pathColor, label: t("legend.paths") });
  }
  for (const g of groups.list()) {
    if (g.members.length > 0) rows.push({ shape: g.style.shape, color: g.style.color, label: g.name });
  }
  if (rows.length === 0) return null;

  const pad = 16, rowH = 22, swatch = 14, fontPx = 14, width = 320;
  const height = pad * 2 + rows.length * rowH;
  const { ctx, canvas } = makeLegendCanvas(width, height, scale, transparent);
  const textColor = legendTextColor(transparent);
  ctx.font = `${fontPx}px sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  let y = pad;
  for (const row of rows) {
    const cx = pad + swatch / 2, cy = y + rowH / 2;
    ctx.fillStyle = row.color;
    if (row.shape === "line") ctx.fillRect(pad, cy - 2, swatch, 4);
    else if (row.shape === "sphere") { ctx.beginPath(); ctx.arc(cx, cy, swatch / 2, 0, Math.PI * 2); ctx.fill(); }
    else if (row.shape === "cube") ctx.fillRect(pad, cy - swatch / 2, swatch, swatch);
    else { ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4); ctx.fillRect(-swatch / 2.6, -swatch / 2.6, swatch / 1.3, swatch / 1.3); ctx.restore(); }
    ctx.fillStyle = textColor;
    ctx.fillText(row.label, pad + swatch + 8, cy);
    y += rowH;
  }
  return canvas.toDataURL("image/png");
}

/** NCI colour-bar legend. Null if no iso-surface is currently shown. */
function renderNciLegendImage(scale: number, transparent: boolean): string | null {
  const nciOn = viewer.hasNCISurface() && (document.getElementById("nci-visible") as HTMLInputElement).checked;
  if (!nciOn) return null;

  const pad = 16, width = 320, barH = 130, keyH = 18 * 3;
  const height = pad * 2 + barH + 16 + keyH;
  const { ctx, canvas } = makeLegendCanvas(width, height, scale, transparent);
  const textColor = legendTextColor(transparent);
  const barX = pad, barY = pad, barW = 16;
  const steps = 64;
  for (let s = 0; s < steps; s++) {
    const tpos = 1 - s / (steps - 1);
    const [r, g, b] = nciColor01(tpos);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(barX, barY + (s / steps) * barH, barW, barH / steps + 1);
  }
  ctx.strokeStyle = textColor;
  ctx.strokeRect(barX, barY, barW, barH);
  ctx.fillStyle = textColor;
  ctx.font = `13px sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const cmax = parseFloat((document.getElementById("nci-cmax") as HTMLInputElement).value);
  const cmin = parseFloat((document.getElementById("nci-cmin") as HTMLInputElement).value);
  ctx.fillText("sign(λ₂)ρ", barX, barY - 2);
  ctx.fillText((cmax >= 0 ? "+" : "") + cmax.toFixed(3), barX + barW + 6, barY + 6);
  ctx.fillText("0", barX + barW + 6, barY + barH / 2);
  ctx.fillText(cmin.toFixed(3), barX + barW + 6, barY + barH - 6);
  let ky = barY + barH + 18;
  const keys: Array<[string, string]> = [
    ["#0000ff", t("nci.keyBlue")],
    ["#00ff00", t("nci.keyGreen")],
    ["#ff0000", t("nci.keyRed")],
  ];
  for (const [col, label] of keys) {
    ctx.fillStyle = col;
    ctx.fillRect(barX, ky - 6, 11, 11);
    ctx.fillStyle = textColor;
    ctx.fillText(label, barX + 18, ky);
    ky += 18;
  }
  return canvas.toDataURL("image/png");
}

function makeLegendCanvas(width: number, height: number, scale: number, transparent: boolean): { ctx: CanvasRenderingContext2D; canvas: HTMLCanvasElement } {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  if (!transparent) {
    ctx.fillStyle = prefs.backgroundColor;
    ctx.fillRect(0, 0, width, height);
  }
  return { ctx, canvas };
}

/** Rough luminance test to pick black/white legend text on a background. */
function isDarkColor(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return true;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
}

// Disable the "フォグを反映" checkbox when transparent background is chosen.
document.getElementById("render-bg")!.addEventListener("change", (e) => {
  const transparent = (e.target as HTMLSelectElement).value === "transparent";
  const fogChk = document.getElementById("render-fog") as HTMLInputElement;
  fogChk.disabled = transparent;
});

// Legend sub-tree: enabled only when the parent "export legend" is checked.
const legendParent = document.getElementById("render-legend") as HTMLInputElement;
const legendTree = document.getElementById("render-legend-tree")!;
function syncLegendTree(): void {
  const on = legendParent.checked;
  legendTree.classList.toggle("disabled", !on);
  legendTree.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((c) => {
    c.disabled = !on;
  });
}
legendParent.addEventListener("change", syncLegendTree);
syncLegendTree();

// ----------------------------------------------------------------- layout switch
const appEl = document.getElementById("app")!;
const centerEl = document.getElementById("center")!;
const splitterEl = document.getElementById("pane-splitter")!;
const layoutBtns = Array.from(document.querySelectorAll<HTMLButtonElement>(".layout-btn"));

function isSplit(layout: string): boolean {
  return layout === "split-h" || layout === "split-v";
}

function setLayout(layout: string): void {
  appEl.dataset.layout = layout;
  layoutBtns.forEach((b) => b.classList.toggle("active", b.dataset.layout === layout));
  splitterEl.hidden = !isSplit(layout);
  // Panes change size; give the renderers a tick to pick up new dimensions.
  requestAnimationFrame(() => {
    window.dispatchEvent(new Event("resize"));
    scatter.resize();
  });
}
layoutBtns.forEach((b) => b.addEventListener("click", () => setLayout(b.dataset.layout!)));

// Draggable splitter: updates the --split fraction on #center.
(function wireSplitter(): void {
  let dragging = false;
  const clamp = (v: number) => Math.max(0.15, Math.min(0.85, v));

  const onMove = (e: PointerEvent) => {
    if (!dragging) return;
    const rect = centerEl.getBoundingClientRect();
    const frac =
      appEl.dataset.layout === "split-v"
        ? (e.clientY - rect.top) / rect.height
        : (e.clientX - rect.left) / rect.width;
    centerEl.style.setProperty("--split", String(clamp(frac)));
    // live-resize the renderers while dragging
    window.dispatchEvent(new Event("resize"));
    scatter.resize();
  };
  const onUp = (e: PointerEvent) => {
    dragging = false;
    splitterEl.releasePointerCapture?.(e.pointerId);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
  };
  splitterEl.addEventListener("pointerdown", (e) => {
    dragging = true;
    (e as PointerEvent).preventDefault();
    splitterEl.setPointerCapture?.((e as PointerEvent).pointerId);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });
})();

// ----------------------------------------------------------------- RDG scatter
const scatterCanvas = document.getElementById("scatter-canvas") as HTMLCanvasElement;
const scatter = new ScatterPlot(scatterCanvas);
window.addEventListener("resize", () => scatter.resize());

let scatterMaxPoints = 200000;

function scatterConfigFromInputs(): ScatterConfig {
  const n = (id: string, def: number) => {
    const v = parseFloat((document.getElementById(id) as HTMLInputElement).value);
    return Number.isNaN(v) ? def : v;
  };
  return {
    xMin: n("sc-xmin", DEFAULT_SCATTER.xMin),
    xMax: n("sc-xmax", DEFAULT_SCATTER.xMax),
    yMin: n("sc-ymin", DEFAULT_SCATTER.yMin),
    yMax: n("sc-ymax", DEFAULT_SCATTER.yMax),
    colorMin: n("sc-cmin", DEFAULT_SCATTER.colorMin),
    colorMax: n("sc-cmax", DEFAULT_SCATTER.colorMax),
    pointSize: n("sc-psize", DEFAULT_SCATTER.pointSize),
    fontScale: n("sc-font", DEFAULT_SCATTER.fontScale),
  };
}

document.getElementById("scatter-settings-btn")!.addEventListener("click", () => {
  const el = document.getElementById("scatter-settings")!;
  el.hidden = !el.hidden;
});

// Live-apply color/axis/point-size changes (re-draw only; no re-parse needed
// except maxPoints, which the hint explains).
["sc-xmin", "sc-xmax", "sc-ymin", "sc-ymax", "sc-cmin", "sc-cmax", "sc-psize", "sc-font"].forEach((id) =>
  document.getElementById(id)!.addEventListener("input", () => {
    scatter.setConfig(scatterConfigFromInputs());
  }),
);
document.getElementById("sc-maxpts")!.addEventListener("change", () => {
  const v = parseInt((document.getElementById("sc-maxpts") as HTMLInputElement).value, 10);
  if (!Number.isNaN(v) && v > 0) scatterMaxPoints = v;
});

const rdgInput = document.getElementById("rdg-input") as HTMLInputElement;
rdgInput.addEventListener("change", () => {
  const file = rdgInput.files?.[0];
  if (!file) return;
  void loadRDG(file);
  rdgInput.value = "";
});

async function loadRDG(file: File): Promise<void> {
  const status = document.getElementById("scatter-status")!;
  status.textContent = t("scatter.loading");
  // Switch to a layout that shows the scatter if currently 3D-only.
  if (appEl.dataset.layout === "3d-only") setLayout("split-h");

  const cfg = scatterConfigFromInputs();
  scatter.setConfig(cfg);

  const text = await file.text();
  const worker = new Worker(new URL("./rdgWorker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (ev: MessageEvent) => {
    const d = ev.data;
    if (d.type === "progress") {
      status.textContent = `${t("scatter.parsing")} ${(d.total / 1e6).toFixed(1)}M ${t("scatter.rows")}`;
      return;
    }
    if (d.type === "done") {
      scatter.resize();
      scatter.setData(d.x as Float32Array, d.y as Float32Array);
      rdgLoadedPoints = d.total as number;
      updateFileStatus();
      status.textContent = `${t("scatter.shown")} ${d.x.length.toLocaleString()} ${t("scatter.pts")} / ${t("scatter.inRange")} ${d.kept.toLocaleString()} / ${t("scatter.total")} ${d.total.toLocaleString()}`;
      worker.terminate();
    }
  };
  worker.onerror = () => {
    status.textContent = t("scatter.parseFailed");
    worker.terminate();
  };
  worker.postMessage({
    text,
    xMin: cfg.xMin,
    xMax: cfg.xMax,
    yMin: cfg.yMin,
    yMax: cfg.yMax,
    maxPoints: scatterMaxPoints,
  });
}

document.getElementById("scatter-png")!.addEventListener("click", () => {
  if (!scatter.hasData()) {
    alert(t("scatter.needOutput"));
    return;
  }
  const a = document.createElement("a");
  a.href = scatter.toPNG(2);
  a.download = "rdg_scatter.png";
  a.click();
});

// ----------------------------------------------------------------- NCI iso-surface
let cubeFunc1: CubeGrid | null = null; // sign(λ2)ρ
let cubeFunc2: CubeGrid | null = null; // RDG
const nciStatus = document.getElementById("nci-status")!;

// --- NCI clip region (spheres around CPs / atoms / midpoints) ---
type ClipCenter =
  | { id: string; kind: "cp"; number: number; radius: number }
  | { id: string; kind: "atom"; serial: number; radius: number }
  | { id: string; kind: "mid"; aLabel: string; a: [number, number, number]; b: [number, number, number]; radius: number };
const clipCenters: ClipCenter[] = [];

/** Resolve a clip centre to its current coordinates (Å), or null. */
function clipCenterPos(c: ClipCenter): [number, number, number] | null {
  if (c.kind === "cp") return viewer.getCPPosition(c.number);
  if (c.kind === "atom") return viewer.getAtomPosition(c.serial);
  // midpoint of the two stored points
  return [(c.a[0] + c.b[0]) / 2, (c.a[1] + c.b[1]) / 2, (c.a[2] + c.b[2]) / 2];
}

function clipLabel(c: ClipCenter): string {
  if (c.kind === "cp") return `CP #${c.number}`;
  if (c.kind === "atom") return `${t("nci.clipAtom")} #${c.serial}`;
  return c.aLabel;
}

/** Build the {x,y,z,r} sphere list for the worker (clip disabled -> []). */
function clipSpheres(): { x: number; y: number; z: number; r: number }[] {
  if (!(document.getElementById("nci-clip-on") as HTMLInputElement).checked) return [];
  const out: { x: number; y: number; z: number; r: number }[] = [];
  for (const c of clipCenters) {
    const p = clipCenterPos(c);
    if (p) out.push({ x: p[0], y: p[1], z: p[2], r: c.radius });
  }
  return out;
}

async function loadCube(file: File, which: "func1" | "func2"): Promise<void> {
  nciStatus.textContent = `${file.name}${t("nci.loadingFile")}`;
  try {
    const grid = parseCube(await file.text());
    if (which === "func1") cubeFunc1 = grid;
    else cubeFunc2 = grid;
    updateFileStatus();
    nciStatus.textContent =
      `${which === "func1" ? "func1" : "func2"} ${t("nci.loaded")} (${grid.nx}×${grid.ny}×${grid.nz})` +
      (cubeFunc1 && cubeFunc2 ? t("nci.pressBuild") : "");
  } catch (err) {
    nciStatus.textContent = t("nci.parseFailed") + (err as Error).message;
  }
}

(document.getElementById("nci-func1") as HTMLInputElement).addEventListener("change", (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (f) void loadCube(f, "func1");
});
(document.getElementById("nci-func2") as HTMLInputElement).addEventListener("change", (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (f) void loadCube(f, "func2");
});

/**
 * Generic iso-surface builder shared by NCI and IGMH.
 *
 * @param surfaceCube  grid whose iso-value defines the surface geometry
 *                     (NCI: RDG / func2; IGMH: the chosen δg cube).
 * @param colorCube    grid used to colour the surface
 *                     (NCI: sign(λ2)ρ / func1; IGMH: sl2r.cub).
 * The worker protocol names these `rdg` (surface) and `sign` (colour) for
 * historical reasons; both NCI and IGMH map onto the same two slots.
 */
function buildSurfaceFromCubes(opts: {
  surfaceCube: CubeGrid | null;
  colorCube: CubeGrid | null;
  iso: number;
  cmin: number;
  cmax: number;
  opacity: number;
  step: number;
  statusEl: HTMLElement;
}): void {
  const { surfaceCube, colorCube, iso, cmin, cmax, opacity, step, statusEl } = opts;
  if (!surfaceCube || !colorCube) {
    alert(t("nci.needBoth"));
    return;
  }
  if (
    surfaceCube.nx !== colorCube.nx ||
    surfaceCube.ny !== colorCube.ny ||
    surfaceCube.nz !== colorCube.nz
  ) {
    alert(t("nci.sizeMismatch"));
    return;
  }

  statusEl.textContent = t("nci.building");
  const worker = new Worker(new URL("./cubeWorker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (ev: MessageEvent) => {
    const d = ev.data;
    if (d.type === "done") {
      viewer.setNCISurface(d.positions as Float32Array, d.colors as Float32Array, opacity);
      const visible = (document.getElementById("nci-visible") as HTMLInputElement).checked;
      viewer.setNCIVisible(visible);
      updateNCIColorbar(cmin, cmax, visible);
      statusEl.textContent = `${t("nci.built")}（${d.triangles.toLocaleString()} ${t("nci.triangles")}）`;
      worker.terminate();
    }
  };
  worker.onerror = () => {
    statusEl.textContent = t("nci.buildFailed");
    worker.terminate();
  };
  // Transfer copies of the typed arrays (keep originals for re-builds).
  const rdg = cubeMsg(surfaceCube);
  const sign = cubeMsg(colorCube);
  worker.postMessage({ rdg, sign, iso, colorMin: cmin, colorMax: cmax, step, clip: clipSpheres() });
}

function buildNCI(): void {
  const iso = parseFloat((document.getElementById("nci-iso") as HTMLInputElement).value) || 0.5;
  const cmin = parseFloat((document.getElementById("nci-cmin") as HTMLInputElement).value);
  const cmax = parseFloat((document.getElementById("nci-cmax") as HTMLInputElement).value);
  const opacity = parseFloat((document.getElementById("nci-opacity") as HTMLInputElement).value);
  const step = parseInt((document.getElementById("nci-step") as HTMLSelectElement).value, 10);
  buildSurfaceFromCubes({
    surfaceCube: cubeFunc2, // RDG
    colorCube: cubeFunc1, // sign(λ2)ρ
    iso,
    cmin,
    cmax,
    opacity,
    step,
    statusEl: nciStatus,
  });
}

// --- IGMH iso-surface (Layers tab) -------------------------------------------
// All four IGMH cubes are cached here so the "面に使う量" switch rebuilds the
// surface without re-reading files. sl2r.cub is always the colour field.
const igmhCubes: {
  dg_inter: CubeGrid | null;
  dg_intra: CubeGrid | null;
  dg: CubeGrid | null;
  sl2r: CubeGrid | null;
} = { dg_inter: null, dg_intra: null, dg: null, sl2r: null };
const igmhStatus = document.getElementById("igmh-status")!;

/** Map a dropped cube's filename to an IGMH slot, or null if it is not one. */
function igmhCubeKeyFromName(lower: string): keyof typeof igmhCubes | null {
  if (lower.includes("dg_inter")) return "dg_inter";
  if (lower.includes("dg_intra")) return "dg_intra";
  if (lower.includes("sl2r")) return "sl2r";
  // Plain "dg.cub" (but not dg_inter/dg_intra, already handled above).
  if (/(^|[^a-z])dg\.cub/.test(lower) || lower === "dg.cube") return "dg";
  return null;
}

/** Parse a dropped IGMH cube into the igmhCubes store and refresh status. */
async function loadIgmhCube(file: File, key: keyof typeof igmhCubes): Promise<void> {
  igmhStatus.textContent = `${file.name}${t("nci.loadingFile")}`;
  try {
    igmhCubes[key] = parseCube(await file.text());
    updateFileStatus();
    const ready = !!(igmhCubes.dg_inter && igmhCubes.sl2r);
    igmhStatus.textContent = ready ? t("layers.igmhReady") : "";
  } catch (err) {
    igmhStatus.textContent = t("nci.parseFailed") + (err as Error).message;
  }
}

// --- IGMH non-covalent contribution (atmdg.txt / IBSIW.txt) ------------------
const igmhContrib: { atmdg: AtmdgData | null; ibsiw: IbsiwData | null } = {
  atmdg: null,
  ibsiw: null,
};

/** Render the contribution tables for the currently selected source/top-N. */
function renderContribTables(): void {
  const host = document.getElementById("contrib-tables");
  const statusEl = document.getElementById("contrib-status");
  if (!host || !statusEl) return;
  const source = (document.getElementById("contrib-source") as HTMLSelectElement).value as
    | "atmdg"
    | "ibsiw";
  const data = source === "atmdg" ? igmhContrib.atmdg : igmhContrib.ibsiw;
  if (!data) {
    host.innerHTML = "";
    statusEl.textContent = t("layers.contribNeed");
    return;
  }
  const nRaw = parseInt((document.getElementById("contrib-topn") as HTMLInputElement).value, 10);
  const topN = Number.isNaN(nRaw) || nRaw < 1 ? 15 : nRaw;

  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
  const pct = (p?: number) => (p === undefined ? "" : ` <span class="contrib-pct">(${p.toFixed(2)}%)</span>`);

  const atomTable = (title: string, rows: { atom: number; value: number; percent?: number }[]) => {
    const body = rows
      .slice(0, topN)
      .map(
        (r) =>
          `<tr><td>${t("layers.contribAtom")} ${r.atom}</td><td class="num">${r.value.toFixed(6)}${pct(r.percent)}</td></tr>`,
      )
      .join("");
    return (
      `<div class="contrib-block"><div class="contrib-title">${esc(title)} ` +
      `<span class="hint">(${rows.length})</span></div>` +
      `<table class="contrib-table"><tbody>${body}</tbody></table></div>`
    );
  };

  const pairTable = (rows: { a: number; b: number; value: number; percent?: number }[]) => {
    const body = rows
      .slice(0, topN)
      .map(
        (r) =>
          `<tr><td>${r.a}–${r.b}</td><td class="num">${r.value.toFixed(6)}${pct(r.percent)}</td></tr>`,
      )
      .join("");
    return (
      `<div class="contrib-block"><div class="contrib-title">${esc(t("layers.contribPairs"))} ` +
      `<span class="hint">(${rows.length})</span></div>` +
      `<table class="contrib-table"><tbody>${body}</tbody></table></div>`
    );
  };

  host.innerHTML =
    atomTable(t("layers.contribFrag1"), data.fragment1) +
    atomTable(t("layers.contribFrag2"), data.fragment2) +
    pairTable(data.pairs);

  const extra =
    source === "atmdg" && igmhContrib.atmdg?.pairSum !== undefined
      ? ` — ${t("layers.contribPairSum")} ${igmhContrib.atmdg.pairSum.toFixed(6)}`
      : "";
  statusEl.textContent = `${t("layers.contribShownTop")} ${topN}${extra}`;
}

/** Build a full CSV of the currently selected contribution source. */
function contribCsv(): string {
  const source = (document.getElementById("contrib-source") as HTMLSelectElement).value as
    | "atmdg"
    | "ibsiw";
  const data = source === "atmdg" ? igmhContrib.atmdg : igmhContrib.ibsiw;
  if (!data) return "";
  const lines: string[] = ["section,a,b,value,percent"];
  for (const r of data.fragment1) lines.push(`fragment1,${r.atom},,${r.value},${r.percent ?? ""}`);
  for (const r of data.fragment2) lines.push(`fragment2,${r.atom},,${r.value},${r.percent ?? ""}`);
  for (const r of data.pairs) lines.push(`pair,${r.a},${r.b},${r.value},${r.percent ?? ""}`);
  return lines.join("\n");
}

(document.getElementById("contrib-source") as HTMLSelectElement | null)?.addEventListener(
  "change",
  () => {
    renderContribTables();
    renderTypeResults();
  },
);
(document.getElementById("contrib-topn") as HTMLInputElement | null)?.addEventListener(
  "input",
  renderContribTables,
);
(document.getElementById("contrib-csv") as HTMLButtonElement | null)?.addEventListener(
  "click",
  () => {
    const csv = contribCsv();
    if (!csv) return;
    const source = (document.getElementById("contrib-source") as HTMLSelectElement).value;
    downloadFile(source === "atmdg" ? "atmdg_contributions.csv" : "ibsiw_contributions.csv", csv, "text/csv");
  },
);

// --- Colour atoms by per-atom δg contribution (atmdg.pdb / atmdg.txt) --------
// Keyed by atom index (== mol.pdb serial). Source priority: atmdg.pdb
// Occupancy (δg percentage), else atmdg.txt per-atom percent/value.
let atmdgPdbPercent: Map<number, number> | null = null; // from atmdg.pdb occupancy

/** Extract the per-atom δg percentage (Occupancy column) from atmdg.pdb text. */
function loadAtmdgPdb(text: string): void {
  const model = parsePdb(text);
  const m = new Map<number, number>();
  for (const a of model.atoms) {
    if (a.occupancy !== undefined) m.set(a.serial, a.occupancy);
  }
  atmdgPdbPercent = m.size > 0 ? m : null;
}

/** Build the atom→value map used for colouring, or null if no data. */
function atomContribValues(): Map<number, number> | null {
  if (atmdgPdbPercent && atmdgPdbPercent.size > 0) return atmdgPdbPercent;
  // Fall back to atmdg.txt: use percent if present, else raw value.
  const a = igmhContrib.atmdg;
  if (!a) return null;
  const m = new Map<number, number>();
  for (const r of [...a.fragment1, ...a.fragment2]) {
    m.set(r.atom, r.percent ?? r.value);
  }
  return m.size > 0 ? m : null;
}

function applyAtomColoring(): void {
  const on = (document.getElementById("atomcolor-on") as HTMLInputElement).checked;
  const statusEl = document.getElementById("atomcolor-status")!;
  const bar = document.getElementById("atomcolor-bar")!;
  if (!on) {
    viewer.setAtomColors(null);
    bar.hidden = true;
    statusEl.textContent = "";
    return;
  }
  const values = atomContribValues();
  if (!values) {
    viewer.setAtomColors(null);
    bar.hidden = true;
    statusEl.textContent = t("layers.atomColorNeed");
    return;
  }
  let max = parseFloat((document.getElementById("atomcolor-max") as HTMLInputElement).value);
  if (Number.isNaN(max) || max <= 0) {
    max = Math.max(...values.values());
  }
  const colors = new Map<number, string>();
  for (const [atom, v] of values) {
    colors.set(atom, sequentialHot(max > 0 ? v / max : 0));
  }
  viewer.setAtomColors(colors);
  // Colour bar: pale grey (0) → red (max).
  bar.hidden = false;
  bar.innerHTML =
    `<div style="height:12px;border-radius:3px;background:linear-gradient(to right,${sequentialHot(0)},${sequentialHot(0.5)},${sequentialHot(1)})"></div>` +
    `<div class="hint" style="display:flex;justify-content:space-between"><span>0</span><span>${max.toFixed(3)}</span></div>`;
  const unit = atmdgPdbPercent ? "%" : igmhContrib.atmdg?.fragment1[0]?.percent !== undefined ? "%" : "δg";
  statusEl.textContent = `${t("layers.atomColorApplied")} (${values.size} ${t("layers.atomColorAtoms")}, max=${max.toFixed(3)} ${unit})`;
}

document.getElementById("atomcolor-on")!.addEventListener("change", applyAtomColoring);
document.getElementById("atomcolor-max")!.addEventListener("input", applyAtomColoring);
document.getElementById("atomcolor-auto")!.addEventListener("click", () => {
  (document.getElementById("atomcolor-max") as HTMLInputElement).value = "";
  applyAtomColoring();
});

// --- Interaction-type (site × site) δg contribution breakdown ----------------
const sites: AtomSite[] = [];
const types: InteractionType[] = [];
let lastTypeResults: ReturnType<typeof computeTypeContributions> = [];

function newId(prefix: string): string {
  return `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
}

function renderSiteList(): void {
  const host = document.getElementById("site-list");
  if (!host) return;
  if (sites.length === 0) {
    host.innerHTML = `<p class="hint">${t("layers.siteNone")}</p>`;
  } else {
    host.innerHTML = sites
      .map(
        (s) =>
          `<div class="site-row" data-id="${s.id}"><span><b>${escapeHtml(s.name)}</b> ` +
          `<span class="hint">${escapeHtml(formatAtomSpec(s.atoms))} (${s.atoms.length})</span></span>` +
          `<button class="site-del" data-id="${s.id}" title="${t("f.delete")}">✕</button></div>`,
      )
      .join("");
    host.querySelectorAll<HTMLButtonElement>(".site-del").forEach((btn) =>
      btn.addEventListener("click", () => {
        const id = btn.dataset.id!;
        const i = sites.findIndex((s) => s.id === id);
        if (i >= 0) sites.splice(i, 1);
        // Drop any interaction types that referenced the removed site.
        for (let k = types.length - 1; k >= 0; k--) {
          if (types[k].siteA === id || types[k].siteB === id) types.splice(k, 1);
        }
        renderSiteList();
        renderTypeSiteSelectors();
        renderTypeList();
        renderTypeResults();
      }),
    );
  }
  renderTypeSiteSelectors();
}

function renderTypeSiteSelectors(): void {
  const a = document.getElementById("type-site-a") as HTMLSelectElement | null;
  const b = document.getElementById("type-site-b") as HTMLSelectElement | null;
  if (!a || !b) return;
  const opts = sites.map((s) => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join("");
  const keepA = a.value, keepB = b.value;
  a.innerHTML = opts;
  b.innerHTML = opts;
  if (sites.some((s) => s.id === keepA)) a.value = keepA;
  if (sites.some((s) => s.id === keepB)) b.value = keepB;
}

function renderTypeList(): void {
  const host = document.getElementById("type-list");
  if (!host) return;
  const nameOf = (id: string) => sites.find((s) => s.id === id)?.name ?? "?";
  if (types.length === 0) {
    host.innerHTML = `<p class="hint">${t("layers.typeNone")}</p>`;
    return;
  }
  host.innerHTML = types
    .map(
      (ty) =>
        `<div class="site-row" data-id="${ty.id}"><span><b>${escapeHtml(ty.name)}</b> ` +
        `<span class="hint">${escapeHtml(nameOf(ty.siteA))} × ${escapeHtml(nameOf(ty.siteB))}</span></span>` +
        `<button class="type-del" data-id="${ty.id}" title="${t("f.delete")}">✕</button></div>`,
    )
    .join("");
  host.querySelectorAll<HTMLButtonElement>(".type-del").forEach((btn) =>
    btn.addEventListener("click", () => {
      const i = types.findIndex((ty) => ty.id === btn.dataset.id);
      if (i >= 0) types.splice(i, 1);
      renderTypeList();
      renderTypeResults();
    }),
  );
}

function renderTypeResults(): void {
  const host = document.getElementById("type-results");
  const statusEl = document.getElementById("type-status");
  if (!host || !statusEl) return;
  const source = (document.getElementById("contrib-source") as HTMLSelectElement).value as
    | "atmdg"
    | "ibsiw";
  const data = source === "atmdg" ? igmhContrib.atmdg : igmhContrib.ibsiw;
  if (!data || types.length === 0) {
    host.innerHTML = "";
    lastTypeResults = [];
    statusEl.textContent = data ? "" : t("layers.contribNeed");
    return;
  }
  const grandTotal =
    source === "atmdg" && igmhContrib.atmdg?.pairSum !== undefined
      ? igmhContrib.atmdg.pairSum
      : data.pairs.reduce((acc, p) => acc + p.value, 0);
  lastTypeResults = computeTypeContributions(sites, types, data.pairs, grandTotal);
  const rows = lastTypeResults
    .map(
      (r) =>
        `<tr><td>${escapeHtml(r.name)} <span class="hint">(${escapeHtml(r.siteAName)}×${escapeHtml(r.siteBName)})</span></td>` +
        `<td class="num">${r.value.toFixed(6)} <span class="contrib-pct">(${r.percent.toFixed(2)}%)</span></td>` +
        `<td class="num hint">${r.count}</td></tr>`,
    )
    .join("");
  host.innerHTML =
    `<table class="contrib-table"><thead><tr><th style="text-align:left">${t("layers.typeColName")}</th>` +
    `<th style="text-align:right">${t("layers.typeColValue")}</th>` +
    `<th style="text-align:right">${t("layers.typeColPairs")}</th></tr></thead>` +
    `<tbody>${rows}</tbody></table>`;
  const sum = lastTypeResults.reduce((a, r) => a + r.percent, 0);
  statusEl.textContent = `${t("layers.typeTotalPct")} ${sum.toFixed(2)}% / 100% — ${t("layers.typeGrand")} ${grandTotal.toFixed(6)}`;
}

document.getElementById("site-add")!.addEventListener("click", () => {
  const nameEl = document.getElementById("site-name") as HTMLInputElement;
  const atomsEl = document.getElementById("site-atoms") as HTMLInputElement;
  const atoms = parseAtomSpec(atomsEl.value);
  if (atoms.length === 0) {
    document.getElementById("type-status")!.textContent = t("layers.siteBadAtoms");
    return;
  }
  const name = nameEl.value.trim() || `${t("layers.siteDefault")} ${sites.length + 1}`;
  sites.push({ id: newId("s"), name, atoms });
  nameEl.value = "";
  atomsEl.value = "";
  renderSiteList();
});

document.getElementById("type-add")!.addEventListener("click", () => {
  const nameEl = document.getElementById("type-name") as HTMLInputElement;
  const a = (document.getElementById("type-site-a") as HTMLSelectElement).value;
  const b = (document.getElementById("type-site-b") as HTMLSelectElement).value;
  if (!a || !b) {
    document.getElementById("type-status")!.textContent = t("layers.typeNeedSites");
    return;
  }
  const name = nameEl.value.trim() || `${a === b ? "self" : "A×B"}`;
  types.push({ id: newId("t"), name, siteA: a, siteB: b });
  nameEl.value = "";
  renderTypeList();
  renderTypeResults();
});

document.getElementById("type-csv")!.addEventListener("click", () => {
  if (lastTypeResults.length === 0) return;
  const lines = ["type,siteA,siteB,value,percent,pairCount"];
  for (const r of lastTypeResults) {
    lines.push(`${r.name},${r.siteAName},${r.siteBName},${r.value},${r.percent},${r.count}`);
  }
  downloadFile("igmh_interaction_types.csv", lines.join("\n"), "text/csv");
});

// Initial empty render.
renderSiteList();
renderTypeList();

function buildIGMH(): void {
  const quantity = (document.getElementById("igmh-quantity") as HTMLSelectElement)
    .value as "dg_inter" | "dg_intra" | "dg";
  const surfaceCube = igmhCubes[quantity];
  if (!surfaceCube || !igmhCubes.sl2r) {
    igmhStatus.textContent = t("layers.igmhNeedFiles");
    return;
  }
  const iso = parseFloat((document.getElementById("igmh-iso") as HTMLInputElement).value) || 0.3;
  const cmin = parseFloat((document.getElementById("igmh-cmin") as HTMLInputElement).value);
  const cmax = parseFloat((document.getElementById("igmh-cmax") as HTMLInputElement).value);
  const opacity = parseFloat((document.getElementById("igmh-opacity") as HTMLInputElement).value);
  const step = parseInt((document.getElementById("igmh-step") as HTMLSelectElement).value, 10);
  buildSurfaceFromCubes({
    surfaceCube,
    colorCube: igmhCubes.sl2r,
    iso,
    cmin,
    cmax,
    opacity,
    step,
    statusEl: igmhStatus,
  });
}

document.getElementById("igmh-build")!.addEventListener("click", buildIGMH);

function cubeMsg(g: CubeGrid) {
  return {
    nx: g.nx, ny: g.ny, nz: g.nz,
    origin: g.origin, va: g.va, vb: g.vb, vc: g.vc,
    data: g.data.slice(), // copy so the stored grid survives repeated builds
  };
}

document.getElementById("nci-build")!.addEventListener("click", buildNCI);
document.getElementById("nci-visible")!.addEventListener("change", (e) => {
  const on = (e.target as HTMLInputElement).checked;
  viewer.setNCIVisible(on);
  const cb = document.getElementById("nci-colorbar")!;
  cb.hidden = !(on && viewer.hasNCISurface());
});

// --- NCI clip region UI ---
const clipPickBtn = document.getElementById("nci-clip-pick") as HTMLButtonElement;
const clipMidBtn = document.getElementById("nci-clip-mid") as HTMLButtonElement;
const clipBody = document.getElementById("nci-clip-body")!;

function defaultClipRadius(): number {
  const v = parseFloat((document.getElementById("nci-clip-radius") as HTMLInputElement).value);
  return Number.isNaN(v) || v <= 0 ? 3.0 : v;
}

function syncClipEnabled(): void {
  const on = (document.getElementById("nci-clip-on") as HTMLInputElement).checked;
  clipBody.classList.toggle("disabled", !on);
  clipBody.querySelectorAll<HTMLButtonElement | HTMLInputElement>("button,input").forEach((el) => {
    el.disabled = !on;
  });
}
document.getElementById("nci-clip-on")!.addEventListener("change", syncClipEnabled);

// Pick-centre mode: toggles the viewer's generic pick mode.
clipPickBtn.addEventListener("click", () => {
  const on = !viewer.isPicking();
  viewer.setPickMode(on);
  clipPickBtn.classList.toggle("active", on);
  clipPickBtn.textContent = on ? t("nci.clipPicking") : t("nci.clipPick");
});

function handleClipPick(what: { kind: "cp"; number: number } | { kind: "atom"; serial: number }): void {
  // Add the picked object as a centre with the default radius.
  const r = defaultClipRadius();
  const id = `c${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
  if (what.kind === "cp") clipCenters.push({ id, kind: "cp", number: what.number, radius: r });
  else clipCenters.push({ id, kind: "atom", serial: what.serial, radius: r });
  updateClipMidButton();
  renderClipList();
}

function updateClipMidButton(): void {
  // Enable "midpoint" when there are at least 2 centres to combine.
  clipMidBtn.disabled =
    !(document.getElementById("nci-clip-on") as HTMLInputElement).checked || clipCenters.length < 2;
}

// Midpoint of the last two centres in the list.
clipMidBtn.addEventListener("click", () => {
  if (clipCenters.length < 2) return;
  const c1 = clipCenters[clipCenters.length - 2];
  const c2 = clipCenters[clipCenters.length - 1];
  const p1 = clipCenterPos(c1);
  const p2 = clipCenterPos(c2);
  if (!p1 || !p2) return;
  const id = `c${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
  clipCenters.push({
    id, kind: "mid",
    aLabel: `${t("nci.clipMidOf")}: ${clipLabel(c1)} / ${clipLabel(c2)}`,
    a: p1, b: p2, radius: defaultClipRadius(),
  });
  renderClipList();
});

function renderClipList(): void {
  const container = document.getElementById("nci-clip-list")!;
  if (clipCenters.length === 0) {
    container.innerHTML = `<p class="hint">${t("nci.clipEmpty")}</p>`;
    updateClipMidButton();
    return;
  }
  container.innerHTML = clipCenters
    .map(
      (c) => `<div class="pref-row" data-clip="${c.id}">
        <label>${escapeHtml(clipLabel(c))}</label>
        <span>
          <input type="number" class="clip-r" data-clip="${c.id}" step="0.5" min="0.5" value="${c.radius}" style="width:58px" /> Å
          <button class="clip-del" data-clip="${c.id}" title="${t("f.delete")}">✕</button>
        </span>
      </div>`,
    )
    .join("");
  container.querySelectorAll<HTMLInputElement>(".clip-r").forEach((inp) => {
    inp.addEventListener("input", () => {
      const c = clipCenters.find((x) => x.id === inp.dataset.clip);
      if (c) c.radius = parseFloat(inp.value) || c.radius;
      refreshClipSpheres();
    });
  });
  container.querySelectorAll<HTMLButtonElement>(".clip-del").forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = clipCenters.findIndex((x) => x.id === btn.dataset.clip);
      if (i >= 0) clipCenters.splice(i, 1);
      renderClipList();
    });
  });
  updateClipMidButton();
  refreshClipSpheres();
}

/** Refresh the translucent clip-sphere indicators in the 3D view. */
function refreshClipSpheres(): void {
  const show = (document.getElementById("nci-clip-show") as HTMLInputElement).checked;
  const color = (document.getElementById("nci-clip-color") as HTMLInputElement).value;
  const opacity = parseFloat((document.getElementById("nci-clip-opacity") as HTMLInputElement).value);
  // Spheres follow the current centres (shown regardless of the clip-on state,
  // so the user can preview placement before applying the clip).
  const spheres: { x: number; y: number; z: number; r: number }[] = [];
  for (const c of clipCenters) {
    const p = clipCenterPos(c);
    if (p) spheres.push({ x: p[0], y: p[1], z: p[2], r: c.radius });
  }
  viewer.setClipSpheres(spheres, color, opacity, show);
}
["nci-clip-show", "nci-clip-color", "nci-clip-opacity"].forEach((id) =>
  document.getElementById(id)!.addEventListener("input", refreshClipSpheres),
);

syncClipEnabled();
renderClipList();

/** Draw the NCI colour bar (blue=min, green=0, red=max) and show it. */
function updateNCIColorbar(cmin: number, cmax: number, visible: boolean): void {
  const wrap = document.getElementById("nci-colorbar")!;
  wrap.hidden = !visible;
  (document.getElementById("nci-cb-min") as HTMLElement).textContent = cmin.toFixed(3);
  (document.getElementById("nci-cb-max") as HTMLElement).textContent = (cmax >= 0 ? "+" : "") + cmax.toFixed(3);
  const canvas = document.getElementById("nci-cb-canvas") as HTMLCanvasElement;
  const ctx = canvas.getContext("2d")!;
  const h = canvas.height;
  const w = canvas.width;
  for (let y = 0; y < h; y++) {
    const t = 1 - y / (h - 1); // top = max (red), bottom = min (blue)
    const [r, g, b] = nciColor01(t);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y, w, 1);
  }
}
document.getElementById("nci-opacity")!.addEventListener("input", (e) => {
  viewer.setNCIOpacity(parseFloat((e.target as HTMLInputElement).value));
});
document.getElementById("view-legend-toggle")!.addEventListener("click", () => {
  const el = document.getElementById("legend")!;
  el.style.display = el.style.display === "none" ? "" : "none";
});

// Esc exits measure / bond modes.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (viewer.isMeasuring()) {
    viewer.setMeasureMode(false);
    measureBtn.classList.remove("active");
    document.getElementById("measure-hint")!.hidden = true;
  }
  if (viewer.isBonding()) {
    viewer.setBondMode(false);
    bondBtn.classList.remove("active");
    bondHint.hidden = true;
  }
  if (viewer.isPicking()) {
    viewer.setPickMode(false);
    clipPickBtn.classList.remove("active");
    clipPickBtn.textContent = t("nci.clipPick");
  }
});

// ----------------------------------------------------------------- legend
function renderLegend(): void {
  const body = document.getElementById("legend-body")!;
  const kindRows: Array<[CPKind, string, string]> = [
    ["NCP", t("cp.ncpShort"), "toggle-ncp"],
    ["BCP", t("cp.bcpShort"), "toggle-bcp"],
    ["RCP", t("cp.rcpShort"), "toggle-rcp"],
    ["CCP", t("cp.ccpShort"), "toggle-ccp"],
  ];
  // Only list CP kinds whose Layers toggle is currently on.
  const cpRows = kindRows
    .filter(([, , toggleId]) => checkbox(toggleId))
    .map(([k, label]) => {
      const s = prefs.cpStyles[k as CPStyleKind];
      const color = s?.color ?? "#" + CP_COLORS[k].toString(16).padStart(6, "0");
      const shape = s?.shape ?? "sphere";
      return `<div class="legend-row"><span class="legend-mark ${shape}" style="background:${color}"></span>${label}</div>`;
    })
    .join("");

  // Path row, only when the paths layer is on and data exists.
  const pathRow =
    data.paths && checkbox("toggle-paths")
      ? `<div class="legend-row"><span class="legend-mark" style="background:${prefs.pathColor};height:3px"></span>${t("legend.paths")}</div>`
      : "";

  // Group rows: grouped CPs are always visible (independent of kind toggles),
  // so show every non-empty group.
  const groupRows = groups
    .list()
    .filter((g) => g.members.length > 0)
    .map(
      (g) =>
        `<div class="legend-row"><span class="legend-mark ${g.style.shape}" style="background:${g.style.color}"></span>${escapeHtml(g.name)}</div>`,
    )
    .join("");

  const sections = [cpRows, pathRow].filter(Boolean).join("");
  body.innerHTML =
    (sections || `<div class="legend-row" style="color:var(--text-dim)">${t("legend.nothing")}</div>`) +
    (groupRows ? `<hr style="border-color:#2a2a32;margin:6px 0">${groupRows}` : "");
}

// ----------------------------------------------------------------- CP list / extraction
type SortKey = "number" | "density" | "vgRatio" | "laplacian" | "energyH";
type RangeKey = "density" | "vgRatio" | "laplacian" | "energyH" | "lagrangianG";

function currentListCPs(): CPProperties[] {
  const all = data.cpProps ?? [];
  const kind = (document.getElementById("filter-kind") as HTMLSelectElement).value;
  const sortKey = (document.getElementById("sort-key") as HTMLSelectElement).value as SortKey;
  const dir = (document.getElementById("sort-dir") as HTMLSelectElement).value;

  let list = kind ? all.filter((c) => c.type.kind === kind) : all.slice();
  const val = (c: CPProperties): number => {
    if (sortKey === "number") return c.number;
    return (c[sortKey] as number | undefined) ?? Number.NEGATIVE_INFINITY;
  };
  list.sort((a, b) => (dir === "desc" ? val(b) - val(a) : val(a) - val(b)));
  return list;
}

function renderCPList(): void {
  const countEl = document.getElementById("cp-list-count")!;
  const tableEl = document.getElementById("cp-list-table")!;
  if (!data.cpProps || data.cpProps.length === 0) {
    countEl.textContent = t("list.needCpprop");
    tableEl.innerHTML = "";
    return;
  }
  const list = currentListCPs();
  countEl.textContent = `${list.length} / ${data.cpProps.length} ${t("list.countSuffix")}`;
  const rows = list
    .map((c) => {
      const grp = groups.groupNamesOf(c.number);
      return `<tr data-cp="${c.number}">
        <td>${c.number}</td>
        <td>${c.type.signature}</td>
        <td>${num(c.density)}</td>
        <td>${num(c.vgRatio)}</td>
        <td>${num(c.laplacian)}</td>
        <td>${escapeHtml(grp)}</td>
      </tr>`;
    })
    .join("");
  tableEl.innerHTML = `<table>
    <thead><tr><th>CP</th><th>Type</th><th>ρ(r)</th><th>|V|/G</th><th>∇²ρ</th><th>Group</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
  tableEl.querySelectorAll<HTMLTableRowElement>("tbody tr").forEach((tr) => {
    tr.addEventListener("click", () => {
      const n = parseInt(tr.dataset.cp!, 10);
      viewer.focusCameraOnCP(n);
      const cp = data.cpProps?.find((c) => c.number === n) ?? null;
      renderCPInfo(cp, n);
    });
  });
}

function num(n: number | undefined): string {
  if (n === undefined || Number.isNaN(n)) return "—";
  if (Math.abs(n) !== 0 && (Math.abs(n) >= 1e4 || Math.abs(n) < 1e-3)) return n.toExponential(3);
  return n.toFixed(4);
}

// Filter / sort controls re-render the list.
["filter-kind", "sort-key", "sort-dir"].forEach((id) =>
  document.getElementById(id)!.addEventListener("change", renderCPList),
);

// Range extraction -> register matching CPs into a chosen group.
function renderRangeGroupSelect(): void {
  const sel = document.getElementById("range-group") as HTMLSelectElement;
  const opts = groups.list().map((g) => `<option value="${g.id}">${escapeHtml(g.name)}</option>`);
  sel.innerHTML = opts.length
    ? opts.join("")
    : `<option value="">${t("msg.createGroupFirst")}</option>`;
}

document.getElementById("range-add")!.addEventListener("click", () => {
  if (!data.cpProps) return;
  const key = (document.getElementById("range-key") as HTMLSelectElement).value as RangeKey;
  const minStr = (document.getElementById("range-min") as HTMLInputElement).value;
  const maxStr = (document.getElementById("range-max") as HTMLInputElement).value;
  const groupId = (document.getElementById("range-group") as HTMLSelectElement).value;
  if (!groupId) {
    alert(t("range.needGroup"));
    return;
  }
  const min = minStr === "" ? -Infinity : parseFloat(minStr);
  const max = maxStr === "" ? Infinity : parseFloat(maxStr);
  const kindFilter = (document.getElementById("filter-kind") as HTMLSelectElement).value;

  let count = 0;
  for (const c of data.cpProps) {
    if (kindFilter && c.type.kind !== kindFilter) continue;
    const v = c[key] as number | undefined;
    if (v === undefined || Number.isNaN(v)) continue;
    if (v >= min && v <= max) {
      if (!groups.isMember(groupId, c.number)) groups.toggleMember(groupId, c.number);
      selected.set(c.number, c);
      count++;
    }
  }
  applyGroupStyles();
  renderGroups();
  renderCPList();
  renderSelection();
  enterSelectMode();
  alert(`${count} ${t("range.registered")}`);
});

// Rebuild list/legend/range-select when the list tab or data changes.
document.querySelector<HTMLButtonElement>('[data-tab="list"]')!.addEventListener("click", () => {
  renderCPList();
  renderRangeGroupSelect();
});

// ----------------------------------------------------------------- session save/load
interface SessionFile {
  version: 1;
  data: AppData;
  prefs: Preferences;
  groups: ReturnType<GroupStore["list"]>;
  activeGroup: string | null;
  selected: number[];
  manualBonds?: { a: number; b: number }[];
}

document.getElementById("session-save")!.addEventListener("click", () => {
  const session: SessionFile = {
    version: 1,
    data,
    prefs,
    groups: groups.list(),
    activeGroup: groups.getActiveId(),
    selected: Array.from(selected.keys()),
    manualBonds: viewer.getManualBonds(),
  };
  downloadFile("supramolyze_session.json", JSON.stringify(session), "application/json");
});

(document.getElementById("session-load") as HTMLInputElement).addEventListener("change", async (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  try {
    const session = JSON.parse(await file.text()) as SessionFile;
    if (session.version !== 1 || !session.data) throw new Error(t("session.badFormat"));

    // Restore parsed data.
    data.mol = session.data.mol;
    data.cps = session.data.cps;
    data.paths = session.data.paths;
    data.cpProps = session.data.cpProps;

    // Restore prefs (merge onto defaults so missing fields stay valid).
    Object.assign(prefs, structuredClone(defaultPrefs), session.prefs);

    // Restore groups + selection.
    groups.replaceAll(session.groups ?? [], session.activeGroup ?? null);
    selected.clear();
    for (const n of session.selected ?? []) {
      const cp = data.cpProps?.find((c) => c.number === n);
      if (cp) selected.set(n, cp);
    }

    // Restore manual bonds before rebuilding the molecule.
    viewer.setManualBonds(session.manualBonds ?? []);

    // Re-render everything.
    viewer.applyPreferences(prefs, data);
    rebuildScene();
    renderSelection();
    if (selected.size > 0) enterSelectMode();
    buildCPStyleEditors();
    buildAtomColorEditors();
    buildMaterialOverrideEditors();
    // sync the simple pref inputs with restored values
    syncPrefInputs();
    alert(t("session.loaded"));
  } catch (err) {
    alert(t("session.loadFailed") + (err as Error).message);
  }
  (e.target as HTMLInputElement).value = "";
});

/** Push current pref values back into the basic Preferences inputs. */
function syncPrefInputs(): void {
  const set = (id: string, v: string) => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (el) el.value = v;
  };
  set("pref-bg", prefs.backgroundColor);
  set("pref-material", prefs.material);
  set("pref-draw-style", prefs.drawStyle);
  set("pref-projection", viewer.getProjection());
  set("dp-ball-atom", String(prefs.drawParams.ballAtomScale));
  set("dp-ball-bond", String(prefs.drawParams.ballBondRadius));
  set("dp-stick", String(prefs.drawParams.stickRadius));
  set("dp-wire", String(prefs.drawParams.wireWidth));
  set("dp-vdw", String(prefs.drawParams.vdwScale));
  showDrawParams(prefs.drawStyle);
  set("pref-atom-scale", String(prefs.atomScale));
  set("pref-bond-scale", String(prefs.bondScale));
  set("pref-cp-scale", String(prefs.cpScale));
  set("pref-path-color", prefs.pathColor);
  set("pref-path-opacity", String(prefs.pathOpacity));
  set("pref-focus-color", prefs.focusStyle.color);
  set("pref-focus-ring", String(prefs.focusStyle.ringScale));
  set("pref-focus-label", String(prefs.focusStyle.labelSize));
  set("pref-select-color", prefs.selectStyle.color);
  set("pref-select-intensity", String(prefs.selectStyle.intensity));
  set("pref-select-scale", String(prefs.selectStyle.scale));
  set("light-ambient", String(prefs.lighting.ambient));
  set("light-key", String(prefs.lighting.key));
  set("light-hemi", String(prefs.lighting.hemisphere));
  set("fog-density", String(prefs.fog.density));
  const chk = (id: string, on: boolean) => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (el) el.checked = on;
  };
  chk("light-headlight", prefs.lighting.headlight);
  chk("fog-enabled", prefs.fog.enabled);
}

// ----------------------------------------------------------------- sample data
function loadSample(): void {
  // Inlined at build time (works on web and in the packaged desktop app).
  data.mol = parsePdb(sampleMol);
  data.cps = parsePdb(sampleCPs);
  data.paths = parsePdb(samplePaths, { asPaths: true });
  data.cpProps = parseCPprop(sampleCPprop);
  try {
    cubeFunc1 = parseCube(sampleFunc1);
    cubeFunc2 = parseCube(sampleFunc2);
    nciStatus.textContent = t("nci.sampleLoaded");
  } catch {
    /* ignore cube parse issues */
  }
  rebuildScene();
  updateFileStatus();
}
document.getElementById("load-sample")!.addEventListener("click", () => loadSample());

updateFileStatus();

// Seed the undo history with the initial settings state (baseline).
undoStack.push(captureSnapshot());

// ----------------------------------------------------------------- i18n
initLang();
applyStaticTranslations();
document.documentElement.lang = getLang();
document.getElementById("lang-toggle")!.addEventListener("click", () => {
  setLang(getLang() === "ja" ? "en" : "ja");
  // Re-render dynamically generated UI so it picks up the new language.
  buildCPStyleEditors();
  buildAtomColorEditors();
  buildMaterialOverrideEditors();
  renderGroups();
  renderLegend();
  renderCPList();
  renderRangeGroupSelect();
  renderSelection();
});

// ----------------------------------------------------------------- Multiwfn integration (desktop only)
interface MwResult { ok: boolean; code?: number; error?: string; text?: string }
interface MwApi {
  isElectron?: boolean;
  pickMultiwfnDir?: () => Promise<string | null>;
  pickFchk?: () => Promise<string | null>;
  runAIM?: (o: { mwDir: string; fchkPath: string }) => Promise<MwResult>;
  runNCI?: (o: { mwDir: string; fchkPath: string; grid: number }) => Promise<MwResult>;
  runIGMH?: (o: {
    mwDir: string;
    fchkPath: string;
    grid: number;
    contribGrid: number;
    fragments: string[];
  }) => Promise<MwResult>;
  readOutput?: (o: { mwDir: string; name: string }) => Promise<MwResult>;
  onMwLog?: (cb: (line: string) => void) => void;
  pickSaveDir?: () => Promise<string | null>;
  saveOutputs?: (o: { mwDir: string; destDir: string; names: string[] }) => Promise<{ ok: boolean; copied?: number; error?: string }>;
}

const AIM_FILES = ["CPprop.txt", "CPs.pdb", "mol.pdb", "paths.pdb"];
const NCI_FILES = ["output.txt", "func1.cub", "func2.cub"];
const IGMH_FILES = [
  "output.txt", "dg_inter.cub", "dg_intra.cub", "dg.cub", "sl2r.cub",
  "atmdg.txt", "IBSIW.txt", "atmdg.pdb",
];
const mw = (window as unknown as { supramolyze?: MwApi }).supramolyze;

if (mw?.isElectron && mw.runAIM) {
  const section = document.getElementById("mw-section")!;
  section.hidden = false;

  const MW_DIR_KEY = "supramolyze.mwDir";
  const MW_SAVE_KEY = "supramolyze.mwSaveDir";
  let mwDir = localStorage.getItem(MW_DIR_KEY) || "";
  let fchkPath = "";
  let saveDir = localStorage.getItem(MW_SAVE_KEY) || "";
  let lastOutputs: string[] = []; // files produced by the most recent run
  const dirPathEl = document.getElementById("mw-dir-path")!;
  const fchkPathEl = document.getElementById("mw-fchk-path")!;
  const statusEl = document.getElementById("mw-status")!;
  const logEl = document.getElementById("mw-log")!;
  const btnAim = document.getElementById("mw-run-aim") as HTMLButtonElement;
  const btnNci = document.getElementById("mw-run-nci") as HTMLButtonElement;

  const saveDirEl = document.getElementById("mw-savedir-path")!;
  const btnSaveNow = document.getElementById("mw-save-now") as HTMLButtonElement;
  const autoSaveChk = document.getElementById("mw-save-auto") as HTMLInputElement;

  if (mwDir) dirPathEl.textContent = mwDir;
  if (saveDir) saveDirEl.textContent = saveDir;
  mw.onMwLog?.((line) => {
    logEl.textContent += line;
    logEl.scrollTop = logEl.scrollHeight;
  });

  async function saveOutputsTo(names: string[]): Promise<void> {
    if (!saveDir || names.length === 0) return;
    const r = await mw!.saveOutputs!({ mwDir, destDir: saveDir, names });
    if (r.ok) statusEl.textContent = `${t("mw.saved")} (${r.copied})`;
    else statusEl.textContent = t("mw.failed") + (r.error ?? "");
  }

  document.getElementById("mw-pick-savedir")!.addEventListener("click", async () => {
    const d = await mw!.pickSaveDir!();
    if (d) { saveDir = d; localStorage.setItem(MW_SAVE_KEY, d); saveDirEl.textContent = d; }
  });
  btnSaveNow.addEventListener("click", async () => {
    if (!saveDir) { statusEl.textContent = t("mw.noSaveDir"); return; }
    if (lastOutputs.length === 0) { statusEl.textContent = t("mw.noOutputs"); return; }
    await saveOutputsTo(lastOutputs);
  });

  const btnIgmh = document.getElementById("mw-run-igmh") as HTMLButtonElement;
  function refreshMwButtons(): void {
    const ready = !!mwDir && !!fchkPath;
    btnAim.disabled = !ready;
    btnNci.disabled = !ready;
    btnIgmh.disabled = !ready;
  }
  refreshMwButtons();

  document.getElementById("mw-pick-dir")!.addEventListener("click", async () => {
    const d = await mw!.pickMultiwfnDir!();
    if (d) { mwDir = d; localStorage.setItem(MW_DIR_KEY, d); dirPathEl.textContent = d; refreshMwButtons(); }
  });
  document.getElementById("mw-pick-fchk")!.addEventListener("click", async () => {
    const f = await mw!.pickFchk!();
    if (f) { fchkPath = f; fchkPathEl.textContent = f; refreshMwButtons(); }
  });

  // After a run, read the produced files from the Multiwfn folder and load them.
  async function loadAimOutputs(): Promise<void> {
    const files: Array<[string, (text: string) => void]> = [
      ["CPprop.txt", (txt) => { data.cpProps = parseCPprop(txt); }],
      ["CPs.pdb", (txt) => { data.cps = parsePdb(txt); }],
      ["mol.pdb", (txt) => { data.mol = parsePdb(txt); }],
      ["paths.pdb", (txt) => { data.paths = parsePdb(txt, { asPaths: true }); }],
    ];
    for (const [name, apply] of files) {
      const r = await mw!.readOutput!({ mwDir, name });
      if (r.ok && r.text) apply(r.text);
    }
    rebuildScene();
    updateFileStatus();
  }
  async function loadNciOutputs(): Promise<void> {
    const out = await mw!.readOutput!({ mwDir, name: "output.txt" });
    if (out.ok && out.text) {
      const file = new File([out.text], "output.txt", { type: "text/plain" });
      void loadRDG(file);
    }
    const f1 = await mw!.readOutput!({ mwDir, name: "func1.cub" });
    const f2 = await mw!.readOutput!({ mwDir, name: "func2.cub" });
    if (f1.ok && f1.text) cubeFunc1 = parseCube(f1.text);
    if (f2.ok && f2.text) cubeFunc2 = parseCube(f2.text);
    updateFileStatus();
    nciStatus.textContent = cubeFunc1 && cubeFunc2 ? t("nci.pressBuild") : "";
  }

  // IGMH: the scatter (output.txt) loads like NCI. The three δg cubes plus the
  // sl2r colour cube are cached in `igmhCubes`; the surface is built from the
  // Layers tab "IGMH iso-surface" section, where the user picks which δg to use.
  async function loadIgmhOutputs(): Promise<void> {
    const out = await mw!.readOutput!({ mwDir, name: "output.txt" });
    if (out.ok && out.text) {
      const file = new File([out.text], "output.txt", { type: "text/plain" });
      void loadRDG(file);
    }
    const names: { key: keyof typeof igmhCubes; file: string }[] = [
      { key: "dg_inter", file: "dg_inter.cub" },
      { key: "dg_intra", file: "dg_intra.cub" },
      { key: "dg", file: "dg.cub" },
      { key: "sl2r", file: "sl2r.cub" },
    ];
    for (const { key, file } of names) {
      const r = await mw!.readOutput!({ mwDir, name: file });
      if (r.ok && r.text) igmhCubes[key] = parseCube(r.text);
    }
    // Contribution outputs (best-effort): parse the text files, flag presence.
    const atmdg = await mw!.readOutput!({ mwDir, name: "atmdg.txt" });
    if (atmdg.ok && atmdg.text) {
      igmhContrib.atmdg = parseAtmdg(atmdg.text);
      igmhContribLoaded["atmdg.txt"] = true;
    }
    const ibsiw = await mw!.readOutput!({ mwDir, name: "IBSIW.txt" });
    if (ibsiw.ok && ibsiw.text) {
      igmhContrib.ibsiw = parseIbsiw(ibsiw.text);
      igmhContribLoaded["IBSIW.txt"] = true;
    }
    const pdb = await mw!.readOutput!({ mwDir, name: "atmdg.pdb" });
    if (pdb.ok && pdb.text) {
      igmhContribLoaded["atmdg.pdb"] = true;
      loadAtmdgPdb(pdb.text);
    }
    renderContribTables();
    renderTypeResults();
    applyAtomColoring();
    updateFileStatus();
    const ready = !!(igmhCubes.dg_inter && igmhCubes.sl2r);
    igmhStatus.textContent = ready ? t("layers.igmhReady") : "";
  }

  btnAim.addEventListener("click", async () => {
    statusEl.textContent = t("mw.running");
    btnAim.disabled = true; btnNci.disabled = true;
    const r = await mw!.runAIM!({ mwDir, fchkPath });
    if (r.ok) {
      statusEl.textContent = t("mw.doneAim");
      lastOutputs = AIM_FILES;
      await loadAimOutputs();
      if (autoSaveChk.checked && saveDir) await saveOutputsTo(AIM_FILES);
    } else statusEl.textContent = t("mw.failed") + (r.error ?? `code ${r.code}`);
    refreshMwButtons();
  });
  btnNci.addEventListener("click", async () => {
    const grid = parseInt((document.getElementById("mw-grid") as HTMLSelectElement).value, 10);
    statusEl.textContent = t("mw.running");
    btnAim.disabled = true; btnNci.disabled = true;
    const r = await mw!.runNCI!({ mwDir, fchkPath, grid });
    if (r.ok) {
      statusEl.textContent = t("mw.doneNci");
      lastOutputs = NCI_FILES;
      await loadNciOutputs();
      if (autoSaveChk.checked && saveDir) await saveOutputsTo(NCI_FILES);
    } else statusEl.textContent = t("mw.failed") + (r.error ?? `code ${r.code}`);
    refreshMwButtons();
  });

  btnIgmh.addEventListener("click", async () => {
    const f1 = (document.getElementById("mw-frag1") as HTMLInputElement).value.trim();
    const f2 = (document.getElementById("mw-frag2") as HTMLInputElement).value.trim();
    if (!mwDir || !fchkPath) { statusEl.textContent = t("mw.needDirFchk"); return; }
    if (!f1 || !f2) { statusEl.textContent = t("mw.needFragments"); return; }
    const grid = parseInt((document.getElementById("mw-igmh-grid") as HTMLSelectElement).value, 10);
    const contribGrid = parseInt(
      (document.getElementById("mw-igmh-contrib-grid") as HTMLSelectElement).value,
      10,
    );
    statusEl.textContent = t("mw.running");
    btnAim.disabled = true; btnNci.disabled = true; btnIgmh.disabled = true;
    const r = await mw!.runIGMH!({ mwDir, fchkPath, grid, contribGrid, fragments: [f1, f2] });
    if (r.ok) {
      statusEl.textContent = t("mw.doneIgmh");
      lastOutputs = IGMH_FILES;
      await loadIgmhOutputs();
      if (autoSaveChk.checked && saveDir) await saveOutputsTo(IGMH_FILES);
    } else statusEl.textContent = t("mw.failed") + (r.error ?? `code ${r.code}`);
    refreshMwButtons();
  });
}
