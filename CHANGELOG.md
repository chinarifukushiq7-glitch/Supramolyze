# Changelog

All notable changes to Supramolyze are documented here.
This project adheres to [Semantic Versioning](https://semver.org/).

## [1.2.0] - 2026-12-01
Zenodo version DOI: (to be added after release) (concept DOI: 10.5281/zenodo.24723693).

### Added
- Multiwfn IGMH analysis from the app (desktop/Windows): define two fragments by
  atom indices (Multiwfn format), choose grid quality, and run. Loads the scatter
  (output.txt) and the three δg cubes plus sl2r.cub into memory.
- IGMH iso-surface section in the Layers tab: switch which δg cube is used as the
  surface (δg_inter / δg_intra / δg, default δg_inter), coloured by sign(λ₂)ρ
  (sl2r.cub), with its own iso-value, colour scale, opacity and resolution. NCI
  and IGMH share one surface slot (one shown at a time).
- Non-covalent interaction contribution quantification: the IGMH run now also
  evaluates the per-atom/atomic-pair δg contribution (Multiwfn IBSIW), producing
  atmdg.txt, IBSIW.txt and atmdg.pdb. A separate contribution-grid selector
  (Medium / High / Ultrafine / Perfect, default Medium) controls its accuracy.
- IGMH contribution panel (Layers tab): parses atmdg.txt / IBSIW.txt and shows
  ranked per-atom (per fragment) and atomic-pair δg / IBSIW contributions with
  percentages; switch index (δg / IBSIW), choose how many top rows to show, and
  export the full data as CSV.
- Colour atoms by δg contribution (Layers tab): colours the 3D molecule by the
  per-atom δg contribution read from atmdg.pdb (Occupancy column) or, as a
  fallback, atmdg.txt. Pale-grey → orange → red scale with an auto/manual max
  and a colour bar. atmdg.pdb now also reads PDB occupancy/B-factor columns.
- Contribution by interaction type (Layers tab): define named atom sites
  (e.g. "RingA = 42-60") and register site pairs as interaction types
  (π–π, CH–π, …); the app sums the δg of every atomic pair linking the two
  sites to give each type's value and its share of the inter-fragment total,
  with CSV export. This is an exact re-summation of Multiwfn's pair δg values,
  so no additional approximation is introduced.
- Drag & drop of a complete existing output set: dropped IGMH cubes
  (dg_inter/dg_intra/dg/sl2r.cub) and contribution files (atmdg.txt, IBSIW.txt,
  atmdg.pdb) are now routed correctly alongside AIM and NCI files.
- Loaded-file status is now grouped by analysis type (AIM / NCI / IGMH), each
  group flagged loaded / partial / empty.
- Overlay atom numbers (Layers tab): a toggle draws each atom's index
  (mol.pdb / atmdg.pdb serial = Multiwfn atom number) over the 3D structure.
- Grouped-CP master visibility: a checkbox in the CP-groups panel shows or hides
  all grouped CPs at once, independent of the per-kind layer toggles.

### Changed
- New file tab IGMH section: the "iso-surface quantity" dropdown is replaced by an
  IGMH grid-quality selector; the surface quantity is now chosen in the Layers tab.

## [1.1.0] - 2026-12-15
Zenodo version DOI: 10.5281/zenodo.25242288 (concept DOI: 10.5281/zenodo.24723693).

### Added
- Multiwfn integration (desktop/Electron, Windows): in the New file tab, set the
  Multiwfn folder and a .fchk, then run AIM or NCI/RDG directly from the app
  (non-interactive stdin key sequences) and auto-load the produced files.
  NCI grid quality selectable; live log of Multiwfn output.
- Save produced files to a chosen folder: pick a destination and copy the
  outputs there, manually or automatically after each run.

## [1.0.3] - 2026-12-14
Zenodo version DOI: 10.5281/zenodo.25197303 (concept DOI: 10.5281/zenodo.24723693).

### Added
- NCI display clipping: restrict the iso-surface to spheres around chosen
  centres (CP / atom / midpoint of two centres), each with its own radius.
  Pick centres by clicking in the viewer; union of spheres defines the region.
- Smooth clip boundary: triangles are cut exactly at the sphere surface.
- Optional display of the clip spheres in the 3D view, with adjustable colour
  and opacity (low by default so the structure stays visible).

## [1.0.2] - 2026-12-03
Zenodo version DOI: 10.5281/zenodo.24783195 (concept DOI: 10.5281/zenodo.24723693).

### Added
- Manual bonds: click two atoms to add a bond (for long bonds missed by
  distance inference); undo last / clear all; saved in sessions.
- RDG scatter: adjustable font size; axis/colour-bar text is now black and
  always fits inside the plot.
- Legend image export in the Rendering tab, selectable via a tree (CP legend
  and NCI colour bar exported as separate PNGs).
- NCI colour-bar legend labels the blue/green/red interaction types.
- File checklist also shows output.txt, func1.cub and func2.cub.

### Changed
- Stick/tube bonds are coloured by their two atoms (split-bond colouring).
- NCI iso-surface colour map: pure blue(min)/green(0)/red(max).
- Add-bond button moved to the top tab bar; mode hints no longer overlap tab
  panels.

## [1.0.1] - 2026-12-01
### Added
- Molecule drawing styles (ball-and-stick, stick/tube, wireframe, van der Waals)
  with per-style tuning (atom/bond/tube/line/VDW sizes).
- Per-element show/hide (hiding an element also removes its bonds).
- Undo/Redo for Preferences and Layers settings (keyboard + Edit menu).
- NCI iso-surface colour map with pure blue(min)/green(0)/red(max) and an
  on-screen colour-bar legend.
- DOI via Zenodo: concept DOI 10.5281/zenodo.24723693 (all versions) and
  version DOI 10.5281/zenodo.24723694; badge and citation in README.
- Bilingual README/GUIDE (English + Japanese).
- JOSS paper draft (`paper.md`, `paper.bib`).

- Manual bonds: add a bond by clicking two atoms (for long bonds that distance
  inference misses); undo last / clear all; saved in sessions.
- NCI colour-bar legend now labels blue/green/red interaction types.
- Per-draw-style tuning (tube thickness, VDW sphere size, etc.).
- File checklist now also shows output.txt, func1.cub and func2.cub.

### Changed
- Stick/tube bonds are coloured by their two atoms (split-bond colouring).
- Grouped CPs render independently: their appearance is preserved and they stay
  visible even when their CP-kind layer is hidden.
- Zoom In works with Ctrl+= and Ctrl++ (no Shift needed).
- Edit menu reduced to Undo/Redo.

## [1.0.0] - 2026-12-01
Initial public release.

### Features
- 3D viewer (Three.js) for molecule (`mol.pdb`), critical points (`CPs.pdb`)
  and electron-density paths (`paths.pdb`), linked to `CPprop.txt`.
- Critical-point classification (NCP/BCP/RCP/CCP) with per-kind toggles,
  colours, sizes and shapes.
- Click a CP to show ρ(r), G(r), K(r), V(r), H(r), ∇²ρ(r) and the computed
  |V(r)|/G(r) ratio; single-click highlight vs double-click selection.
- User-defined CP groups (e.g. π–π, CH–π, H–H) with per-group appearance,
  range-based extraction, CSV/HTML export, and localStorage persistence.
- CP list tab with filtering/sorting and click-to-focus.
- NCI iso-surface from `func1.cub` / `func2.cub` via marching cubes (WebWorker),
  coloured by sign(λ₂)ρ.
- RDG scatter plot from Multiwfn `output.txt` (WebWorker parsing, windowing and
  sub-sampling for large files), with image export.
- Switchable layout (3D only / split / scatter only) with a draggable splitter.
- Trackball camera (unrestricted rotation), perspective/orthographic projection,
  configurable lighting (camera-follow headlight) and depth fog.
- Image export (PNG, with transparent-background option) and a Rendering tab
  with preview.
- Atom colour schemes (GaussView / Mercury-Jmol / VMD) and per-element colour
  & radius; per-target material (molecule / each CP kind).
- Energy-density unit toggle (a.u. ↔ kcal/mol).
- Session save/load (all data, settings and groups in one JSON).
- Bilingual UI (English / Japanese).
- Desktop app via Electron; Windows (NSIS, MSI, portable) and macOS (dmg, zip).
