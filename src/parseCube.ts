/*
 * Gaussian CUBE file parser.
 *
 * Layout (standard Gaussian cube):
 *   line 1, 2        : comments
 *   line 3           : natoms  ox oy oz          (origin, in Bohr)
 *   line 4           : nx  vx1 vx2 vx3           (voxel vector along axis 1)
 *   line 5           : ny  vy1 vy2 vy3
 *   line 6           : nz  vz1 vz2 vz3
 *   natoms lines     : Z  charge  x y z          (atoms; skipped here)
 *   volumetric data  : nx*ny*nz floats, fastest index = z, then y, then x
 *
 * If natoms is negative, a line listing orbital indices follows the atom
 * block (we tolerate but don't use orbitals; QTAIM/NCI cubes are scalar).
 *
 * Coordinates here are kept in Bohr (the cube's native unit). The viewer works
 * in Angstrom, so callers scale by BOHR_TO_ANGSTROM.
 */

export const BOHR_TO_ANGSTROM = 0.529177210903;

export interface CubeGrid {
  nx: number;
  ny: number;
  nz: number;
  origin: [number, number, number]; // Bohr
  // voxel basis vectors (Bohr), one per grid axis
  va: [number, number, number];
  vb: [number, number, number];
  vc: [number, number, number];
  /** Scalar field, index = ((ix*ny)+iy)*nz + iz. */
  data: Float32Array;
}

export function parseCube(text: string): CubeGrid {
  const lines = text.split(/\r?\n/);
  // lines 0,1 are comments
  const head = (i: number) => lines[i].trim().split(/\s+/);

  const l3 = head(2);
  const natoms = parseInt(l3[0], 10);
  const origin: [number, number, number] = [parseFloat(l3[1]), parseFloat(l3[2]), parseFloat(l3[3])];

  const l4 = head(3);
  const l5 = head(4);
  const l6 = head(5);
  const nx = Math.abs(parseInt(l4[0], 10));
  const ny = Math.abs(parseInt(l5[0], 10));
  const nz = Math.abs(parseInt(l6[0], 10));
  const va: [number, number, number] = [parseFloat(l4[1]), parseFloat(l4[2]), parseFloat(l4[3])];
  const vb: [number, number, number] = [parseFloat(l5[1]), parseFloat(l5[2]), parseFloat(l5[3])];
  const vc: [number, number, number] = [parseFloat(l6[1]), parseFloat(l6[2]), parseFloat(l6[3])];

  const absNat = Math.abs(natoms);
  let dataStart = 6 + absNat;
  // Negative natoms => an extra line with orbital count/indices follows atoms.
  if (natoms < 0) dataStart += 1;

  const total = nx * ny * nz;
  const data = new Float32Array(total);
  let count = 0;

  for (let li = dataStart; li < lines.length && count < total; li++) {
    const line = lines[li];
    if (!line) continue;
    // split on whitespace; tolerate scientific notation
    const toks = line.trim().split(/\s+/);
    for (let k = 0; k < toks.length && count < total; k++) {
      const v = Number(toks[k]);
      if (!Number.isNaN(v)) data[count++] = v;
    }
  }

  return { nx, ny, nz, origin, va, vb, vc, data };
}
