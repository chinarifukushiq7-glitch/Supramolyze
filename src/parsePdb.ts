import type { PdbAtom, PdbBond, PdbModel } from "./types";

export interface ParsePdbOptions {
  /**
   * Parse as a set of poly-lines (for paths.pdb). When true, the parser
   * never does O(N^2) distance-based bond inference. Instead it groups
   * consecutive atoms into paths, breaking a path at TER records and at
   * any change of chain id or residue sequence number.
   */
  asPaths?: boolean;
}

/**
 * Parse a PDB file (ATOM/HETATM + optional CONECT records).
 * Uses column-based parsing per the PDB spec, with a whitespace
 * fallback for loosely-formatted files produced by tools like VMD/Multiwfn.
 */
export function parsePdb(text: string, options: ParsePdbOptions = {}): PdbModel {
  const lines = text.split(/\r?\n/);
  const atoms: PdbAtom[] = [];
  const bonds: PdbBond[] = [];
  const bySerial = new Map<number, PdbAtom>();

  // Path segmentation state.
  const polylines: number[][] = [];
  let current: number[] = [];
  let prevChain: string | undefined;
  let prevRes: number | undefined;
  const breakPath = () => {
    if (current.length >= 2) polylines.push(current);
    current = [];
    prevChain = undefined;
    prevRes = undefined;
  };

  for (const line of lines) {
    const rec = line.slice(0, 6).trim();
    if (rec === "ATOM" || rec === "HETATM") {
      const atom = parseAtomLine(line);
      if (!atom) continue;
      const index = atoms.length;
      atoms.push(atom);
      bySerial.set(atom.serial, atom);

      if (options.asPaths) {
        // Break the path when chain or residue number changes.
        if (
          current.length > 0 &&
          (atom.chain !== prevChain || atom.resSeq !== prevRes)
        ) {
          breakPath();
        }
        current.push(index);
        prevChain = atom.chain;
        prevRes = atom.resSeq;
      }
    } else if (rec === "CONECT") {
      parseConect(line, bonds);
    } else if (rec === "TER" || rec === "END" || rec === "ENDMDL") {
      if (options.asPaths) breakPath();
    }
  }
  if (options.asPaths) breakPath();

  if (options.asPaths) {
    // If every atom ended up in a single giant path (no segmentation info),
    // and CONECT bonds exist, prefer the explicit bonds instead.
    if (bonds.length > 0) {
      return { atoms, bonds, polylines: bondsToPolylines(atoms, bonds, bySerial) };
    }
    return { atoms, bonds: [], polylines };
  }

  // Molecule mode: if no CONECT records, infer bonds by distance,
  // but only for reasonably small atom counts to avoid O(N^2) blowups.
  if (bonds.length === 0 && atoms.length > 1 && atoms.length <= 2000) {
    inferBonds(atoms, bonds);
  }

  return { atoms, bonds };
}

function parseAtomLine(line: string): PdbAtom | null {
  // Try strict column parsing first.
  const serial = parseInt(line.slice(6, 11).trim(), 10);
  const name = line.slice(12, 16).trim();
  const chain = line.slice(21, 22).trim() || undefined;
  const resSeqNum = parseInt(line.slice(22, 26).trim(), 10);
  const xStr = line.slice(30, 38).trim();
  const yStr = line.slice(38, 46).trim();
  const zStr = line.slice(46, 54).trim();
  let x = parseFloat(xStr);
  let y = parseFloat(yStr);
  let z = parseFloat(zStr);
  // Occupancy (55-60) / tempFactor (61-66). In atmdg.pdb these carry the
  // atomic δg percentage and δg index ×10 respectively.
  const occ = parseFloat(line.slice(54, 60).trim());
  const beta = parseFloat(line.slice(60, 66).trim());
  let element = line.slice(76, 78).trim();

  if (Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(z)) {
    // Fallback: whitespace split.
    const t = line.trim().split(/\s+/);
    const nums = t.map(Number);
    const coordStart = nums.findIndex(
      (n, i) =>
        i >= 3 &&
        !Number.isNaN(n) &&
        !Number.isNaN(nums[i + 1]) &&
        !Number.isNaN(nums[i + 2]),
    );
    if (coordStart < 0) return null;
    x = nums[coordStart];
    y = nums[coordStart + 1];
    z = nums[coordStart + 2];
  }

  if (!element) element = elementFromName(name);

  return {
    serial: Number.isNaN(serial) ? atomsFallbackSerial() : serial,
    name,
    element: normalizeElement(element),
    x,
    y,
    z,
    chain,
    resSeq: Number.isNaN(resSeqNum) ? undefined : resSeqNum,
    occupancy: Number.isNaN(occ) ? undefined : occ,
    beta: Number.isNaN(beta) ? undefined : beta,
  };
}

let _fallbackSerial = 0;
function atomsFallbackSerial(): number {
  return ++_fallbackSerial;
}

function parseConect(line: string, bonds: PdbBond[]): void {
  const parts = line.trim().split(/\s+/).slice(1).map((n) => parseInt(n, 10));
  if (parts.length < 2 || Number.isNaN(parts[0])) return;
  const a = parts[0];
  for (let i = 1; i < parts.length; i++) {
    const b = parts[i];
    if (!Number.isNaN(b) && a < b) bonds.push({ a, b });
    else if (!Number.isNaN(b) && b < a) bonds.push({ a: b, b: a });
  }
}

/** Convert CONECT bonds into index poly-lines (pairs) for rendering. */
function bondsToPolylines(
  atoms: PdbAtom[],
  bonds: PdbBond[],
  bySerial: Map<number, PdbAtom>,
): number[][] {
  const indexOf = new Map<number, number>();
  atoms.forEach((a, i) => indexOf.set(a.serial, i));
  const out: number[][] = [];
  for (const b of bonds) {
    const ai = indexOf.get(b.a);
    const bi = indexOf.get(b.b);
    if (ai !== undefined && bi !== undefined && bySerial.has(b.a) && bySerial.has(b.b)) {
      out.push([ai, bi]);
    }
  }
  return out;
}

/** Derive element symbol from atom name, e.g. "CA" -> "C", "Br" -> "Br". */
function elementFromName(name: string): string {
  const letters = name.replace(/[^A-Za-z]/g, "");
  if (letters.length >= 2) {
    const two = letters[0].toUpperCase() + letters[1].toLowerCase();
    if (TWO_LETTER.has(two)) return two;
  }
  return letters[0] ? letters[0].toUpperCase() : "X";
}

const TWO_LETTER = new Set([
  "He", "Li", "Be", "Ne", "Na", "Mg", "Al", "Si", "Cl", "Ar", "Ca", "Sc", "Ti",
  "Cr", "Mn", "Fe", "Co", "Ni", "Cu", "Zn", "Ga", "Ge", "As", "Se", "Br", "Kr",
  "Rb", "Sr", "Zr", "Nb", "Mo", "Tc", "Ru", "Rh", "Pd", "Ag", "Cd", "In", "Sn",
  "Sb", "Te", "Xe", "Cs", "Ba", "La", "Ce", "Ir", "Pt", "Au", "Hg", "Tl", "Pb", "Bi",
]);

function normalizeElement(e: string): string {
  if (!e) return "X";
  const two = e[0].toUpperCase() + (e[1] ? e[1].toLowerCase() : "");
  if (e.length >= 2 && TWO_LETTER.has(two)) return two;
  return e[0].toUpperCase();
}

/** Covalent radii (Angstrom) for simple distance-based bond inference. */
const COVALENT_RADII: Record<string, number> = {
  H: 0.31, Li: 1.28, Be: 0.96, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57,
  Na: 1.66, Mg: 1.41, Al: 1.21, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02,
  Br: 1.20, I: 1.39, Ir: 1.41, Pt: 1.36,
};

function inferBonds(atoms: PdbAtom[], bonds: PdbBond[]): void {
  const tol = 0.45;
  for (let i = 0; i < atoms.length; i++) {
    for (let j = i + 1; j < atoms.length; j++) {
      const a = atoms[i];
      const b = atoms[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dz = a.z - b.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const ra = COVALENT_RADII[a.element] ?? 0.8;
      const rb = COVALENT_RADII[b.element] ?? 0.8;
      if (d > 0.4 && d < ra + rb + tol) {
        bonds.push({ a: a.serial, b: b.serial });
      }
    }
  }
}
