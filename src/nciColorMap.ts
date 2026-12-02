/*
 * Shared NCI colour map used by the RDG scatter plot, the 3D iso-surface and
 * the on-screen colour-bar legend.
 *
 * Convention (sign(λ₂)ρ): minimum = pure blue (attractive), 0 = pure green
 * (van der Waals), maximum = pure red (repulsive). The midpoint is centred on
 * value 0 regardless of the min/max magnitudes, so the green band marks the
 * vdW region correctly even for asymmetric ranges.
 */

/** Map a normalised position t in [0,1] (min->max) to pure blue-green-red. */
export function nciColor01(t: number): [number, number, number] {
  const c = Math.max(0, Math.min(1, t));
  if (c < 0.5) {
    // blue (0,0,255) -> green (0,255,0)
    const u = c / 0.5;
    return [0, Math.round(255 * u), Math.round(255 * (1 - u))];
  }
  // green (0,255,0) -> red (255,0,0)
  const u = (c - 0.5) / 0.5;
  return [Math.round(255 * u), Math.round(255 * (1 - u)), 0];
}

/**
 * Map a signed value to colour so that `value == 0` is always pure green,
 * `value <= min` is pure blue and `value >= max` is pure red (min<0<max).
 */
export function nciColorSigned(
  value: number,
  min: number,
  max: number,
): [number, number, number] {
  if (value >= 0) {
    const u = max > 0 ? Math.min(1, value / max) : 0; // 0 -> green, max -> red
    return nciColor01(0.5 + 0.5 * u);
  }
  const u = min < 0 ? Math.min(1, value / min) : 0; // 0 -> green, min -> blue
  return nciColor01(0.5 - 0.5 * u);
}
