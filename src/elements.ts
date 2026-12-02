// Element colour schemes (hex) and display radii (Angstrom).
//
// Three selectable palettes:
//  - "gaussview": GaussView-like CPK (dark-grey carbon, conventional colours)
//  - "mercury"  : Mercury/Jmol-like CPK (very common in crystallography papers)
//  - "vmd"      : VMD default (cyan carbon) — kept for VMD users
//
// The default is GaussView-style because VMD's cyan carbon has low legibility.

export type ColorScheme = "gaussview" | "mercury" | "vmd";

const GAUSSVIEW: Record<string, string> = {
  H: "#f5f5f5",
  C: "#2b2b2b", // dark grey carbon (GaussView)
  N: "#1010cf",
  O: "#ff0d0d",
  F: "#4fd44f",
  Li: "#b5a5d6",
  B: "#ffb5b5",
  Na: "#ab5cf2",
  Mg: "#8aff00",
  Al: "#bfa6a6",
  Si: "#daa520",
  P: "#ff8000",
  S: "#dcc800",
  Cl: "#20bf20",
  Br: "#a62929",
  I: "#940094",
  Ir: "#175487",
  Pt: "#d0d0e0",
  X: "#ff69b4",
};

// Jmol/Mercury CPK palette (widely used in crystallography figures).
const MERCURY: Record<string, string> = {
  H: "#ffffff",
  C: "#909090", // mid grey carbon (Jmol/Mercury)
  N: "#3050f8",
  O: "#ff0d0d",
  F: "#90e050",
  Li: "#cc80ff",
  B: "#ffb5b5",
  Na: "#ab5cf2",
  Mg: "#8aff00",
  Al: "#bfa6a6",
  Si: "#f0c8a0",
  P: "#ff8000",
  S: "#ffff30",
  Cl: "#1ff01f",
  Br: "#a62929",
  I: "#940094",
  Ir: "#175487",
  Pt: "#d0d0e0",
  X: "#ff69b4",
};

const VMD: Record<string, string> = {
  H: "#ffffff",
  C: "#33cccc", // VMD cyan carbon
  N: "#3333ff",
  O: "#ff0000",
  F: "#b3ffb3",
  Li: "#cc80ff",
  B: "#ffb5b5",
  Na: "#ab5cf2",
  Mg: "#8aff00",
  Al: "#bfa6a6",
  Si: "#f0c8a0",
  P: "#ff8000",
  S: "#ffff30",
  Cl: "#1ff01f",
  Br: "#a62929",
  I: "#940094",
  Ir: "#175487",
  Pt: "#d0d0e0",
  X: "#ff69b4",
};

export const COLOR_SCHEMES: Record<ColorScheme, Record<string, string>> = {
  gaussview: GAUSSVIEW,
  mercury: MERCURY,
  vmd: VMD,
};

/** Default element colours (GaussView-style). */
export const ELEMENT_COLORS: Record<string, string> = GAUSSVIEW;

export const ELEMENT_RADII: Record<string, number> = {
  H: 0.53, C: 0.67, N: 0.56, O: 0.48, F: 0.42, Li: 1.67, B: 0.87,
  Na: 1.90, Mg: 1.45, Al: 1.18, Si: 1.11, P: 0.98, S: 0.88, Cl: 0.79,
  Br: 0.94, I: 1.15, Ir: 1.80, Pt: 1.77, X: 0.7,
};

export function schemeColors(scheme: ColorScheme): Record<string, string> {
  return COLOR_SCHEMES[scheme] ?? GAUSSVIEW;
}

export function elementColor(el: string, scheme: ColorScheme = "gaussview"): string {
  const table = schemeColors(scheme);
  return table[el] ?? table.X;
}

export function elementRadius(el: string): number {
  return ELEMENT_RADII[el] ?? ELEMENT_RADII.X;
}
