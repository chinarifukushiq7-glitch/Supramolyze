// Shared domain types for the QTAIM viewer.

/** The four QTAIM critical-point classes from Multiwfn / AIM theory. */
export type CPKind = "NCP" | "BCP" | "RCP" | "CCP" | "UNKNOWN";

export interface CPTypeInfo {
  kind: CPKind;
  /** The (rank, signature) pair as stored in CPprop.txt, e.g. "(3,-3)". */
  signature: string;
  /** English label. */
  labelEn: string;
  /** Japanese label. */
  labelJa: string;
}

/** Properties parsed from one CP block in CPprop.txt. */
export interface CPProperties {
  /** CP number (1-based, as printed by Multiwfn). */
  number: number;
  type: CPTypeInfo;
  /** For NCP: "194(H )". For BCP: "194(H ) -- 5(Li)". Otherwise undefined. */
  connection?: string;
  positionBohr?: [number, number, number];
  positionAngstrom?: [number, number, number];

  density?: number; // Density of all electrons  rho(r)
  lagrangianG?: number; // Lagrangian kinetic energy G(r)
  hamiltonianK?: number; // Hamiltonian kinetic energy K(r)
  potentialV?: number; // Potential energy density V(r)
  energyH?: number; // Energy density E(r) or H(r)
  laplacian?: number; // Laplacian of electron density  nabla^2 rho(r)

  /** Computed: |V(r)| / G(r) (Espinosa ratio). */
  vgRatio?: number;

  /** Any extra scalar fields we parsed, for completeness in the sidebar. */
  extra: Record<string, number>;
}

/** One atom record from a PDB file. */
export interface PdbAtom {
  serial: number;
  name: string;
  element: string;
  x: number;
  y: number;
  z: number;
  /** Chain id (column 22), used to segment paths. */
  chain?: string;
  /** Residue sequence number (columns 23-26), used to segment paths. */
  resSeq?: number;
  /** Occupancy (columns 55-60). In atmdg.pdb this is the atomic δg percentage. */
  occupancy?: number;
  /** Temperature factor / B-factor (columns 61-66). In atmdg.pdb this is the
   *  atomic δg index × 10. */
  beta?: number;
}

/** A bond/connection between two atom serials (from CONECT or inferred). */
export interface PdbBond {
  a: number; // serial
  b: number; // serial
}

export interface PdbModel {
  atoms: PdbAtom[];
  bonds: PdbBond[];
  /**
   * Optional poly-lines (used for paths.pdb). Each inner array is a
   * sequence of indices into `atoms` forming one continuous path.
   * Rendered as line segments, never as inferred bonds.
   */
  polylines?: number[][];
}

/** Material style options (VMD-like). */
export type MaterialStyle = "opaque" | "transparent" | "diffuse";

/** Shape used to draw a critical point. */
export type CPShape = "sphere" | "cube" | "octahedron" | "diamond";

/** Per-kind appearance for critical points. */
export interface CPStyle {
  color: string; // hex
  scale: number; // radius multiplier
  shape: CPShape;
}

export type CPStyleKind = "NCP" | "BCP" | "RCP" | "CCP";

/** How the single-click focus highlight looks. */
export interface FocusStyle {
  /** Outline / label color. */
  color: string;
  /** Ring radius as a multiple of the CP radius. */
  ringScale: number;
  /** Label text size in world units (0 hides the label). */
  labelSize: number;
}

/** How the double-click selection highlight looks. */
export interface SelectStyle {
  /** Emissive glow color. */
  color: string;
  /** Emissive intensity (0..2). */
  intensity: number;
  /** Mesh enlargement factor relative to the CP's normal size. */
  scale: number;
}

/** Molecule drawing style. */
export type DrawStyle = "ball-stick" | "stick" | "wireframe" | "vdw";

/** Per-draw-style tuning parameters. */
export interface DrawStyleParams {
  /** Ball & stick: atom sphere radius factor. */
  ballAtomScale: number;
  /** Ball & stick: bond cylinder radius. */
  ballBondRadius: number;
  /** Stick / tube: tube (bond) radius. */
  stickRadius: number;
  /** Wireframe: line width (note: most WebGL caps this at 1px). */
  wireWidth: number;
  /** Van der Waals: sphere radius factor (relative to element VDW radius). */
  vdwScale: number;
}

export interface Preferences {
  backgroundColor: string;
  material: MaterialStyle;
  /** Molecule drawing style. */
  drawStyle: DrawStyle;
  /** Per-style tuning parameters. */
  drawParams: DrawStyleParams;
  /** Global atom scale, multiplied by each element's own radius. */
  atomScale: number;
  bondScale: number;
  /** Global CP scale, multiplied by each kind's own scale. */
  cpScale: number;
  atomColors: Record<string, string>; // element symbol -> hex
  /** Per-element radius multiplier (relative to the element's default radius). */
  atomElementScale: Record<string, number>;
  /** Per-element visibility. Absent or true = shown; false = hidden (with its bonds). */
  atomElementVisible: Record<string, boolean>;
  /** Per-kind CP appearance (color / size / shape). */
  cpStyles: Record<CPStyleKind, CPStyle>;
  /** paths.pdb appearance. */
  pathColor: string;
  pathOpacity: number; // 0..1
  /** Single-click focus highlight appearance. */
  focusStyle: FocusStyle;
  /** Double-click selection highlight appearance. */
  selectStyle: SelectStyle;
  /** CP groups (user-defined), keyed by group id. */
  groups: CPGroup[];
  /** Lighting configuration. */
  lighting: LightingSettings;
  /** Depth fog configuration. */
  fog: FogSettings;
  /**
   * Per-target material override. "inherit" means use the global `material`.
   * Keys: "mol" (molecule) and each CP kind.
   */
  materialOverrides: MaterialOverrides;
}

/** Material choice per target, or "inherit" to follow the global setting. */
export type MaterialChoice = MaterialStyle | "inherit";

export interface MaterialOverrides {
  mol: MaterialChoice;
  NCP: MaterialChoice;
  BCP: MaterialChoice;
  RCP: MaterialChoice;
  CCP: MaterialChoice;
}

/** Scene lighting. When headlight is on, the key light follows the camera so
 *  the visible side of the model is always lit (no dark angles). */
export interface LightingSettings {
  /** Key light follows the camera direction. */
  headlight: boolean;
  /** Ambient (uniform) light intensity 0..1.5. */
  ambient: number;
  /** Key/directional light intensity 0..2. */
  key: number;
  /** Hemisphere fill intensity 0..1.5 (reduces harsh dark sides). */
  hemisphere: number;
}

/** Depth fog that fades distant geometry toward the background colour. */
export interface FogSettings {
  enabled: boolean;
  /** Fog density (higher = thicker). Used by exponential fog. */
  density: number;
}

/** Per-kind toggles for always-on CP number labels. */
export type LabelKindToggles = Record<CPStyleKind, boolean>;

/** A user-defined group of CPs with its own appearance (e.g. π–π, CH–π). */
export interface CPGroup {
  id: string;
  name: string;
  style: CPStyle;
  /** CP numbers that belong to this group. */
  members: number[];
}
