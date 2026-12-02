// Generates internally-consistent sample CPs.pdb and CPprop.txt from mol.pdb.
// Nuclear CPs at each atom; BCPs at bond midpoints; one RCP at the H-bond ring centre.
import { writeFileSync } from "node:fs";

const atoms = [
  { name: "C1", el: "C", x: -1.890, y: 0.090, z: 0.0 },
  { name: "O1", el: "O", x: -2.480, y: 1.150, z: 0.0 },
  { name: "O2", el: "O", x: -0.560, y: -0.020, z: 0.0 },
  { name: "H1", el: "H", x: -2.470, y: -0.830, z: 0.0 },
  { name: "H2", el: "H", x: -0.180, y: 0.900, z: 0.0 },
  { name: "C2", el: "C", x: 1.890, y: -0.090, z: 0.0 },
  { name: "O3", el: "O", x: 2.480, y: -1.150, z: 0.0 },
  { name: "O4", el: "O", x: 0.560, y: 0.020, z: 0.0 },
  { name: "H3", el: "H", x: 2.470, y: 0.830, z: 0.0 },
  { name: "H4", el: "H", x: 0.180, y: -0.900, z: 0.0 },
];

// covalent + H bonds (1-based indices into atoms)
const covBonds = [
  [1, 2], [1, 3], [1, 4], [3, 5],
  [6, 7], [6, 8], [6, 9], [8, 10],
];
const hBonds = [
  [5, 7],  // H2 ... O3
  [10, 2], // H4 ... O1
];

// Representative QTAIM values per bond category.
function propsForCov(a, b) {
  const els = [a.el, b.el].sort().join("");
  const table = {
    CO: { rho: 0.42, lap: -0.65, G: 0.72, V: -1.55, H: -0.83 },
    HO: { rho: 0.35, lap: -1.90, G: 0.08, V: -0.75, H: -0.67 },
    CH: { rho: 0.28, lap: -0.95, G: 0.05, V: -0.33, H: -0.28 },
  };
  return table[els] ?? { rho: 0.3, lap: -0.5, G: 0.3, V: -0.7, H: -0.4 };
}
function propsForH() {
  return { rho: 0.035, lap: 0.12, G: 0.028, V: -0.027, H: 0.001 };
}
function propsForNucleus(el) {
  const table = {
    C: { rho: 117.5, lap: 1.4e6, G: 2.5e4, V: -5.0e4, H: -2.5e4 },
    O: { rho: 290.0, lap: 5.0e6, G: 8.0e4, V: -1.6e5, H: -8.0e4 },
    H: { rho: 0.42, lap: -25.0, G: 0.0, V: -1.9e1, H: -1.9e1 },
  };
  return table[el] ?? { rho: 1, lap: 0, G: 0, V: 0, H: 0 };
}

const bohr = 1.8897259886;
const cps = []; // {num,type,conn,x,y,z,rho,lap,G,V,H}

// Nuclear CPs (3,-3)
atoms.forEach((a, i) => {
  const p = propsForNucleus(a.el);
  cps.push({
    type: "(3,-3)",
    conn: `${pad(i + 1)}(${a.el} )`,
    x: a.x, y: a.y, z: a.z,
    ...p,
  });
});

// Covalent BCPs (3,-1)
for (const [i, j] of covBonds) {
  const a = atoms[i - 1], b = atoms[j - 1];
  const p = propsForCov(a, b);
  cps.push({
    type: "(3,-1)",
    conn: `${pad(i)}(${a.el} )   --  ${pad(j)}(${b.el} )`,
    x: mid(a.x, b.x), y: mid(a.y, b.y), z: mid(a.z, b.z),
    ...p,
  });
}

// H-bond BCPs (3,-1)
for (const [i, j] of hBonds) {
  const a = atoms[i - 1], b = atoms[j - 1];
  const p = propsForH();
  cps.push({
    type: "(3,-1)",
    conn: `${pad(i)}(${a.el} )   --  ${pad(j)}(${b.el} )`,
    x: mid(a.x, b.x), y: mid(a.y, b.y), z: mid(a.z, b.z),
    ...p,
  });
}

// One RCP (3,+1) at centroid of the ring (origin)
cps.push({
  type: "(3,+1)",
  conn: undefined,
  x: 0.0, y: 0.0, z: 0.0,
  rho: 0.012, lap: 0.06, G: 0.013, V: -0.011, H: 0.002,
});

// ---- write CPs.pdb ----
let pdb = "REMARK  Sample critical points (generated)\n";
cps.forEach((c, i) => {
  pdb += `HETATM${String(i + 1).padStart(5)}  CP  CPS     1    ${f8(c.x)}${f8(c.y)}${f8(c.z)}  1.00  0.00          He\n`;
});
pdb += "END\n";
writeFileSync(new URL("../src/sample/CPs.pdb", import.meta.url), pdb);

// ---- write paths.pdb (sample density paths: covalent + H-bonds as polylines through BCP) ----
let ppdb = "REMARK  Sample density paths (generated)\n";
let serial = 1;
const pathLines = [];
const allBonds = [...covBonds, ...hBonds];
let bcpIndex = atoms.length; // BCPs start after nuclei in cps[]
for (const [i, j] of allBonds) {
  const a = atoms[i - 1], b = atoms[j - 1];
  const bcp = cps[bcpIndex++];
  const s1 = serial++, s2 = serial++, s3 = serial++;
  ppdb += `HETATM${String(s1).padStart(5)}  PT  PTH     1    ${f8(a.x)}${f8(a.y)}${f8(a.z)}  1.00  0.00          He\n`;
  ppdb += `HETATM${String(s2).padStart(5)}  PT  PTH     1    ${f8(bcp.x)}${f8(bcp.y)}${f8(bcp.z)}  1.00  0.00          He\n`;
  ppdb += `HETATM${String(s3).padStart(5)}  PT  PTH     1    ${f8(b.x)}${f8(b.y)}${f8(b.z)}  1.00  0.00          He\n`;
  pathLines.push([s1, s2], [s2, s3]);
}
ppdb += "END\n";
for (const [p, q] of pathLines) {
  ppdb += `CONECT${String(p).padStart(5)}${String(q).padStart(5)}\n`;
}
writeFileSync(new URL("../src/sample/paths.pdb", import.meta.url), ppdb);

// ---- write CPprop.txt ----
let txt = " Note: Unit is a.u. (atomic unit) in below data\n\n";
cps.forEach((c, i) => {
  const num = i + 1;
  txt += ` ----------------   CP   ${num},     Type ${c.type}   ----------------\n`;
  if (c.type === "(3,-3)") {
    txt += ` Corresponding nucleus:   ${c.conn}\n`;
  } else if (c.type === "(3,-1)" && c.conn) {
    txt += ` Connected atoms:   ${c.conn}\n`;
  }
  txt += ` Position (Bohr):       ${sci(c.x * bohr)}  ${sci(c.y * bohr)}  ${sci(c.z * bohr)}\n`;
  txt += ` Position (Angstrom):   ${sci(c.x)}  ${sci(c.y)}  ${sci(c.z)}\n`;
  txt += ` Density of all electrons:  ${sci(c.rho)}\n`;
  txt += ` Laplacian of electron density:  ${sci(c.lap)}\n`;
  txt += ` Lagrangian kinetic energy G(r):  ${sci(c.G)}\n`;
  txt += ` Hamiltonian kinetic energy K(r):  ${sci(c.G - c.H)}\n`;
  txt += ` Potential energy density V(r):  ${sci(c.V)}\n`;
  txt += ` Energy density E(r) or H(r):  ${sci(c.H)}\n\n`;
});
writeFileSync(new URL("../src/sample/CPprop.txt", import.meta.url), txt);

console.log(`Wrote ${cps.length} CPs (${atoms.length} nuclei, ${covBonds.length} covalent BCP, ${hBonds.length} H-bond BCP, 1 RCP).`);

function mid(a, b) { return (a + b) / 2; }
function pad(n) { return String(n).padStart(3); }
function f8(n) { return n.toFixed(3).padStart(8); }
function sci(n) {
  const s = n.toExponential(10).replace("e", "E");
  const [m, e] = s.split("E");
  const sign = e[0] === "-" ? "-" : "+";
  const exp = e.replace(/[+-]/, "").padStart(2, "0");
  return `${m}E${sign}${exp}`;
}
