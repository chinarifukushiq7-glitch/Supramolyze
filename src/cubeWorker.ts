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

/** A clipping sphere (centre in Angstrom, radius in Angstrom). */
interface ClipSphere {
  x: number;
  y: number;
  z: number;
  r: number;
}

interface BuildRequest {
  rdg: GridMsg; // func2
  sign: GridMsg; // func1
  iso: number;
  colorMin: number;
  colorMax: number;
  step: number; // voxel stride for decimation (1 = full resolution)
  /** When non-empty, keep only triangles whose 3 vertices lie in some sphere. */
  clip?: ClipSphere[];
}

// Colour a vertex from its sign(λ2)ρ value using the shared NCI map
// (min = pure blue, 0 = pure green, max = pure red). Returns 0..1 RGB.
function vertexColor(value: number, min: number, max: number): [number, number, number] {
  const [r, g, b] = nciColorSigned(value, min, max);
  return [r / 255, g / 255, b / 255];
}

/** A surface vertex: position (Angstrom) + interpolated sign(λ2)ρ value. */
interface V { x: number; y: number; z: number; s: number }
interface Sphere2 { x: number; y: number; z: number; r2: number }

function dist2(v: V, c: Sphere2): number {
  const dx = v.x - c.x, dy = v.y - c.y, dz = v.z - c.z;
  return dx * dx + dy * dy + dz * dz;
}

/** Linear interpolate a vertex at parameter t in [0,1] from a to b. */
function lerpV(a: V, b: V, t: number): V {
  return {
    x: a.x + t * (b.x - a.x),
    y: a.y + t * (b.y - a.y),
    z: a.z + t * (b.z - a.z),
    s: a.s + t * (b.s - a.s),
  };
}

/**
 * Clip a convex polygon to the inside of a sphere by cutting each edge at the
 * sphere surface (solving |p(t)-c|^2 = r^2). Produces a smooth boundary that
 * follows the sphere. Returns the inside polygon (possibly empty).
 */
function clipPolyToSphere(poly: V[], c: Sphere2): V[] {
  const out: V[] = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const da = dist2(a, c) - c.r2;
    const db = dist2(b, c) - c.r2;
    const aIn = da <= 0;
    const bIn = db <= 0;
    if (aIn) out.push(a);
    if (aIn !== bIn) {
      // find t where the edge crosses the sphere surface
      const t = edgeSphereT(a, b, c);
      if (t > 0 && t < 1) out.push(lerpV(a, b, t));
    }
  }
  return out;
}

/** Smallest t in (0,1) where segment a->b meets the sphere surface. */
function edgeSphereT(a: V, b: V, c: Sphere2): number {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const fx = a.x - c.x, fy = a.y - c.y, fz = a.z - c.z;
  const A = dx * dx + dy * dy + dz * dz;
  const B = 2 * (fx * dx + fy * dy + fz * dz);
  const C = fx * fx + fy * fy + fz * fz - c.r2;
  const disc = B * B - 4 * A * C;
  if (disc < 0 || A === 0) return 0.5;
  const sq = Math.sqrt(disc);
  const t1 = (-B - sq) / (2 * A);
  const t2 = (-B + sq) / (2 * A);
  if (t1 >= 0 && t1 <= 1) return t1;
  if (t2 >= 0 && t2 <= 1) return t2;
  return 0.5;
}

/** True if the triangle centroid lies in any sphere with index < limit. */
function inEarlierSphere(a: V, b: V, c: V, spheres: Sphere2[], limit: number): boolean {
  const cx = (a.x + b.x + c.x) / 3;
  const cy = (a.y + b.y + c.y) / 3;
  const cz = (a.z + b.z + c.z) / 3;
  const p: V = { x: cx, y: cy, z: cz, s: 0 };
  for (let i = 0; i < limit; i++) {
    if (dist2(p, spheres[i]) <= spheres[i].r2) return true;
  }
  return false;
}

self.onmessage = (ev: { data: BuildRequest }) => {
  const { rdg, sign, iso, colorMin, colorMax, step } = ev.data;
  const clip = ev.data.clip ?? [];
  const clip2: Sphere2[] = clip.map((c) => ({ x: c.x, y: c.y, z: c.z, r2: c.r * c.r }));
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
          const e0 = tri[t], e1 = tri[t + 1], e2 = tri[t + 2];
          // Triangle vertices carry position + sign value (for colour).
          const triVerts: V[] = [
            { x: ex[e0], y: ey[e0], z: ez[e0], s: esign[e0] },
            { x: ex[e1], y: ey[e1], z: ez[e1], s: esign[e1] },
            { x: ex[e2], y: ey[e2], z: ez[e2], s: esign[e2] },
          ];
          if (clip2.length === 0) {
            emitTriangle(triVerts[0], triVerts[1], triVerts[2]);
            continue;
          }
          // Clip against the union of spheres: for each sphere, clip the
          // triangle to its inside (smooth spherical boundary) and emit.
          // Vertices already inside another sphere are skipped to avoid
          // double-drawing overlaps.
          for (let ci = 0; ci < clip2.length; ci++) {
            const poly = clipPolyToSphere(triVerts, clip2[ci]);
            if (poly.length < 3) continue;
            // Avoid duplicate emission where this piece also lies in an
            // earlier sphere (keep the earliest sphere's ownership).
            for (let fi = 1; fi + 1 < poly.length; fi++) {
              const a = poly[0], b = poly[fi], c = poly[fi + 1];
              if (ci > 0 && inEarlierSphere(a, b, c, clip2, ci)) continue;
              emitTriangle(a, b, c);
            }
          }
        }
      }
    }
  }

  function emitTriangle(a: V, b: V, c: V): void {
    for (const v of [a, b, c]) {
      positions.push(v.x, v.y, v.z);
      const [r, g, bl] = vertexColor(v.s, colorMin, colorMax);
      colors.push(r, g, bl);
    }
  }

  const posArr = new Float32Array(positions);
  const colArr = new Float32Array(colors);
  self.postMessage(
    { type: "done", positions: posArr, colors: colArr, triangles: posArr.length / 9 },
    [posArr.buffer, colArr.buffer],
  );
};
