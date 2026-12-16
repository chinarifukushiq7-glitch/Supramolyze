# Supramolyze

**English** | [日本語](./README.ja.md)

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24723693.svg)](https://doi.org/10.5281/zenodo.24723693)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

A browser-based and desktop viewer for **QTAIM / NCI / IGMH analysis** output from
[Multiwfn](http://sobereva.com/multiwfn/). It renders the molecular structure,
critical points and electron-density paths in 3D, draws NCI and IGMH iso-surfaces
from cube files, plots the RDG scatter, and quantifies non-covalent interaction
contributions — all in one app, with no server required.

Built with Three.js + Vite + TypeScript. A desktop build (Electron) is available
for Windows and macOS, and can run Multiwfn's AIM / NCI / IGMH analyses for you.

For a step-by-step beginner's guide, see [`GUIDE.md`](./GUIDE.md)
([日本語](./GUIDE.ja.md)).

---

## Features

- **3D viewer** for the molecule (`mol.pdb`), critical points (`CPs.pdb`) and
  electron-density paths (`paths.pdb`), linked to `CPprop.txt`.
- **Critical points** classified as NCP / BCP / RCP / CCP, with per-kind toggles,
  colours, sizes and shapes.
- **Click a CP** to show ρ(r), G(r), K(r), V(r), H(r), ∇²ρ(r) and the computed
  **|V(r)|/G(r)** ratio. Single-click highlight vs. double-click selection.
- **CP groups** (e.g. π–π, CH–π, H–H) with per-group appearance, range-based
  bulk assignment, CSV / HTML export, and persistence across sessions.
- **NCI iso-surface** from `func1.cub` / `func2.cub` (marching cubes), coloured
  by sign(λ₂)ρ.
- **IGMH analysis** (desktop): define two fragments and run Multiwfn's IGMH; show
  the δg iso-surface (δg_inter / δg_intra / δg, coloured by sign(λ₂)ρ) in the
  Layers tab, with NCI and IGMH sharing one surface slot.
- **Non-covalent contribution quantification**: parse `atmdg.txt` / `IBSIW.txt`
  for ranked per-atom and atomic-pair δg / IBSIW contributions, and break the
  total down **by interaction type** (π–π, CH–π, …) by defining atom sites and
  pairing them. Exact re-summation of Multiwfn's pair δg values; CSV export.
- **Colour atoms by δg contribution** from `atmdg.pdb` (or `atmdg.txt`), and an
  **atom-number overlay** (Multiwfn atom indices) on the 3D structure.
- **RDG scatter plot** from Multiwfn `output.txt`, handling very large files.
- **Switchable layout** (3D only / split / scatter only) with a draggable divider.
- **Camera**: unrestricted trackball rotation, perspective / orthographic
  projection, configurable lighting and depth fog.
- **Image export**: PNG with an optional transparent background, plus a preview.
- **Atom colour schemes** (GaussView / Mercury-Jmol / VMD) and per-element
  colour & radius.
- **Units**: energy densities in a.u. or kcal/mol.
- **Session save / load** (all data, settings and groups in one JSON file).
- **Bilingual UI** (English / Japanese).

---

## Requirements

- **Node.js 18 or newer** (20 or 22 recommended). Check with `node --version`.
  Install the LTS build from <https://nodejs.org/>.

## Quick start (run in the browser)

```bash
npm install      # first time only (needs internet)
npm run dev
```

Open the printed URL (e.g. `http://localhost:5173/`) in a browser.
To try it immediately, open the **New file** tab and click **Load sample data**.

## Build a static site (optional)

```bash
npm run build    # outputs to dist/
npm run preview  # preview the production build locally
```

The contents of `dist/` are plain static files and can be hosted anywhere.

---

## Desktop app (Windows / macOS)

Run as a native window, or build installers.

```bash
npm run electron:dev     # run the app in a desktop window (dev)
npm run dist:win         # build Windows installers  -> release/
npm run dist:mac         # build macOS installers (run on macOS)
```

Windows output: NSIS installer (`Setup.exe`), MSI (`.msi`), and a portable `.exe`.
macOS output: `.dmg` and `.zip` (build on a Mac).

Notes:
- Builds are **unsigned**, so the first launch shows a SmartScreen (Windows) or
  Gatekeeper (macOS) warning. For lab/internal use this is fine; on macOS use
  right-click → Open the first time.
- macOS installers can only be built on macOS.
- If a Windows build fails to find an icon, place a `build/icon.ico` file.

---

## Loading your data

Open the **New file** tab and either choose a folder or drag & drop the files.
Files are detected by name:

| File | Role |
|---|---|
| `mol.pdb`    | Molecular structure (a `.pdb` whose name has no `cps`/`path`) |
| `CPs.pdb`    | Critical-point coordinates (name contains `cps`) |
| `paths.pdb`  | Electron-density paths (name contains `path`) |
| `CPprop.txt` | CP properties (`.txt`) |
| `func1.cub` / `func2.cub` | NCI cubes: sign(λ₂)ρ and RDG |
| `output.txt` | RDG scatter data (name contains `output`) |
| `dg_inter/dg_intra/dg.cub`, `sl2r.cub` | IGMH cubes: δg surfaces and sign(λ₂)ρ colour |
| `atmdg.txt` / `IBSIW.txt` | IGMH per-atom / atomic-pair contribution tables |
| `atmdg.pdb` | IGMH per-atom δg (PDB Occupancy = δg %, B-factor = δg × 10) |

> The order of points in `CPs.pdb` is assumed to match the CP numbering
> (1, 2, 3, …), which is how Multiwfn writes them. Atom indices are assumed
> consistent across `mol.pdb` / `atmdg.pdb` serials, the `atmdg.txt` "Atom N"
> rows and the fragment specification — the standard Multiwfn numbering.

---

## Controls

| Action | Result |
|---|---|
| Left-drag | Rotate (trackball; unrestricted) |
| Middle-button drag | Pan |
| Wheel | Zoom |
| Left-click a CP | Highlight it and show its properties in the sidebar |
| Double-click a CP | Select / fix it (double-click again to clear) |
| `Esc` | Exit select / measure / add-bond mode |

The bottom toolbar also has an **Add bond** mode: click two atoms to draw a bond
(useful for long bonds that automatic distance inference misses); undo last or
clear all. Manual bonds are saved in sessions.

---

## CP properties shown (a.u.)

Type, connection, position (Å), ρ(r), Lagrangian G(r), Hamiltonian K(r),
potential V(r), energy density H(r), Laplacian ∇²ρ(r), and the computed
**|V(r)|/G(r)** ratio (> 2 covalent, < 1 noncovalent, 1–2 intermediate).

---

## Project layout

```
supramolyze/
├─ index.html            UI layout
├─ package.json          scripts & build config
├─ vite.config.ts        Vite config (relative base, worker format)
├─ electron/             desktop app (main / preload)
├─ scripts/              sample-data generators
└─ src/
   ├─ main.ts            app wiring (files, tabs, selection, export)
   ├─ viewer.ts          Three.js scene, controls, CP rendering, NCI surface
   ├─ parseCPprop.ts     CPprop.txt parser
   ├─ parsePdb.ts        PDB parser (CONECT + distance inference)
   ├─ parseCube.ts       Gaussian cube parser
   ├─ parseIgmhContrib.ts IGMH atmdg.txt / IBSIW.txt parser
   ├─ igmhSites.ts       atom sites + interaction-type δg aggregation
   ├─ nciColorMap.ts     shared NCI / δg colour maps
   ├─ cubeWorker.ts      NCI / IGMH iso-surface (marching cubes, WebWorker)
   ├─ mcTables.ts        marching-cubes tables
   ├─ rdgWorker.ts       RDG scatter parsing (WebWorker)
   ├─ scatter.ts         RDG scatter rendering
   ├─ cpTypes.ts         CP classification and colours
   ├─ elements.ts        element colours & radii (colour schemes)
   ├─ sidebar.ts         sidebar, CSV/HTML export, unit conversion
   ├─ groups.ts          CP groups (state + localStorage)
   ├─ i18n.ts            English / Japanese UI strings
   ├─ types.ts           shared types
   ├─ sample/            bundled sample data
   └─ style.css          styles
```

---

## License

MIT License — see [`LICENSE`](./LICENSE). Copyright (c) 2026 Chinari Fukushi.
All dependencies (Three.js, Vite, Electron, …) are MIT-style licensed.

## Author

Chinari Fukushi ([ORCID 0009-0005-3341-7712](https://orcid.org/0009-0005-3341-7712)) — Department of Chemistry, Graduate School of Science, Tohoku University

## Citation

If you use this software in research, please cite it via its archived release:

> Fukushi, C. *Supramolyze: a browser/desktop QTAIM & NCI viewer for Multiwfn output*.
> Zenodo. https://doi.org/10.5281/zenodo.24723693

- Concept DOI (always latest): [10.5281/zenodo.24723693](https://doi.org/10.5281/zenodo.24723693)
- This version (v1.2.0): [10.5281/zenodo.25287908](https://doi.org/10.5281/zenodo.25287908)

Machine-readable metadata is in [`CITATION.cff`](./CITATION.cff) (GitHub shows a
"Cite this repository" button). Please also cite **Multiwfn** per its own
citation policy when you use its analysis output.

> Developed and tested with **Multiwfn 3.8 (dev)** on Windows. Other versions
> may use slightly different menus/key sequences, so the Multiwfn integration
> is not guaranteed to work unchanged on them.
