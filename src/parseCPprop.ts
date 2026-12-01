import type { CPProperties } from "./types";
import { classifyCP } from "./cpTypes";

/**
 * Parse a Multiwfn CPprop.txt file into an array of CPProperties,
 * one per critical point, indexed by CP number.
 *
 * Format of each block:
 *   ----------------   CP   1,     Type (3,-3)   ----------------
 *   Corresponding nucleus:   194(H )              (NCP)
 *   Connected atoms:   194(H )   --     5(Li)     (BCP)
 *   Position (Bohr):   ...
 *   Position (Angstrom): ...
 *   Density of all electrons:  0.42E+00
 *   ...
 */
export function parseCPprop(text: string): CPProperties[] {
  const lines = text.split(/\r?\n/);
  const results: CPProperties[] = [];
  let current: CPProperties | null = null;

  const headerRe = /CP\s+(\d+),\s*Type\s*(\([^)]*\))/i;
  const flush = () => {
    if (current) {
      if (current.potentialV !== undefined && current.lagrangianG && current.lagrangianG !== 0) {
        current.vgRatio = Math.abs(current.potentialV) / current.lagrangianG;
      }
      results.push(current);
      current = null;
    }
  };

  for (const raw of lines) {
    const line = raw.trim();
    const header = line.match(headerRe);
    if (header) {
      flush();
      current = {
        number: parseInt(header[1], 10),
        type: classifyCP(header[2]),
        extra: {},
      };
      continue;
    }
    if (!current) continue;

    if (line.startsWith("Corresponding nucleus:")) {
      current.connection = line.replace("Corresponding nucleus:", "").trim();
      continue;
    }
    if (line.startsWith("Connected atoms:")) {
      current.connection = line.replace("Connected atoms:", "").trim();
      continue;
    }
    const posBohr = line.match(/^Position \(Bohr\):\s*(.+)$/);
    if (posBohr) {
      current.positionBohr = parseTriple(posBohr[1]);
      continue;
    }
    const posAng = line.match(/^Position \(Angstrom\):\s*(.+)$/);
    if (posAng) {
      current.positionAngstrom = parseTriple(posAng[1]);
      continue;
    }

    // Scalar property lines: "<label>:  <value>"
    const kv = line.match(/^(.+?):\s*(-?\d[\d.]*E[+-]?\d+|-?\d+\.?\d*)\s*$/i);
    if (kv) {
      const label = kv[1].trim();
      const value = parseFloat(kv[2]);
      if (Number.isNaN(value)) continue;
      assignScalar(current, label, value);
    }
  }
  flush();
  return results;
}

function parseTriple(s: string): [number, number, number] | undefined {
  const nums = s.trim().split(/\s+/).map(Number).filter((n) => !Number.isNaN(n));
  if (nums.length >= 3) return [nums[0], nums[1], nums[2]];
  return undefined;
}

function assignScalar(cp: CPProperties, label: string, value: number): void {
  const L = label.toLowerCase();
  if (L.startsWith("density of all electrons")) cp.density = value;
  else if (L.startsWith("lagrangian kinetic energy")) cp.lagrangianG = value;
  else if (L.startsWith("hamiltonian kinetic energy")) cp.hamiltonianK = value;
  else if (L.startsWith("potential energy density")) cp.potentialV = value;
  else if (L.startsWith("energy density e(r)")) cp.energyH = value;
  else if (L.startsWith("laplacian of electron density")) cp.laplacian = value;
  else cp.extra[label] = value;
}
