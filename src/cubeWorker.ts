/*
 * WebWorker: build an NCI iso-surface from two cube grids.
 *
 *  - func2 (RDG) defines the iso-surface at value `iso` (e.g. 0.5).
 *  - func1 (sign(λ2)ρ) colours each surface vertex.
 *
 * Marching Cubes over the func2 grid. Grids are assumed to share the same
 * dimensions and sampling (standard Multiwfn NCI output). Output is a set of
 * triangle vertices (positions in Angstrom) plus per-vertex RGB colours.
 *
 * Typed with a minimal local worker scope so it compiles under the DOM lib
 * while Vite bundles it as a module worker.
 */

import { BOHR_TO_ANGSTROM } from "./parseCube";
import { EDGE_TABLE, TRI_TABLE } from "./mcTables";
import { nciColorSigned } from "./nciColorMap";

interface WorkerScope {
  onmessage: ((ev: { data: BuildRequest }) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
}
declare const self: WorkerScope;

interface GridMsg {
  nx: number;
  ny: number;
  nz: number;
  origin: [number, number, number];
  va: [number, number, number];
  vb: [number, number, number];
  vc: [number, number, number];
  data: Float32Array;
}

interface BuildRequest {
  rdg: GridMsg; // func2
  sign: GridMsg; // func1
  iso: number;
  colorMin: number;
  colorMax: number;
  step: number; // voxel stride for decimation (1 = full resolution)
}

// Colour a vertex from its sign(λ2)ρ value using the shared NCI map
// (min = pure blue, 0 = pure green, max = pure red). Returns 0..1 RGB.
function vertexColor(value: number, min: number, max: number): [number, number, number] {
  const [r, g, b] = nciColorSigned(value, min, max);
  return [r / 255, g / 255, b / 255];
}

self.onmessage = (ev: { data: BuildRequest }) => {
  const { rdg, sign, iso, colorMin, colorMax, step } = ev.data;
  const nx = rdg.nx, ny = rdg.ny, nz = rdg.nz;
  const d = rdg.data;
  const sd = sign.data;

  const idx = (x: number, y: number, z: number) => (x * ny + y) * nz + z;

  // Position of a grid node in Angstrom.
  const pos = (x: number, y: number, z: number): [number, number, number] => {
    const ox = rdg.origin[0] + x * rdg.va[0] + y * rdg.vb[0] + z * rdg.vc[0];
    const oy = rdg.origin[1] + x * rdg.va[1] + y * rdg.vb[1] + z * rdg.vc[1];
    const oz = rdg.origin[2] + x * rdg.va[2] + y * rdg.vb[2] + z * rdg.vc[2];
    return [ox * BOHR_TO_ANGSTROM, oy * BOHR_TO_ANGSTROM, oz * BOHR_TO_ANGSTROM];
  };

  const positions: number[] = [];
  const colors: number[] = [];

  const s = Math.max(1, Math.floor(step));

  // cube corner offsets (standard MC ordering)
  const cx = [0, 1, 1, 0, 0, 1, 1, 0];
  const cy = [0, 0, 1, 1, 0, 0, 1, 1];
  const cz = [0, 0, 0, 0, 1, 1, 1, 1];
  // edge endpoints (corner indices)
  const edgeV = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];

  const vval = new Float32Array(8);
  const vsign = new Float32Array(8);
  const px = new Float32Array(8);
  const py = new Float32Array(8);
  const pz = new Float32Array(8);

  for (let x = 0; x + s < nx; x += s) {
    for (let y = 0; y + s < ny; y += s) {
      for (let z = 0; z + s < nz; z += s) {
        // gather the 8 corners
        let cubeIndex = 0;
        for (let i = 0; i < 8; i++) {
          const gx = x + cx[i] * s;
          const gy = y + cy[i] * s;
          const gz = z + cz[i] * s;
          const v = d[idx(gx, gy, gz)];
          vval[i] = v;
          vsign[i] = sd[idx(gx, gy, gz)];
          const p = pos(gx, gy, gz);
          px[i] = p[0]; py[i] = p[1]; pz[i] = p[2];
          if (v < iso) cubeIndex |= 1 << i;
        }
        const edges = EDGE_TABLE[cubeIndex];
        if (edges === 0) continue;

        // interpolate vertices on active edges
        const ex: number[] = new Array(12);
        const ey: number[] = new Array(12);
        const ez: number[] = new Array(12);
        const esign: number[] = new Array(12);
        for (let e = 0; e < 12; e++) {
          if (!(edges & (1 << e))) continue;
          const a = edgeV[e][0], b = edgeV[e][1];
          const va = vval[a], vb = vval[b];
          let t = 0.5;
          const denom = vb - va;
          if (Math.abs(denom) > 1e-12) t = (iso - va) / denom;
          ex[e] = px[a] + t * (px[b] - px[a]);
          ey[e] = py[a] + t * (py[b] - py[a]);
          ez[e] = pz[a] + t * (pz[b] - pz[a]);
          esign[e] = vsign[a] + t * (vsign[b] - vsign[a]);
        }

        const tri = TRI_TABLE[cubeIndex];
        for (let t = 0; tri[t] !== -1; t += 3) {
          for (let k = 0; k < 3; k++) {
            const e = tri[t + k];
            positions.push(ex[e], ey[e], ez[e]);
            const [r, g, bl] = vertexColor(esign[e], colorMin, colorMax);
            colors.push(r, g, bl);
          }
        }
      }
    }
  }

  const posArr = new Float32Array(positions);
  const colArr = new Float32Array(colors);
  self.postMessage(
    { type: "done", positions: posArr, colors: colArr, triangles: posArr.length / 9 },
    [posArr.buffer, colArr.buffer],
  );
};
