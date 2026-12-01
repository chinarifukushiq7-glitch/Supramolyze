import type { CPProperties } from "./types";
import { CP_COLORS } from "./cpTypes";

/** Energy-density display unit for G/K/V/H. */
export type UnitMode = "au" | "kcal";

/** 1 Hartree (a.u.) = 627.509 kcal/mol. */
const HARTREE_TO_KCAL = 627.5094740631;

let currentUnit: UnitMode = "au";
export function setUnitMode(u: UnitMode): void {
  currentUnit = u;
}
export function getUnitMode(): UnitMode {
  return currentUnit;
}

/** Convert an energy-density value (a.u.) to the current display unit. */
function conv(n: number | undefined): number | undefined {
  if (n === undefined || Number.isNaN(n)) return n;
  return currentUnit === "kcal" ? n * HARTREE_TO_KCAL : n;
}

const unitLabel = () => (currentUnit === "kcal" ? "kcal/mol" : "a.u.");

function fmt(n: number | undefined, digits = 6): string {
  if (n === undefined || Number.isNaN(n)) return "—";
  if (Math.abs(n) !== 0 && (Math.abs(n) >= 1e5 || Math.abs(n) < 1e-4)) {
    return n.toExponential(5);
  }
  return n.toFixed(digits);
}

function hex(n: number): string {
  return "#" + n.toString(16).padStart(6, "0");
}

/** Render the detail table for one CP into the #cp-info container. */
export function renderCPInfo(cp: CPProperties | null, number: number): void {
  const el = document.getElementById("cp-info")!;
  if (!cp) {
    el.innerHTML = `<p class="placeholder">CP #${number > 0 ? number : "?"} のプロパティが CPprop.txt に見つかりません。</p>`;
    return;
  }
  const color = hex(CP_COLORS[cp.type.kind]);
  const ratioClass = ratioColorClass(cp.vgRatio);

  const rows: Array<[string, string]> = [
    ["Type", `${cp.type.labelJa} / ${cp.type.labelEn}`],
  ];
  if (cp.connection) rows.push(["Connection", cp.connection]);
  if (cp.positionAngstrom) {
    rows.push(["Position (Å)", cp.positionAngstrom.map((v) => v.toFixed(4)).join(", ")]);
  }
  const u = unitLabel();
  rows.push(
    ["Density ρ(r) [a.u.]", fmt(cp.density)],
    [`Lagrangian G(r) [${u}]`, fmt(conv(cp.lagrangianG))],
    [`Hamiltonian K(r) [${u}]`, fmt(conv(cp.hamiltonianK))],
    [`Potential V(r) [${u}]`, fmt(conv(cp.potentialV))],
    [`Energy density H(r) [${u}]`, fmt(conv(cp.energyH))],
    ["Laplacian ∇²ρ(r) [a.u.]", fmt(cp.laplacian)],
  );

  el.innerHTML = `
    <div class="cp-title" style="background:${color}">CP #${cp.number}</div>
    <table class="cp-table">
      ${rows.map(([k, v]) => `<tr><td class="key">${k}</td><td class="val">${v}</td></tr>`).join("")}
      <tr>
        <td class="key">|V(r)|/G(r)</td>
        <td class="val ratio-highlight" style="color:${ratioClass}">${fmt(cp.vgRatio, 4)}</td>
      </tr>
    </table>
    <p class="hint" style="margin-top:8px">${ratioHint(cp.vgRatio)}</p>
  `;
}

function ratioColorClass(r: number | undefined): string {
  if (r === undefined) return "inherit";
  if (r > 2) return "#4caf50"; // covalent
  if (r < 1) return "#ff6b6b"; // noncovalent
  return "#f1c40f"; // intermediate
}

function ratioHint(r: number | undefined): string {
  if (r === undefined) return "";
  if (r > 2) return "|V|/G > 2 : 共有結合性 (covalent)";
  if (r < 1) return "|V|/G < 1 : 非共有結合性 (noncovalent)";
  return "1 ≤ |V|/G ≤ 2 : 中間領域 (intermediate)";
}

// ------------------------------------------------------------- export helpers

/** Resolves the group name(s) a CP belongs to; "" if none. */
export type GroupResolver = (cpNumber: number) => string;

type Column = [string, (c: CPProperties) => string];

function baseColumns(): Column[] {
  const u = unitLabel();
  return [
    ["CP", (c) => String(c.number)],
    ["Type", (c) => c.type.signature],
    ["TypeName", (c) => c.type.labelEn],
    ["Connection", (c) => c.connection ?? ""],
    ["Density[a.u.]", (c) => numStr(c.density)],
    [`G(r)[${u}]`, (c) => numStr(conv(c.lagrangianG))],
    [`K(r)[${u}]`, (c) => numStr(conv(c.hamiltonianK))],
    [`V(r)[${u}]`, (c) => numStr(conv(c.potentialV))],
    [`H(r)[${u}]`, (c) => numStr(conv(c.energyH))],
    ["Laplacian[a.u.]", (c) => numStr(c.laplacian)],
    ["|V|/G", (c) => numStr(c.vgRatio)],
  ];
}

/** Build the column set, optionally prepending a Group column. */
function columns(groupOf?: GroupResolver): Column[] {
  const base = baseColumns();
  if (!groupOf) return base;
  return [["Group", (c) => groupOf(c.number)], ...base];
}

function numStr(n: number | undefined): string {
  return n === undefined || Number.isNaN(n) ? "" : String(n);
}

export function buildSelectionTable(cps: CPProperties[], groupOf?: GroupResolver): string {
  if (cps.length === 0) return `<p class="placeholder">選択された CP はありません。</p>`;
  const cols = columns(groupOf);
  const head = cols.map(([h]) => `<th>${h}</th>`).join("");
  const body = cps
    .map((c) => `<tr>${cols.map(([, f]) => `<td>${escapeHtml(f(c))}</td>`).join("")}</tr>`)
    .join("");
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

export function buildCSV(cps: CPProperties[], groupOf?: GroupResolver): string {
  const cols = columns(groupOf);
  const header = cols.map(([h]) => h).join(",");
  const rows = cps.map((c) => cols.map(([, f]) => csvCell(f(c))).join(","));
  return [header, ...rows].join("\r\n");
}

function csvCell(s: string): string {
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildExportHTML(cps: CPProperties[], groupOf?: GroupResolver): string {
  return `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8">
<title>Selected CPs</title>
<style>
body{font-family:system-ui,sans-serif;margin:24px;}
table{border-collapse:collapse;}
th,td{border:1px solid #999;padding:4px 8px;font-size:13px;}
th{background:#eee;}
</style></head><body>
<h1>Selected Critical Points (${cps.length})</h1>
${buildSelectionTable(cps, groupOf)}
</body></html>`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
