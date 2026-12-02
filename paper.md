---
title: "Supramolyze: an integrated browser and desktop viewer for QTAIM and NCI analysis of Multiwfn output"
tags:
  - chemistry
  - quantum chemistry
  - QTAIM
  - NCI
  - electron density
  - Multiwfn
  - visualization
  - TypeScript
authors:
  - name: Chinari Fukushi
    orcid: 0009-0005-3341-7712
    affiliation: 1
affiliations:
  - name: Department of Chemistry, Graduate School of Science, Tohoku University, Japan
    index: 1
date: 1 December 2026
bibliography: paper.bib
---

# Summary

`Supramolyze` is an open-source viewer for the analysis of molecular electron
density, built around the output of `Multiwfn` [@Lu2012]. It brings three tasks
that are normally performed in separate programs into a single application: (i)
three-dimensional inspection of the Quantum Theory of Atoms in Molecules (QTAIM)
[@Bader1990] topology — nuclei and bond/ring/cage critical points together with
the bond paths; (ii) rendering of Non-Covalent Interaction (NCI) iso-surfaces
[@Johnson2010] from grid (cube) files; and (iii) the reduced density gradient
(RDG) scatter plot used to characterise interactions. It runs entirely in the
web browser (no server) and is also distributed as a desktop application for
Windows and macOS. `Supramolyze` is implemented in TypeScript with `three.js`
[@threejs] for WebGL rendering, bundled with `Vite`, and packaged with
`Electron` for the desktop builds.

Each critical point can be selected interactively to read its density
$\rho(r)$, Lagrangian and Hamiltonian kinetic energy densities $G(r)$ and
$K(r)$, potential energy density $V(r)$, energy density $H(r)$, the Laplacian
$\nabla^2\rho(r)$, and the automatically computed $|V(r)|/G(r)$ ratio used to
classify interactions [@Espinosa1998]. Users can organise critical points into
named groups (for example $\pi$–$\pi$, CH–$\pi$ or H–H contacts), assign them
either individually or by a numerical range of any property, and give each group
a distinct colour, size and shape. Results and NCI/QTAIM figures can be exported
as CSV/HTML tables and as (optionally transparent) PNG images for publications.

# Statement of need

Topological analysis of the electron density with QTAIM and NCI is a routine
part of computational studies of bonding and intermolecular interactions, and
`Multiwfn` [@Lu2012] is one of the most widely used programs that produces this
information. However, interpreting its output currently requires stitching
together general-purpose tools: the molecular structure and critical points are
typically viewed in `VMD` [@Humphrey1996], the NCI iso-surface is rendered from
cube files in yet another visualization program, and the RDG scatter plot is
produced separately with `gnuplot` [@gnuplot]. Each tool has its own file
formats, colour conventions and scripting, and none is specialised for the
QTAIM/NCI workflow, so users spend effort moving data between programs and
re-creating the same figures.

`Supramolyze` targets this specific workflow. It reads the files that `Multiwfn`
emits directly (`mol.pdb`, `CPs.pdb`, `paths.pdb`, `CPprop.txt`, the NCI cubes
`func1.cub`/`func2.cub`, and the RDG scatter `output.txt`) and links the
geometric critical points to their tabulated properties by CP number, so that
clicking a point in 3D immediately shows its scalar fields and derived
indicators. Placing the 3D topology, the NCI iso-surface and the RDG scatter in
one linked interface — with per-interaction grouping, range-based selection and
publication-ready export — removes the repetitive inter-program bookkeeping and
lowers the barrier for students and non-specialists. Because it needs no
installation to try (it runs in a browser) and ships as a signed-off desktop
build for offline use, it is also convenient for teaching and for sharing
reproducible figures. Large inputs (density-path PDBs and ~100 MB RDG scatter
files, million-point cubes) are handled with Web Workers, windowing and
sub-sampling so that the interface remains responsive.

# Acknowledgements

`Supramolyze` builds on the open-source ecosystem, in particular `three.js`
[@threejs], `Vite` and `Electron`. It is designed to complement `Multiwfn`
[@Lu2012]; users should cite `Multiwfn` and the underlying QTAIM/NCI methods
when reporting results obtained with it.

# References
