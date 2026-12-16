// Parsers for the IGMH contribution-analysis outputs produced by Multiwfn's
// IGMH post-processing option 6 (Evaluate contribution of atomic pairs/atoms):
//   - atmdg.txt : per-atom δg indices (per fragment) + atomic-pair δg indices.
//   - IBSIW.txt : per-atom summed IBSIW (per fragment) + per-pair IBSIW index.
//
// Both files share the same compact line formats:
//   " Atom   58 :    0.291936  (   3.24 % )"   (per-atom, with a percentage)
//   " Atom  159 :    2.904475"                 (per-atom, value only)
//   "   53  112 :    0.042923  (   0.48 % )"    (atomic pair, with a percentage)
//   "  159  173 :    0.791899"                  (atomic pair, value only)
//
// The parsers are tolerant: they key off section-heading keywords and the row
// shape, so minor spacing/wording changes do not break them.

/** One per-atom contribution row. */
export interface AtomContribution {
  atom: number;
  value: number;
  /** Percentage, when the file provides one (atmdg.txt only). */
  percent?: number;
}

/** One atomic-pair contribution row. */
export interface PairContribution {
  a: number;
  b: number;
  value: number;
  percent?: number;
}

/** Parsed contents of atmdg.txt. */
export interface AtmdgData {
  fragment1: AtomContribution[];
  fragment2: AtomContribution[];
  pairs: PairContribution[];
  /** "Sum of all atomic pair delta-g indices", if present. */
  pairSum?: number;
}

/** Parsed contents of IBSIW.txt. */
export interface IbsiwData {
  fragment1: AtomContribution[];
  fragment2: AtomContribution[];
  pairs: PairContribution[];
}

const ATOM_RE = /^\s*Atom\s+(\d+)\s*:\s*([-\d.Ee+]+)(?:\s*\(\s*([-\d.]+)\s*%\s*\))?/;
const PAIR_RE = /^\s*(\d+)\s+(\d+)\s*:\s*([-\d.Ee+]+)(?:\s*\(\s*([-\d.]+)\s*%\s*\))?/;

/** Which accumulator a section heading routes subsequent rows into. */
type Target = "frag1" | "frag2" | "pairs" | null;

function headingTarget(line: string): Target | undefined {
  const l = line.toLowerCase();
  // Pair sections first (they also contain the word "indices").
  if (l.includes("pair") || l.includes("ibsiw index")) return "pairs";
  if (l.includes("fragment") && l.includes("1")) return "frag1";
  if (l.includes("fragment") && l.includes("2")) return "frag2";
  return undefined; // not a heading we recognise
}

/** Shared line walker for both files. */
function parse(text: string): {
  frag1: AtomContribution[];
  frag2: AtomContribution[];
  pairs: PairContribution[];
  pairSum?: number;
} {
  const frag1: AtomContribution[] = [];
  const frag2: AtomContribution[] = [];
  const pairs: PairContribution[] = [];
  let pairSum: number | undefined;
  let target: Target = null;

  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;

    // "Sum of all atomic pair delta-g indices:   9.016439"
    const sum = raw.match(/sum of all atomic pair[^:]*:\s*([-\d.Ee+]+)/i);
    if (sum) {
      pairSum = parseFloat(sum[1]);
      continue;
    }

    const h = headingTarget(raw);
    // Only switch target on a heading line (one that is NOT itself a data row).
    if (h !== undefined && !ATOM_RE.test(raw) && !PAIR_RE.test(raw)) {
      target = h;
      continue;
    }

    const atom = raw.match(ATOM_RE);
    if (atom && (target === "frag1" || target === "frag2")) {
      const rec: AtomContribution = { atom: parseInt(atom[1], 10), value: parseFloat(atom[2]) };
      if (atom[3] !== undefined) rec.percent = parseFloat(atom[3]);
      (target === "frag1" ? frag1 : frag2).push(rec);
      continue;
    }

    const pair = raw.match(PAIR_RE);
    if (pair && target === "pairs") {
      const rec: PairContribution = {
        a: parseInt(pair[1], 10),
        b: parseInt(pair[2], 10),
        value: parseFloat(pair[3]),
      };
      if (pair[4] !== undefined) rec.percent = parseFloat(pair[4]);
      pairs.push(rec);
    }
  }
  return { frag1, frag2, pairs, pairSum };
}

export function parseAtmdg(text: string): AtmdgData {
  const { frag1, frag2, pairs, pairSum } = parse(text);
  return { fragment1: frag1, fragment2: frag2, pairs, pairSum };
}

export function parseIbsiw(text: string): IbsiwData {
  const { frag1, frag2, pairs } = parse(text);
  return { fragment1: frag1, fragment2: frag2, pairs };
}
