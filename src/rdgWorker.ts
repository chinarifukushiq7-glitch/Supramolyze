/*
 * WebWorker: parse a (large) Multiwfn RDG scatter file off the main thread.
 *
 * Expected input: text with one grid point per line, whitespace separated:
 *   x  y  z  func1(sign(λ2)ρ)  func2(RDG)
 * Some Multiwfn exports omit coordinates; we always take the last two numeric
 * columns as (func1, func2), so both "x y z f1 f2" and "f1 f2" work.
 *
 * Keeps only points inside the plotting window, sub-samples to a maximum
 * count, then transfers two Float32Arrays (x = func1, y = func2).
 *
 * Note: we avoid the DOM/WebWorker lib split by typing the worker scope with a
 * minimal local interface, so this file compiles under the project's DOM lib
 * while Vite bundles it as a real module worker.
 */

interface WorkerScope {
  onmessage: ((ev: { data: ParseRequest }) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
}
declare const self: WorkerScope;

interface ParseRequest {
  text: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  maxPoints: number;
}

self.onmessage = (ev: { data: ParseRequest }) => {
  const { text, xMin, xMax, yMin, yMax, maxPoints } = ev.data;

  const xs: number[] = [];
  const ys: number[] = [];
  let total = 0;

  let i = 0;
  const n = text.length;
  while (i < n) {
    let j = text.indexOf("\n", i);
    if (j === -1) j = n;
    const line = text.slice(i, j);
    i = j + 1;
    if (!line) continue;
    const t = line.trim();
    if (!t || t[0] === "#") continue;

    const parts = t.split(/\s+/);
    if (parts.length < 2) continue;
    const f2 = Number(parts[parts.length - 1]);
    const f1 = Number(parts[parts.length - 2]);
    if (Number.isNaN(f1) || Number.isNaN(f2)) continue;
    total++;
    if (f1 >= xMin && f1 <= xMax && f2 >= yMin && f2 <= yMax) {
      xs.push(f1);
      ys.push(f2);
    }
    if ((total & 0xfffff) === 0) {
      self.postMessage({ type: "progress", total });
    }
  }

  const kept = xs.length;
  let outLen = kept;
  let stride = 1;
  if (kept > maxPoints) {
    stride = Math.ceil(kept / maxPoints);
    outLen = Math.ceil(kept / stride);
  }
  const x = new Float32Array(outLen);
  const y = new Float32Array(outLen);
  let o = 0;
  for (let k = 0; k < kept && o < outLen; k += stride) {
    x[o] = xs[k];
    y[o] = ys[k];
    o++;
  }
  const xf = x.subarray(0, o);
  const yf = y.subarray(0, o);
  self.postMessage({ type: "done", x: xf, y: yf, kept, total }, [x.buffer, y.buffer]);
};
