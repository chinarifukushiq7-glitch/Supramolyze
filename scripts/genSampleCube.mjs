// Generate tiny sample NCI cube files so users can try the iso-surface feature.
// func2 (RDG) = a smooth field with a spherical "shell" near value 0.5,
// func1 (sign(λ2)ρ) = a signed radial field for colouring.
import { writeFileSync } from "node:fs";

const N = 40;                 // grid points per axis (small, fast)
const span = 8.0;             // Bohr, from -4 to +4
const step = span / (N - 1);
const origin = -span / 2;

// Build two molecules worth of points? Keep it simple: single center.
function fnRDG(x, y, z) {
  const r = Math.sqrt(x*x + y*y + z*z) + 1e-6;
  // RDG-like: small near a shell at r=2.0, large elsewhere (mimics NCI)
  return Math.abs(r - 2.0) + 0.1;     // minimum (~0.1) on the shell r=2
}
function fnSign(x, y, z) {
  const r = Math.sqrt(x*x + y*y + z*z) + 1e-6;
  // sign(λ2)ρ-like: negative inside (attractive), positive outside
  return (r < 2.0 ? -1 : 1) * 0.05 * Math.exp(-Math.abs(r - 2.0));
}

function writeCube(path, fn) {
  let s = "Sample NCI cube\nGenerated\n";
  // natoms=1, origin
  s += `    1  ${origin.toFixed(6)}  ${origin.toFixed(6)}  ${origin.toFixed(6)}\n`;
  s += `  ${N}  ${step.toFixed(6)}  0.000000  0.000000\n`;
  s += `  ${N}  0.000000  ${step.toFixed(6)}  0.000000\n`;
  s += `  ${N}  0.000000  0.000000  ${step.toFixed(6)}\n`;
  // one dummy atom (carbon at center)
  s += `    6  6.000000  0.000000  0.000000  0.000000\n`;
  let line = [];
  for (let ix = 0; ix < N; ix++) {
    const x = origin + ix * step;
    for (let iy = 0; iy < N; iy++) {
      const y = origin + iy * step;
      for (let iz = 0; iz < N; iz++) {
        const z = origin + iz * step;
        line.push(fn(x, y, z).toExponential(5));
        if (line.length === 6) { s += " " + line.join(" ") + "\n"; line = []; }
      }
    }
  }
  if (line.length) s += " " + line.join(" ") + "\n";
  writeFileSync(new URL(path, import.meta.url), s);
}

writeCube("../src/sample/func2.cub", fnRDG);
writeCube("../src/sample/func1.cub", fnSign);
console.log(`Wrote sample func1.cub / func2.cub (${N}^3 grid).`);
