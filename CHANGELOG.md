# Changelog

All notable changes to Supramolyze are documented here.
This project adheres to [Semantic Versioning](https://semver.org/).

## [1.0.1] - 2026-12-02
### Added
- Molecule drawing styles (ball-and-stick, stick/tube, wireframe, van der Waals)
  with per-style tuning (atom/bond/tube/line/VDW sizes).
- Per-element show/hide (hiding an element also removes its bonds).
- Undo/Redo for Preferences and Layers settings (keyboard + Edit menu).
- NCI iso-surface colour map with pure blue(min)/green(0)/red(max) and an
  on-screen colour-bar legend.
- DOI via Zenodo: concept DOI 10.5281/zenodo.24723693 (all versions) and
  version DOI 10.5281/zenodo.24739361; badge and citation in README.
- Bilingual README/GUIDE (English + Japanese).
- JOSS paper draft (`paper.md`, `paper.bib`).

### Changed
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
