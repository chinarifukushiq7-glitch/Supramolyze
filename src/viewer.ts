import * as THREE from "three";
import type { CPKind, CPProperties, CPShape, CPStyleKind, PdbModel, Preferences } from "./types";
import { elementColor, elementRadius } from "./elements";

/** A rendered CP, linking a mesh back to its properties. */
interface CPObject {
  mesh: THREE.Mesh;
  kind: CPKind;
  props?: CPProperties; // matched by CP number
  number: number;
  baseColor: THREE.Color;
  /** True if this CP belongs to a user group (rendered in groupedCPGroup). */
  grouped: boolean;
}

export interface ViewerCallbacks {
  onCPClick: (cp: CPProperties | null, number: number, kind: CPKind) => void;
  onCPDoubleClick: (cp: CPProperties | null, number: number, kind: CPKind) => void;
  /** Reports a completed distance measurement (two points, Å). */
  onMeasure?: (distance: number, labelA: string, labelB: string) => void;
  /** Bond-add mode: step=1 after first atom pick, step=2 after bond created. */
  onBondPick?: (step: number, serial: number) => void;
  /** A manual bond was added (atom serials). */
  onBondAdded?: (a: number, b: number) => void;
  /** Generic pick mode: reports a clicked atom or CP. */
  onPick?: (what: { kind: "atom"; serial: number } | { kind: "cp"; number: number }) => void;
}

export class Viewer {
  private scene = new THREE.Scene();
  private perspCamera: THREE.PerspectiveCamera;
  private orthoCamera: THREE.OrthographicCamera;
  private camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  private projection: "perspective" | "orthographic" = "perspective";
  private renderer: THREE.WebGLRenderer;
  private canvas: HTMLCanvasElement;

  private molGroup = new THREE.Group();
  private pathGroup = new THREE.Group();
  private cpGroups: Record<CPKind, THREE.Group> = {
    NCP: new THREE.Group(),
    BCP: new THREE.Group(),
    RCP: new THREE.Group(),
    CCP: new THREE.Group(),
    UNKNOWN: new THREE.Group(),
  };
  private cpObjects: CPObject[] = [];

  // Trackball camera state: orbit around `target` at `distance`, with the
  // view orientation stored as a quaternion so there is no gimbal lock and
  // the model can be rotated freely in any direction (full 360°).
  private target = new THREE.Vector3(0, 0, 0);
  private distance = 20;
  private orientation = new THREE.Quaternion(); // camera-from-target rotation

  private raycaster = new THREE.Raycaster();
  private selectedNumbers = new Set<number>();

  // Lights (configurable).
  private ambientLight!: THREE.AmbientLight;
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private headlight = true;

  // Single-click focus highlight (distinct from double-click selection).
  private focusedNumber = -1;
  private focusRing: THREE.Mesh | null = null; // cyan outline around focused CP
  private focusLabel: THREE.Sprite | null = null; // CP-number label beside it

  // Persistent (always-on) labels.
  private labelGroup = new THREE.Group();

  // Always-on atom-number labels (overlaid on the molecule).
  private atomLabelGroup = new THREE.Group();
  private atomNumbersOn = false;

  // NCI iso-surface (from cube files).
  private nciGroup = new THREE.Group();
  private nciMesh: THREE.Mesh | null = null;

  // CPs that belong to a user group are rendered here, independent of the
  // per-kind layer groups: their appearance always follows the group style,
  // and they stay visible even when their CP kind's layer is toggled off.
  private groupedCPGroup = new THREE.Group();

  // Visual indicators of the NCI clip spheres.
  private clipSphereGroup = new THREE.Group();

  // Measurement mode (pick two points, show distance).
  private measureMode = false;
  private measureGroup = new THREE.Group();
  private measurePicks: THREE.Vector3[] = [];

  // Bond-add mode (pick two atoms to create a manual bond).
  private bondMode = false;
  private bondFirstAtom = -1; // atom index of the first pick

  // Generic pick mode: click an atom or CP and report it (used for NCI clip centres).
  private pickMode = false;

  // Picking helpers for atoms (molecule) in addition to CPs.
  private molAtomMeshes: THREE.Mesh[] = [];
  private molAtoms: PdbModel["atoms"] = [];

  private prefs: Preferences;
  private callbacks: ViewerCallbacks;

  constructor(canvas: HTMLCanvasElement, prefs: Preferences, callbacks: ViewerCallbacks) {
    this.canvas = canvas;
    this.prefs = prefs;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true, // allows transparent-background PNG export
      preserveDrawingBuffer: true, // needed for PNG screenshot capture
    });
    this.renderer.setPixelRatio(window.devicePixelRatio);

    this.perspCamera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
    this.orthoCamera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 5000);
    this.camera = this.perspCamera;

    this.scene.add(
      this.molGroup, this.pathGroup, this.labelGroup, this.atomLabelGroup,
      this.measureGroup, this.nciGroup, this.groupedCPGroup, this.clipSphereGroup,
    );
    for (const g of Object.values(this.cpGroups)) this.scene.add(g);

    // Lighting: ambient + hemisphere (angle-independent fill) + a key light
    // that can follow the camera (headlight) so the visible face is always lit.
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x404050, 0.5);
    this.keyLight = new THREE.DirectionalLight(0xffffff, 0.9);
    this.keyLight.position.set(5, 10, 7);
    this.scene.add(this.ambientLight, this.hemiLight, this.keyLight, this.keyLight.target);
    this.applyLighting(prefs.lighting);

    this.scene.background = new THREE.Color(prefs.backgroundColor);
    this.applyFog(prefs.fog, prefs.backgroundColor);

    this.setupControls();
    this.resize();
    window.addEventListener("resize", () => this.resize());
    this.animate();
  }

  // ---------------------------------------------------------------- rendering

  /** Resolve the effective material style for a target ("inherit" -> global). */
  private styleForTarget(target: "mol" | CPKind): "opaque" | "transparent" | "diffuse" {
    const ov = this.prefs.materialOverrides;
    let choice: "inherit" | "opaque" | "transparent" | "diffuse" = "inherit";
    if (target === "mol") choice = ov.mol;
    else if (target !== "UNKNOWN") choice = ov[target as "NCP" | "BCP" | "RCP" | "CCP"];
    return choice === "inherit" ? this.prefs.material : choice;
  }

  private material(color: THREE.ColorRepresentation, style?: "opaque" | "transparent" | "diffuse"): THREE.Material {
    const m = style ?? this.prefs.material;
    if (m === "diffuse") {
      return new THREE.MeshLambertMaterial({ color });
    }
    const mat = new THREE.MeshPhongMaterial({ color, shininess: 60 });
    if (m === "transparent") {
      mat.transparent = true;
      mat.opacity = 0.55;
    }
    return mat;
  }

  private currentMol?: PdbModel;

  /**
   * Optional per-atom colour override keyed by atom serial (hex string).
   * When set, these colours replace the element-based colours for both atom
   * spheres and bond half-cylinders. Used to colour atoms by their IGMH δg
   * contribution (from atmdg.pdb / atmdg.txt).
   */
  private atomColorBySerial: Map<number, string> | null = null;

  /** Colour for an atom: per-atom override if present, else element colour. */
  private atomColor(atom: PdbModel["atoms"][number]): string {
    const ov = this.atomColorBySerial?.get(atom.serial);
    return ov ?? this.prefs.atomColors[atom.element] ?? elementColor(atom.element);
  }

  /**
   * Set (or clear with null) a per-atom colour override and re-render the
   * molecule so the colours take effect.
   */
  setAtomColors(map: Map<number, string> | null): void {
    this.atomColorBySerial = map;
    if (this.currentMol) this.setMolecule(this.currentMol);
  }

  setMolecule(model: PdbModel): void {
    this.currentMol = model;
    this.clearGroup(this.molGroup);
    this.molAtomMeshes = [];
    this.molAtoms = model.atoms;
    const bySerial = new Map(model.atoms.map((a) => [a.serial, a]));

    const molStyle = this.styleForTarget("mol");
    const draw = this.prefs.drawStyle;
    const dp = this.prefs.drawParams;
    const visible = (el: string) => this.prefs.atomElementVisible[el] !== false;

    // Atom sphere radius factor per style (0 = no spheres):
    //  - vdw:        large spheres (vdwScale), no bonds
    //  - ball-stick: small spheres (ballAtomScale) + sticks
    //  - stick:      no spheres, thick tubes
    //  - wireframe:  no spheres, thin lines
    const atomRadiusFactor =
      draw === "vdw" ? dp.vdwScale : draw === "ball-stick" ? dp.ballAtomScale : 0.0;
    const bondRadius = draw === "stick" ? dp.stickRadius : dp.ballBondRadius;

    const sphereGeo = new THREE.SphereGeometry(1, 24, 18);
    if (atomRadiusFactor > 0) {
      model.atoms.forEach((atom, idx) => {
        if (!visible(atom.element)) return;
        const color = this.atomColor(atom);
        const mesh = new THREE.Mesh(sphereGeo, this.material(color, molStyle));
        const perElement = this.prefs.atomElementScale[atom.element] ?? 1;
        const r = elementRadius(atom.element) * this.prefs.atomScale * perElement * atomRadiusFactor;
        mesh.scale.setScalar(r);
        mesh.position.set(atom.x, atom.y, atom.z);
        mesh.userData.atomIndex = idx;
        this.molGroup.add(mesh);
        this.molAtomMeshes.push(mesh);
      });
    }

    // Bonds: skip any bond that touches a hidden element. In VDW mode bonds are
    // omitted entirely (spheres already fill the structure).
    if (draw !== "vdw") {
      const wireMat = new THREE.LineBasicMaterial({ color: 0xb0b0b0, linewidth: dp.wireWidth });
      // auto/CONECT bonds + user-added manual bonds
      const allBonds = [...model.bonds, ...this.manualBonds];
      for (const bond of allBonds) {
        const a = bySerial.get(bond.a);
        const b = bySerial.get(bond.b);
        if (!a || !b) continue;
        if (!visible(a.element) || !visible(b.element)) continue;
        const pa = new THREE.Vector3(a.x, a.y, a.z);
        const pb = new THREE.Vector3(b.x, b.y, b.z);
        if (draw === "wireframe") {
          const geo = new THREE.BufferGeometry().setFromPoints([pa, pb]);
          this.molGroup.add(new THREE.Line(geo, wireMat));
        } else {
          // Two half-cylinders, each coloured by its own atom (split-bond colouring).
          const colA = this.atomColor(a);
          const colB = this.atomColor(b);
          const mid = pa.clone().add(pb).multiplyScalar(0.5);
          this.molGroup.add(this.makeCylinder(pa, mid, bondRadius, new THREE.Color(colA).getHex(), molStyle));
          this.molGroup.add(this.makeCylinder(mid, pb, bondRadius, new THREE.Color(colB).getHex(), molStyle));
        }
      }
    }

    this.frameToContent(model.atoms.map((a) => new THREE.Vector3(a.x, a.y, a.z)));
    this.rebuildAtomNumbers();
  }

  /** User-added bonds (serial pairs), drawn in addition to auto/CONECT bonds. */
  private manualBonds: { a: number; b: number }[] = [];

  /** Latest group styling, keyed by CP number (set via setGroupStyles). */
  private groupStyleByNumber = new Map<number, { color: string; scale: number; shape: CPShape }>();

  setCPs(cps: PdbModel, props: CPProperties[]): void {
    for (const g of Object.values(this.cpGroups)) this.clearGroup(g);
    this.clearGroup(this.groupedCPGroup);
    this.cpObjects = [];
    this.clearFocus();
    this.cpCoords = cps.atoms.map((a) => new THREE.Vector3(a.x, a.y, a.z));
    this.cpPropsByNumber = new Map(props.map((p) => [p.number, p]));

    cps.atoms.forEach((atom, idx) => {
      const number = idx + 1; // CPs.pdb order == CP number order
      const p = this.cpPropsByNumber.get(number);
      const kind: CPKind = p ? p.type.kind : "UNKNOWN";

      // A group style, if present, overrides the per-kind appearance.
      const groupStyle = this.groupStyleByNumber.get(number);
      const base = this.styleFor(kind);
      const color = groupStyle?.color ?? base.color;
      const shape = groupStyle?.shape ?? base.shape;
      const kindScale = kind === "UNKNOWN" ? 1 : this.prefs.cpStyles[kind as CPStyleKind].scale;
      const scaleMul = groupStyle?.scale ?? kindScale;

      const baseColor = new THREE.Color(color);
      const geo = this.cpGeometry(shape);
      const mesh = new THREE.Mesh(geo, this.material(color, this.styleForTarget(kind)));
      mesh.scale.setScalar(this.prefs.cpScale * scaleMul);
      mesh.position.set(atom.x, atom.y, atom.z);
      mesh.userData.cpNumber = number;
      // Grouped CPs go to the dedicated group (always-on, group-styled);
      // ungrouped CPs go to their per-kind layer group.
      if (groupStyle) this.groupedCPGroup.add(mesh);
      else this.cpGroups[kind].add(mesh);
      this.cpObjects.push({ mesh, kind, props: p, number, baseColor, grouped: !!groupStyle });
    });
    this.rebuildPersistentLabels();
  }

  private cpCoords: THREE.Vector3[] = [];
  private cpPropsByNumber = new Map<number, CPProperties>();

  /**
   * Update group styling (color / size / shape per CP number) and rebuild the
   * CP meshes so the changes take effect. Call after any group edit.
   */
  setGroupStyles(map: Map<number, { color: string; scale: number; shape: CPShape }>): void {
    this.groupStyleByNumber = map;
    if (this.cpCoords.length > 0) {
      const atoms: PdbModel["atoms"] = this.cpCoords.map((v, i) => ({
        serial: i + 1,
        name: "CP",
        element: "He",
        x: v.x,
        y: v.y,
        z: v.z,
      }));
      const props = Array.from(this.cpPropsByNumber.values());
      this.setCPs({ atoms, bonds: [] }, props);
      this.setSelected(this.selectedNumbers);
    }
  }

  /** Resolve the appearance for a CP kind (UNKNOWN falls back to a grey sphere). */
  private styleFor(kind: CPKind): { color: string; scale: number; shape: CPShape } {
    if (kind === "UNKNOWN") return { color: "#aaaaaa", scale: 1, shape: "sphere" };
    return this.prefs.cpStyles[kind as CPStyleKind];
  }

  /** Final radius for a CP of this kind = global cpScale * per-kind scale. */
  private cpRadius(kind: CPKind): number {
    const s = kind === "UNKNOWN" ? 1 : this.prefs.cpStyles[kind as CPStyleKind].scale;
    return this.prefs.cpScale * s;
  }

  /** Actual rendered radius of a specific CP, accounting for group overrides. */
  private cpRadiusOf(number: number, kind: CPKind): number {
    const gs = this.groupStyleByNumber.get(number);
    if (gs) return this.prefs.cpScale * gs.scale;
    return this.cpRadius(kind);
  }

  private cpGeometry(shape: CPShape): THREE.BufferGeometry {
    switch (shape) {
      case "cube":
        return new THREE.BoxGeometry(1.4, 1.4, 1.4);
      case "octahedron":
        return new THREE.OctahedronGeometry(1.1, 0);
      case "diamond":
        return new THREE.OctahedronGeometry(1.1, 0); // alias: sharp diamond
      case "sphere":
      default:
        return new THREE.SphereGeometry(1, 20, 16);
    }
  }

  setPaths(paths: PdbModel): void {
    this.clearGroup(this.pathGroup);
    const atoms = paths.atoms;
    if (atoms.length === 0) return;

    // Build poly-lines. Prefer explicit polylines from the parser; otherwise
    // treat the whole atom list as one continuous path.
    const polylines: number[][] =
      paths.polylines && paths.polylines.length > 0
        ? paths.polylines
        : [atoms.map((_, i) => i)];

    // Flatten every poly-line into a single LineSegments vertex buffer:
    // each path of k points contributes (k-1) segments = 2*(k-1) vertices.
    let segCount = 0;
    for (const pl of polylines) segCount += Math.max(0, pl.length - 1);
    if (segCount === 0) return;

    const positions = new Float32Array(segCount * 2 * 3);
    let o = 0;
    for (const pl of polylines) {
      for (let i = 0; i + 1 < pl.length; i++) {
        const a = atoms[pl[i]];
        const b = atoms[pl[i + 1]];
        positions[o++] = a.x; positions[o++] = a.y; positions[o++] = a.z;
        positions[o++] = b.x; positions[o++] = b.y; positions[o++] = b.z;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const op = this.prefs.pathOpacity;
    const mat = new THREE.LineBasicMaterial({
      color: new THREE.Color(this.prefs.pathColor),
      transparent: op < 1,
      opacity: op,
    });
    const lines = new THREE.LineSegments(geo, mat);
    lines.frustumCulled = false;
    this.pathGroup.add(lines);
  }

  private makeCylinder(
    a: THREE.Vector3,
    b: THREE.Vector3,
    radius: number,
    color: number,
    style?: "opaque" | "transparent" | "diffuse",
  ): THREE.Mesh {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(radius, radius, len, 12);
    const mesh = new THREE.Mesh(geo, this.material(color, style));
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    return mesh;
  }

  // ---------------------------------------------------------------- toggles

  setLayerVisible(layer: "mol" | "paths", visible: boolean): void {
    if (layer === "mol") this.molGroup.visible = visible;
    else this.pathGroup.visible = visible;
  }

  setCPKindVisible(kind: CPKind, visible: boolean): void {
    this.cpGroups[kind].visible = visible;
    this.rebuildPersistentLabels();
  }

  /** Show or hide ALL grouped (user-group) CPs at once. */
  setGroupedCPVisible(visible: boolean): void {
    this.groupedCPGroup.visible = visible;
    this.rebuildPersistentLabels();
  }

  /** Whether a CP is currently visible (grouped CPs follow their own toggle). */
  private isCPVisible(o: CPObject): boolean {
    if (o.grouped) return this.groupedCPGroup.visible;
    return this.cpGroups[o.kind].visible;
  }

  // ------------------------------------------------- atom-number labels

  /**
   * Overlay the atom index (== PDB serial) on every atom of the current
   * molecule. Pass false to hide. Rebuilt automatically when the molecule
   * changes (see setMolecule).
   */
  setAtomNumbers(on: boolean): void {
    this.atomNumbersOn = on;
    this.rebuildAtomNumbers();
  }

  private rebuildAtomNumbers(): void {
    this.clearGroup(this.atomLabelGroup);
    if (!this.atomNumbersOn || this.molAtoms.length === 0) return;
    const dp = this.prefs.drawParams;
    const draw = this.prefs.drawStyle;
    const atomRadiusFactor =
      draw === "vdw" ? dp.vdwScale : draw === "ball-stick" ? dp.ballAtomScale : 0.0;
    for (const atom of this.molAtoms) {
      if (this.prefs.atomElementVisible[atom.element] === false) continue;
      const perElement = this.prefs.atomElementScale[atom.element] ?? 1;
      const r = Math.max(
        0.25,
        elementRadius(atom.element) * this.prefs.atomScale * perElement * Math.max(atomRadiusFactor, 0.3),
      );
      const label = this.makeLabelSprite(`${atom.serial}`, "#ffffff", Math.max(0.5, r * 1.6));
      label.position.set(atom.x, atom.y, atom.z).add(new THREE.Vector3(r * 1.2, r * 1.2, 0));
      this.atomLabelGroup.add(label);
    }
  }

  // ---------------------------------------------------------------- selection

  /**
   * Apply the double-click SELECTION look: a warm yellow emissive glow and an
   * enlarged mesh. Visually distinct from the single-click focus (cyan ring).
   */
  setSelected(numbers: Set<number>): void {
    this.selectedNumbers = numbers;
    const sel = this.prefs.selectStyle;
    for (const obj of this.cpObjects) {
      const mat = obj.mesh.material as THREE.MeshPhongMaterial | THREE.MeshLambertMaterial;
      const base = this.cpRadiusOf(obj.number, obj.kind);
      if (this.selectedNumbers.has(obj.number)) {
        if ("emissive" in mat) {
          (mat as THREE.MeshPhongMaterial).emissive = new THREE.Color(sel.color);
          (mat as THREE.MeshPhongMaterial).emissiveIntensity = sel.intensity;
        }
        obj.mesh.scale.setScalar(base * sel.scale);
      } else {
        if ("emissive" in mat) (mat as THREE.MeshPhongMaterial).emissive = new THREE.Color(0x000000);
        obj.mesh.scale.setScalar(base);
      }
    }
  }

  // ------------------------------------------------- single-click focus

  /**
   * Apply the single-click FOCUS look to one CP: a cyan ring outline around it
   * plus a floating CP-number label. Passing -1 clears the focus.
   */
  setFocused(number: number): void {
    this.clearFocus();
    this.focusedNumber = number;
    if (number < 0) return;
    const obj = this.cpObjects.find((o) => o.number === number);
    if (!obj) return;

    const r = this.cpRadiusOf(obj.number, obj.kind);
    const fs = this.prefs.focusStyle;
    const focusColor = new THREE.Color(fs.color);

    // Wireframe shell around the CP (single-click look).
    const ringGeo = new THREE.SphereGeometry(1, 20, 14);
    const ringMat = new THREE.MeshBasicMaterial({
      color: focusColor,
      wireframe: true,
      transparent: true,
      opacity: 0.9,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.scale.setScalar(r * fs.ringScale);
    ring.position.copy(obj.mesh.position);
    ring.renderOrder = 999;
    this.scene.add(ring);
    this.focusRing = ring;

    // CP-number label beside the CP (hidden when labelSize is 0).
    if (fs.labelSize > 0) {
      const label = this.makeLabelSprite(`CP #${number}`, fs.color, fs.labelSize);
      label.position.copy(obj.mesh.position).add(new THREE.Vector3(r * 2.2, r * 2.2, 0));
      this.scene.add(label);
      this.focusLabel = label;
    }
  }

  clearFocus(): void {
    if (this.focusRing) {
      this.scene.remove(this.focusRing);
      this.focusRing.geometry.dispose();
      (this.focusRing.material as THREE.Material).dispose();
      this.focusRing = null;
    }
    if (this.focusLabel) {
      this.scene.remove(this.focusLabel);
      (this.focusLabel.material as THREE.SpriteMaterial).map?.dispose();
      (this.focusLabel.material as THREE.Material).dispose();
      this.focusLabel = null;
    }
    this.focusedNumber = -1;
  }

  /** Build a camera-facing text sprite for the CP number label. */
  private makeLabelSprite(text: string, color: string, worldSize: number): THREE.Sprite {
    const pad = 8;
    const font = 48;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    ctx.font = `bold ${font}px sans-serif`;
    const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
    const h = font + pad * 2;
    canvas.width = w;
    canvas.height = h;
    // redraw after resize (resizing clears the canvas)
    ctx.font = `bold ${font}px sans-serif`;
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    roundRect(ctx, 0, 0, w, h, 10);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillText(text, pad, h / 2);

    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearFilter;
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
    const sprite = new THREE.Sprite(mat);
    // Scale the sprite in world units; keep aspect ratio of the canvas.
    sprite.scale.set((w / h) * worldSize, worldSize, 1);
    sprite.renderOrder = 1000;
    return sprite;
  }

  // ------------------------------------------------- persistent labels

  /** Per-kind toggles for always-on CP number labels. */
  private labelKinds: Record<CPStyleKind, boolean> = { NCP: false, BCP: false, RCP: false, CCP: false };

  /** Enable always-on CP-number labels per kind (e.g. only BCP). */
  setPersistentLabels(kinds: Record<CPStyleKind, boolean>): void {
    this.labelKinds = { ...kinds };
    this.rebuildPersistentLabels();
  }

  private rebuildPersistentLabels(): void {
    this.clearGroup(this.labelGroup);
    for (const obj of this.cpObjects) {
      if (obj.kind === "UNKNOWN") continue;
      if (!this.labelKinds[obj.kind as CPStyleKind]) continue;
      if (!this.isCPVisible(obj)) continue;
      const r = this.cpRadiusOf(obj.number, obj.kind);
      const label = this.makeLabelSprite(`#${obj.number}`, "#ffffff", Math.max(0.5, r * 2));
      label.position.copy(obj.mesh.position).add(new THREE.Vector3(r * 1.6, r * 1.6, 0));
      this.labelGroup.add(label);
    }
  }

  // ------------------------------------------------- NCI iso-surface

  /** Replace the NCI iso-surface with the given triangle vertices + colors. */
  setNCISurface(positions: Float32Array, colors: Float32Array, opacity: number): void {
    this.clearNCISurface();
    if (positions.length === 0) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshPhongMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      shininess: 20,
      transparent: opacity < 1,
      opacity,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    this.nciGroup.add(mesh);
    this.nciMesh = mesh;
  }

  setNCIOpacity(opacity: number): void {
    if (!this.nciMesh) return;
    const mat = this.nciMesh.material as THREE.MeshPhongMaterial;
    mat.opacity = opacity;
    mat.transparent = opacity < 1;
    mat.needsUpdate = true;
  }

  setNCIVisible(visible: boolean): void {
    this.nciGroup.visible = visible;
  }

  clearNCISurface(): void {
    this.clearGroup(this.nciGroup);
    this.nciMesh = null;
  }

  /**
   * Draw (or hide) translucent indicator spheres for the NCI clip region.
   * centres are in Angstrom; colour is hex; opacity 0..1; visible toggles all.
   */
  setClipSpheres(
    spheres: { x: number; y: number; z: number; r: number }[],
    color: string,
    opacity: number,
    visible: boolean,
  ): void {
    this.clearGroup(this.clipSphereGroup);
    this.clipSphereGroup.visible = visible;
    if (!visible) return;
    const geo = new THREE.SphereGeometry(1, 32, 24);
    for (const s of spheres) {
      const mat = new THREE.MeshPhongMaterial({
        color: new THREE.Color(color),
        transparent: true,
        opacity,
        depthWrite: false, // so the molecule shows through cleanly
        side: THREE.DoubleSide,
        shininess: 30,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.setScalar(s.r);
      mesh.position.set(s.x, s.y, s.z);
      this.clipSphereGroup.add(mesh);
    }
  }

  hasNCISurface(): boolean {
    return this.nciMesh !== null;
  }

  /** World position (Angstrom) of a CP by its number, or null if absent. */
  getCPPosition(number: number): [number, number, number] | null {
    const v = this.cpCoords[number - 1];
    return v ? [v.x, v.y, v.z] : null;
  }

  /** World position (Angstrom) of a molecule atom by serial, or null. */
  getAtomPosition(serial: number): [number, number, number] | null {
    const a = this.molAtoms.find((m) => m.serial === serial);
    return a ? [a.x, a.y, a.z] : null;
  }

  // ------------------------------------------------- camera presets

  /** Re-fit the camera to the current content (reset view). */
  resetView(): void {
    const pts: THREE.Vector3[] = [];
    for (const m of this.molAtomMeshes) pts.push(m.position.clone());
    for (const o of this.cpObjects) pts.push(o.mesh.position.clone());
    if (pts.length === 0) return;
    this.orientation.identity(); // front view, upright
    this.frameToContent(pts);
  }

  /** Move the camera target onto a specific CP and highlight it (list click). */
  focusCameraOnCP(number: number): void {
    const obj = this.cpObjects.find((o) => o.number === number);
    if (!obj) return;
    this.target.copy(obj.mesh.position);
    // zoom in a little if currently far
    this.distance = Math.min(this.distance, Math.max(6, this.distance * 0.6));
    this.updateCamera();
    this.setFocused(number);
  }

  /** Jump to a standard orientation while keeping the current distance/target. */
  setViewPreset(preset: "front" | "back" | "top" | "bottom" | "left" | "right"): void {
    // Euler angles (radians) that rotate the default front view to each face.
    const e: Record<string, [number, number, number]> = {
      front: [0, 0, 0],
      back: [0, Math.PI, 0],
      right: [0, Math.PI / 2, 0],
      left: [0, -Math.PI / 2, 0],
      top: [-Math.PI / 2, 0, 0],
      bottom: [Math.PI / 2, 0, 0],
    };
    const [x, y, z] = e[preset];
    this.orientation.setFromEuler(new THREE.Euler(x, y, z, "XYZ"));
    this.updateCamera();
  }

  // ------------------------------------------------- PNG capture

  /**
   * Render at an optional scale factor and return a PNG data URL.
   * scale > 1 produces a higher-resolution image for figures.
   * When transparent is true, the background (and fog) are removed so the
   * exported PNG has an alpha channel suitable for figures/overlays.
   */
  capturePNG(opts: { scale?: number; transparent?: boolean; fog?: boolean } = {}): string {
    const scale = opts.scale ?? 2;
    const transparent = opts.transparent ?? false;
    // When transparent, fog is always dropped (it blends toward the bg colour,
    // which would leave coloured halos on the transparent edges).
    const useFog = transparent ? false : opts.fog ?? true;

    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const dpr = this.renderer.getPixelRatio();

    // Save state we are about to change.
    const savedBg = this.scene.background;
    const savedFog = this.scene.fog;

    if (transparent) {
      this.scene.background = null;
      this.scene.fog = null;
      this.renderer.setClearColor(0x000000, 0);
    } else if (!useFog) {
      this.scene.fog = null;
    }

    this.renderer.setPixelRatio(dpr * scale);
    this.renderer.setSize(w, h, false);
    this.renderer.render(this.scene, this.camera);
    const url = this.renderer.domElement.toDataURL("image/png");

    // Restore everything.
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.scene.background = savedBg;
    this.scene.fog = savedFog;
    if (transparent) this.renderer.setClearColor(0x000000, 1);
    return url;
  }

  // ------------------------------------------------- measurement

  setMeasureMode(on: boolean): void {
    this.measureMode = on;
    this.measurePicks = [];
    this.clearGroup(this.measureGroup);
  }

  isMeasuring(): boolean {
    return this.measureMode;
  }

  // ------------------------------------------------- manual bonds

  setBondMode(on: boolean): void {
    this.bondMode = on;
    this.bondFirstAtom = -1;
  }

  isBonding(): boolean {
    return this.bondMode;
  }

  setPickMode(on: boolean): void {
    this.pickMode = on;
  }

  isPicking(): boolean {
    return this.pickMode;
  }

  /** In pick mode, report the clicked CP (priority) or atom via onPick. */
  private handlePickMode(e: MouseEvent): void {
    const cp = this.pickCP(e);
    if (cp) {
      this.callbacks.onPick?.({ kind: "cp", number: cp.number });
      return;
    }
    const ndc = this.toNDC(e);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.molAtomMeshes, false);
    if (hits.length > 0) {
      const idx = hits[0].object.userData.atomIndex as number;
      const serial = this.molAtoms[idx]?.serial;
      if (serial !== undefined) this.callbacks.onPick?.({ kind: "atom", serial });
    }
  }

  /** Replace the manual-bond list (serial pairs) and redraw the molecule. */
  setManualBonds(bonds: { a: number; b: number }[], model?: PdbModel): void {
    this.manualBonds = bonds.map((b) => ({ ...b }));
    if (model) this.setMolecule(model);
  }

  getManualBonds(): { a: number; b: number }[] {
    return this.manualBonds.map((b) => ({ ...b }));
  }

  /** In bond mode, pick an atom; after two picks add a bond and report it. */
  private handleBondClick(e: MouseEvent, model: PdbModel | undefined): void {
    const ndc = this.toNDC(e);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.molAtomMeshes, false);
    if (hits.length === 0) return;
    const idx = hits[0].object.userData.atomIndex as number;
    if (this.bondFirstAtom < 0) {
      this.bondFirstAtom = idx;
      this.callbacks.onBondPick?.(1, this.molAtoms[idx]?.serial ?? -1);
      return;
    }
    if (idx === this.bondFirstAtom) return; // same atom, ignore
    const sa = this.molAtoms[this.bondFirstAtom]?.serial;
    const sb = this.molAtoms[idx]?.serial;
    this.bondFirstAtom = -1;
    if (sa === undefined || sb === undefined) return;
    const a = Math.min(sa, sb);
    const b = Math.max(sa, sb);
    if (!this.manualBonds.some((x) => x.a === a && x.b === b)) {
      this.manualBonds.push({ a, b });
      if (model) this.setMolecule(model);
      this.callbacks.onBondPick?.(2, b);
      this.callbacks.onBondAdded?.(a, b);
    }
  }

  private addMeasurePick(point: THREE.Vector3, label: string): void {
    this.measurePicks.push(point.clone());
    // small marker
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xff3b6b }),
    );
    marker.position.copy(point);
    marker.renderOrder = 998;
    this.measureGroup.add(marker);

    if (this.measurePicks.length === 2) {
      const a = this.measurePicks[0];
      const b = this.measurePicks[1];
      const dist = a.distanceTo(b);
      // dashed line
      const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
      const mat = new THREE.LineDashedMaterial({ color: 0xff3b6b, dashSize: 0.3, gapSize: 0.15 });
      const line = new THREE.Line(geo, mat);
      line.computeLineDistances();
      this.measureGroup.add(line);
      // distance label at midpoint
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const lab = this.makeLabelSprite(`${dist.toFixed(3)} Å`, "#ff9bb5", 1.0);
      lab.position.copy(mid);
      this.measureGroup.add(lab);
      this.callbacks.onMeasure?.(dist, this.lastMeasureLabel, label);
      // reset picks so the next two clicks start a fresh measurement
      this.measurePicks = [];
    } else {
      this.lastMeasureLabel = label;
    }
  }

  private lastMeasureLabel = "";

  // ------------------------------------------------- lighting & fog

  applyLighting(l: Preferences["lighting"]): void {
    this.ambientLight.intensity = l.ambient;
    this.hemiLight.intensity = l.hemisphere;
    this.keyLight.intensity = l.key;
    this.headlight = l.headlight;
    if (!this.headlight) {
      // fixed key light position (upper-front-right)
      this.keyLight.position.set(5, 10, 7);
    }
  }

  applyFog(f: Preferences["fog"], backgroundColor: string): void {
    if (f.enabled) {
      this.scene.fog = new THREE.FogExp2(new THREE.Color(backgroundColor).getHex(), f.density);
    } else {
      this.scene.fog = null;
    }
  }

  // ---------------------------------------------------------------- prefs

  applyPreferences(prefs: Preferences, models: { mol?: PdbModel; cps?: PdbModel; cpProps?: CPProperties[]; paths?: PdbModel }): void {
    this.prefs = prefs;
    this.scene.background = new THREE.Color(prefs.backgroundColor);
    this.applyLighting(prefs.lighting);
    this.applyFog(prefs.fog, prefs.backgroundColor);
    // Rebuild geometry so material/scale/color changes take effect.
    const keepFocus = this.focusedNumber;
    if (models.mol) this.setMolecule(models.mol);
    if (models.cps) this.setCPs(models.cps, models.cpProps ?? []);
    if (models.paths) this.setPaths(models.paths);
    this.setSelected(this.selectedNumbers);
    if (keepFocus >= 0) this.setFocused(keepFocus);
  }

  // ---------------------------------------------------------------- camera

  private frameToContent(points: THREE.Vector3[]): void {
    if (points.length === 0) return;
    const box = new THREE.Box3().setFromPoints(points);
    box.getCenter(this.target);
    const size = box.getSize(new THREE.Vector3()).length();
    this.distance = Math.max(size * 1.2, 5);
    this.updateCamera();
  }

  /**
   * Position the camera from the current orientation + distance.
   * The camera sits at `target + R * (0,0,distance)` and its up vector is
   * `R * (0,1,0)`, where R is the orientation quaternion. Because R is a full
   * quaternion there is no pole/gimbal limit — rotation is unrestricted.
   */
  private updateCamera(): void {
    const offset = new THREE.Vector3(0, 0, this.distance).applyQuaternion(this.orientation);
    this.camera.position.copy(this.target).add(offset);
    this.camera.up.set(0, 1, 0).applyQuaternion(this.orientation);
    this.camera.lookAt(this.target);
    if (this.camera === this.orthoCamera) this.updateOrthoFrustum();
  }

  /** Fit the orthographic frustum so its on-screen scale matches `distance`. */
  private updateOrthoFrustum(): void {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    const aspect = w / h;
    // Match the perspective camera's apparent size at the target distance.
    const halfH = this.distance * Math.tan((this.perspCamera.fov * Math.PI) / 360);
    const halfW = halfH * aspect;
    this.orthoCamera.left = -halfW;
    this.orthoCamera.right = halfW;
    this.orthoCamera.top = halfH;
    this.orthoCamera.bottom = -halfH;
    this.orthoCamera.updateProjectionMatrix();
  }

  /** Switch between perspective (depth cues) and orthographic projection. */
  setProjection(mode: "perspective" | "orthographic"): void {
    this.projection = mode;
    this.camera = mode === "orthographic" ? this.orthoCamera : this.perspCamera;
    this.resize();
    this.updateCamera();
  }

  getProjection(): "perspective" | "orthographic" {
    return this.projection;
  }

  // ---------------------------------------------------------------- controls

  private setupControls(): void {
    let mode: "none" | "rotate" | "pan" = "none";
    let lastX = 0;
    let lastY = 0;
    let downX = 0;
    let downY = 0;
    let moved = false;

    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    this.canvas.addEventListener("pointerdown", (e) => {
      lastX = downX = e.clientX;
      lastY = downY = e.clientY;
      moved = false;
      // left = rotate, middle (wheel button) = pan
      if (e.button === 0) mode = "rotate";
      else if (e.button === 1) mode = "pan";
      else mode = "none";
      this.canvas.setPointerCapture(e.pointerId);
    });

    this.canvas.addEventListener("pointermove", (e) => {
      if (mode === "none") return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      if (Math.abs(e.clientX - downX) > 3 || Math.abs(e.clientY - downY) > 3) moved = true;

      if (mode === "rotate") {
        this.rotateBy(dx, dy);
      } else if (mode === "pan") {
        this.pan(dx, dy);
      }
      this.updateCamera();
    });

    this.canvas.addEventListener("pointerup", (e) => {
      const wasRotate = mode === "rotate";
      mode = "none";
      this.canvas.releasePointerCapture(e.pointerId);
      if (wasRotate && !moved && e.button === 0) {
        this.handleClick(e);
      }
    });

    this.canvas.addEventListener("dblclick", (e) => {
      this.handleDoubleClick(e);
    });

    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = Math.exp(e.deltaY * 0.001);
        this.distance = Math.max(1, Math.min(2000, this.distance * factor));
        this.updateCamera();
      },
      { passive: false },
    );
  }

  /**
   * Trackball rotation: horizontal drag spins about the camera's local up
   * axis, vertical drag about its local right axis. Both are applied to the
   * orientation quaternion, so there is no vertical limit and the model turns
   * continuously through the poles.
   */
  private rotateBy(dx: number, dy: number): void {
    const speed = 0.005;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.orientation);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.orientation);
    const qYaw = new THREE.Quaternion().setFromAxisAngle(up, -dx * speed);
    const qPitch = new THREE.Quaternion().setFromAxisAngle(right, -dy * speed);
    // Pre-multiply so rotations happen about the current (camera) axes.
    this.orientation.premultiply(qYaw).premultiply(qPitch).normalize();
  }

  private pan(dx: number, dy: number): void {
    const panSpeed = this.distance * 0.0015;
    const right = new THREE.Vector3();
    const up = new THREE.Vector3();
    this.camera.matrixWorld.extractBasis(right, up, new THREE.Vector3());
    this.target.addScaledVector(right, -dx * panSpeed);
    this.target.addScaledVector(up, dy * panSpeed);
  }

  private pickCP(e: MouseEvent): CPObject | null {
    const ndc = this.toNDC(e);
    this.raycaster.setFromCamera(ndc, this.camera);
    const meshes = this.cpObjects
      .filter((o) => this.isCPVisible(o))
      .map((o) => o.mesh);
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    const num = hits[0].object.userData.cpNumber as number;
    return this.cpObjects.find((o) => o.number === num) ?? null;
  }

  private handleClick(e: MouseEvent): void {
    if (this.pickMode) {
      this.handlePickMode(e);
      return;
    }
    if (this.bondMode) {
      this.handleBondClick(e, this.currentMol);
      return;
    }
    if (this.measureMode) {
      this.handleMeasureClick(e);
      return;
    }
    const obj = this.pickCP(e);
    if (obj) {
      this.setFocused(obj.number);
      this.callbacks.onCPClick(obj.props ?? null, obj.number, obj.kind);
    } else {
      this.clearFocus();
      this.callbacks.onCPClick(null, -1, "UNKNOWN");
    }
  }

  /** In measure mode, pick the nearest atom or CP under the cursor. */
  private handleMeasureClick(e: MouseEvent): void {
    const ndc = this.toNDC(e);
    this.raycaster.setFromCamera(ndc, this.camera);

    const cpMeshes = this.cpObjects
      .filter((o) => this.isCPVisible(o))
      .map((o) => o.mesh);
    const targets = this.molGroup.visible
      ? [...this.molAtomMeshes, ...cpMeshes]
      : cpMeshes;
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return;
    const hit = hits[0].object as THREE.Mesh;
    let label: string;
    if (hit.userData.atomIndex !== undefined) {
      const a = this.molAtoms[hit.userData.atomIndex as number];
      label = `${a.element}${a.serial}`;
    } else {
      label = `CP#${hit.userData.cpNumber}`;
    }
    this.addMeasurePick(hit.position, label);
  }

  private toNDC(e: MouseEvent): THREE.Vector2 {
    const rect = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
  }

  private handleDoubleClick(e: MouseEvent): void {
    const obj = this.pickCP(e);
    if (obj) {
      // On double-click, drop the single-click focus so only the
      // selection highlight remains visible.
      this.clearFocus();
      this.callbacks.onCPDoubleClick(obj.props ?? null, obj.number, obj.kind);
    }
  }

  // ---------------------------------------------------------------- loop

  private clearGroup(g: THREE.Group): void {
    while (g.children.length) {
      const c = g.children.pop()!;
      if (c instanceof THREE.Mesh || c instanceof THREE.Line || c instanceof THREE.Points) {
        (c.geometry as THREE.BufferGeometry)?.dispose?.();
      }
      if (c instanceof THREE.Sprite) {
        (c.material as THREE.SpriteMaterial).map?.dispose();
        (c.material as THREE.Material).dispose();
      }
    }
  }

  private resize(): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h, false);
    this.perspCamera.aspect = w / h;
    this.perspCamera.updateProjectionMatrix();
    if (this.camera === this.orthoCamera) this.updateOrthoFrustum();
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    if (this.headlight) {
      // Keep the key light at the camera so the visible side is always lit.
      this.keyLight.position.copy(this.camera.position);
      this.keyLight.target.position.copy(this.target);
      this.keyLight.target.updateMatrixWorld();
    }
    this.renderer.render(this.scene, this.camera);
  };
}

/** Draw a rounded-rectangle path on a 2D canvas context (for label chips). */
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
