// Atom "sites" and interaction "types" for IGMH contribution breakdown.
//
// A *site* is a named set of atom indices (1-based Multiwfn indices, same as
// the atom serials in mol.pdb / atmdg.pdb and the "Atom N" rows in atmdg.txt).
// An interaction *type* (e.g. "π–π", "CH–π") is an unordered pair of sites
// (A, B). Its contribution is the sum of the IGMH atomic-pair δg values whose
// two atoms fall one in A and one in B. Because the pair δg values already sum
// to the total inter-fragment interaction, summing a subset and dividing by the
// grand total gives that interaction type's share with no extra approximation.

import type { PairContribution } from "./parseIgmhContrib";

export interface AtomSite {
  id: string;
  name: string;
  /** 1-based atom indices. */
  atoms: number[];
}

export interface InteractionType {
  id: string;
  name: string;
  siteA: string; // site id
  siteB: string; // site id
}

export interface TypeResult {
  id: string;
  name: string;
  siteAName: string;
  siteBName: string;
  /** Summed δg over qualifying pairs. */
  value: number;
  /** Number of atomic pairs that contributed. */
  count: number;
  /** Percentage of the grand total of all pair δg values. */
  percent: number;
}

/**
 * Parse an atom-index spec like "42-60,70,72" into a sorted unique list of
 * 1-based indices. Tolerant of spaces and stray separators.
 */
export function parseAtomSpec(spec: string): number[] {
  const out = new Set<number>();
  for (const tokRaw of spec.split(/[,\s]+/)) {
    const tok = tokRaw.trim();
    if (!tok) continue;
    const range = tok.match(/^(\d+)-(\d+)$/);
    if (range) {
      let lo = parseInt(range[1], 10);
      let hi = parseInt(range[2], 10);
      if (lo > hi) [lo, hi] = [hi, lo];
      for (let i = lo; i <= hi; i++) out.add(i);
    } else if (/^\d+$/.test(tok)) {
      out.add(parseInt(tok, 10));
    }
  }
  return [...out].sort((a, b) => a - b);
}

/** Render an atom list back to a compact spec string ("42-60,70,72"). */
export function formatAtomSpec(atoms: number[]): string {
  const s = [...atoms].sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < s.length) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    parts.push(j > i ? `${s[i]}-${s[j]}` : `${s[i]}`);
    i = j + 1;
  }
  return parts.join(",");
}

/**
 * Compute each interaction type's summed δg contribution and percentage.
 *
 * @param pairs    atomic-pair δg values from atmdg.txt / IBSIW.txt.
 * @param grandTotal  denominator for the percentage. Pass the file's reported
 *   "Sum of all atomic pair δg" when available; otherwise the sum of `pairs`.
 */
export function computeTypeContributions(
  sites: AtomSite[],
  types: InteractionType[],
  pairs: PairContribution[],
  grandTotal: number,
): TypeResult[] {
  const siteSets = new Map<string, Set<number>>();
  const siteName = new Map<string, string>();
  for (const s of sites) {
    siteSets.set(s.id, new Set(s.atoms));
    siteName.set(s.id, s.name);
  }
  const denom = grandTotal > 0 ? grandTotal : pairs.reduce((acc, p) => acc + p.value, 0);

  return types.map((ty) => {
    const A = siteSets.get(ty.siteA);
    const B = siteSets.get(ty.siteB);
    let value = 0;
    let count = 0;
    if (A && B) {
      for (const p of pairs) {
        // Unordered membership: one atom in A and the other in B.
        const hit = (A.has(p.a) && B.has(p.b)) || (A.has(p.b) && B.has(p.a));
        if (hit) {
          value += p.value;
          count++;
        }
      }
    }
    return {
      id: ty.id,
      name: ty.name,
      siteAName: siteName.get(ty.siteA) ?? "?",
      siteBName: siteName.get(ty.siteB) ?? "?",
      value,
      count,
      percent: denom > 0 ? (value / denom) * 100 : 0,
    };
  });
}
