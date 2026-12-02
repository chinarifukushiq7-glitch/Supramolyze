import type { CPKind, CPTypeInfo, CPShape, CPStyleKind, CPStyle } from "./types";

/**
 * Map a Multiwfn CP (rank,signature) pair to a classified type.
 * The signature is normalised by stripping spaces, e.g. "(3, -3)" -> "(3,-3)".
 */
export function classifyCP(signature: string): CPTypeInfo {
  const norm = signature.replace(/\s+/g, "");
  const table: Record<string, Omit<CPTypeInfo, "signature">> = {
    "(3,-3)": { kind: "NCP", labelEn: "Nuclear (NCP)", labelJa: "原子核 (3,-3)" },
    "(3,-1)": { kind: "BCP", labelEn: "Bond (BCP)", labelJa: "結合 (3,-1)" },
    "(3,+1)": { kind: "RCP", labelEn: "Ring (RCP)", labelJa: "環 (3,+1)" },
    "(3,+3)": { kind: "CCP", labelEn: "Cage (CCP)", labelJa: "ケージ (3,+3)" },
  };
  const hit = table[norm];
  if (hit) return { signature: norm, ...hit };
  return { signature: norm, kind: "UNKNOWN", labelEn: `Unknown ${norm}`, labelJa: `不明 ${norm}` };
}

/** Default VMD-style colours (hex) for each CP kind. */
export const CP_COLORS: Record<CPKind, number> = {
  NCP: 0x9b59b6, // purple
  BCP: 0xe67e22, // orange
  RCP: 0xf1c40f, // yellow
  CCP: 0x2ecc71, // green
  UNKNOWN: 0xaaaaaa,
};

/** Convert a 0xRRGGBB number to a "#rrggbb" string. */
function toHex(n: number): string {
  return "#" + n.toString(16).padStart(6, "0");
}

/** Default per-kind CP appearance (colour / size / shape). */
export function defaultCPStyles(): Record<CPStyleKind, CPStyle> {
  const shapes: Record<CPStyleKind, CPShape> = {
    NCP: "sphere",
    BCP: "sphere",
    RCP: "octahedron",
    CCP: "cube",
  };
  const mk = (kind: CPStyleKind): CPStyle => ({
    color: toHex(CP_COLORS[kind]),
    scale: 1,
    shape: shapes[kind],
  });
  return { NCP: mk("NCP"), BCP: mk("BCP"), RCP: mk("RCP"), CCP: mk("CCP") };
}
