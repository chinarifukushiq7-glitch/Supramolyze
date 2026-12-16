# Supramolyze — Getting started guide

**English** | [日本語](./GUIDE.ja.md)

This guide walks you from a fresh copy of the project to running the viewer and
using its main features. No programming or web-tooling experience is required —
just follow the steps in order.

---

## 0. What this tool does

Supramolyze lets you view **QTAIM (AIM), NCI and IGMH analysis** results from
Multiwfn in 3D. It reads these files:

| File | Contents |
|---|---|
| `mol.pdb`    | Molecular structure (atom positions) |
| `CPs.pdb`    | Critical-point (CP) positions |
| `paths.pdb`  | Electron-density paths (bond paths, etc.) |
| `CPprop.txt` | Properties of each CP (ρ(r), etc.) |
| `func1/func2.cub`, `output.txt` | NCI iso-surface + RDG scatter |
| `dg_*.cub`, `sl2r.cub`, `atmdg.txt`, `IBSIW.txt`, `atmdg.pdb` | IGMH surface + contributions |

You can rotate and zoom the molecule and CPs, click a CP to read its numbers,
colour-code CPs by interaction type, draw NCI / IGMH iso-surfaces, and quantify
non-covalent interaction contributions (overall, per atom, and by interaction
type such as π–π or CH–π).

> **Quick terminology**
> - **CP (critical point)**: a point where the density gradient is zero. Four kinds:
>   - **NCP (3,-3)**: at a nucleus
>   - **BCP (3,-1)**: bond critical point between two atoms
>   - **RCP (3,+1)**: ring critical point
>   - **CCP (3,+3)**: cage critical point
> - **ρ(r)**: electron density at the point
> - **|V(r)|/G(r)**: a bond-character indicator (> 2 covalent, < 1 noncovalent,
>   1–2 intermediate). Computed automatically.

---

## 1. Setup (first time only)

### 1-1. Install Node.js (if needed)
Install the **LTS** build from <https://nodejs.org/>. Afterwards, run
`node --version` in a terminal; a number like `v20...` means it is ready.

### 1-2. Open a terminal and go to the project folder
- **Windows**: open "PowerShell" from the Start menu
- **macOS**: open "Terminal"

Type `cd ` (with a trailing space), then drag & drop the project folder onto the
terminal to fill in the path, and press Enter.

> On Windows, if PowerShell shows a red "running scripts is disabled" error and
> `npm` does not work, run this once (answer `Y` if prompted), then reopen
> PowerShell:
>
> `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`

### 1-3. Download dependencies (first time only, needs internet)
```
npm install
```
Takes a few seconds to a few minutes. Yellow warnings are fine as long as it does
not stop with a red error.

---

## 2. Run it (every time)

```
npm run dev
```
Open the printed URL (e.g. `http://localhost:5173/`) in a browser (Chrome
recommended).

- Success when you see the **New file / Layers / CP list / Preferences** tabs at
  the top left.
- **To stop**: press `Ctrl` + `C` in the terminal.

---

## 3. Try it with sample data first

1. Click the **New file** tab (top left)
2. Press **Load sample data**
3. A molecule and coloured CP markers appear

---

## 4. Load your own data

1. Open the **New file** tab
2. Drag & drop the four files (`mol.pdb` / `CPs.pdb` / `paths.pdb` / `CPprop.txt`),
   or use **Choose folder**
3. The panel reports what loaded (atom count, CP count, etc.)

> Files are detected by name: CP coordinates must contain `cps`, paths must
> contain `path` (Multiwfn's default names work). The order of points in
> `CPs.pdb` must match the CP numbering.

---

## 5. Screen overview

- **Left**: the 3D viewer. Tabs top-left, toolbar at the bottom, legend bottom-right.
- **Right**: the sidebar — clicked-CP info, selected CPs, and CP groups.

---

## 6. Mouse controls

| Action | Result |
|---|---|
| Left-drag | Rotate |
| Middle-button drag | Pan |
| Wheel | Zoom |
| Left-click a CP | Highlight it and show its numbers on the right |
| Double-click a CP | Select / fix it (double-click again to clear) |
| `Esc` | Exit select / measure mode |

---

## 7. Reading a CP's numbers

Left-click a CP to show, on the right: Type, Connection, Position, ρ(r), G(r),
K(r), V(r), H(r), ∇²ρ(r), and **|V(r)|/G(r)** (colour-coded by bond character).

---

## 8. Finding a specific CP (CP list tab)

1. Open the **CP list** tab
2. Filter by **kind** (e.g. BCP only)
3. **Sort** by ρ(r), |V|/G, etc.
4. **Click a row** to fly the camera to that CP

---

## 9. Colour-coding by interaction (CP groups)

1. In the sidebar **CP groups**, type a name and **Create** (e.g. "π–π interaction")
2. Set it as the **target**
3. **Double-click** CPs to add them to that group (double-click again to remove)
4. Give each group its own **colour / size / shape**
5. Set the target back to "(Selection only / no group)" for a normal selection

Groups are saved in the browser and restored next time.

**Bulk assignment by range**: at the bottom of the **CP list** tab you can, for
example, add every CP with |V|/G between 0 and 1 to a group at once.

---

## 10. Exporting results

From "Selected CPs" in the sidebar:
- **Download CSV** (includes a group column)
- **Show HTML table** (opens in a new tab)

The export covers selected CPs plus every grouped CP.

---

## 11. Making figures / framing the view (bottom toolbar)

- **Reset**: restore the initial view
- **View…**: jump to front / top / etc.
- **Measure**: click two atoms or CPs to show the distance (Å); `Esc` to stop
- **PNG** / **Transparent PNG**: save an image (transparent for overlays)
- **Legend**: toggle the legend (hidden kinds in Layers are excluded)

---

## 12. Appearance (Preferences tab)

- Background colour, **projection** (perspective / orthographic), **atom colour scheme**
- Material (global + per target: molecule / NCP / BCP / RCP / CCP)
- Atom / bond / CP sizes, path colour & opacity
- Single-click vs double-click appearance; per-kind CP colour / size / shape;
  per-element colour & radius

**Layers** tab: visibility toggles, always-on CP-number labels (per kind), and
the energy-density unit (a.u. ↔ kcal/mol).

### If it looks dark, or depth is unclear
**Preferences → Lighting**. "Headlight follows camera" (on by default) keeps the
visible face lit as you rotate. Turning on **Fog** fades distant parts into the
background for depth.

---

## 13. NCI iso-surface (func1.cub / func2.cub)

1. In the **Layers** tab under "NCI iso-surface", choose **func1.cub** (sign(λ₂)ρ)
   and **func2.cub** (RDG)
2. Press **Build / update iso-surface**
3. The surface appears, coloured blue (attractive) → green (vdW) → red (repulsive)

- Building runs in the background (a few seconds). If heavy, set Resolution to 3.
- Visibility and opacity apply live; s / colour / resolution apply on rebuild.

---

## 14. RDG scatter plot (output.txt)

1. Choose a split or scatter-only layout (top-centre buttons)
2. In the RDG panel, **Load output.txt**
3. The scatter of sign(λ₂)ρ (x) vs RDG (y) appears, coloured by interaction type

- Large files are handled in the background (out-of-range points dropped, dense
  data sub-sampled).
- Use **⚙ Settings** for axes / colour / point size / max points, **📷 PNG** to save.

> You can view the 3D structure and the scatter side by side; drag the divider
> to change the ratio.

---

## 15. Fine-tuning image export (Rendering tab)

1. Choose **resolution** (1x/2x/4x), **background** (opaque/transparent) and
   whether to include **fog**
2. **Generate preview** (transparency shown as a checkerboard)
3. **Download** when satisfied

---

## 16. Saving your work (session)

"Save session" in the **New file** tab writes all data, settings and groups to a
single `.json`. "Load session" restores it (also handy for moving to another PC).

---

## 17. Running Multiwfn from the app (desktop / Windows)

The **desktop (Electron) build on Windows** can run Multiwfn for you: pick a
`.fchk`, run AIM or NCI/RDG, and the results load automatically. This needs a
local Multiwfn install (developed and tested with **Multiwfn 3.8 (dev)**).

1. Open the **New file** tab → **Multiwfn integration** section.
2. **Multiwfn folder** → *Choose* and select the folder that contains
   `Multiwfn.exe` (e.g. `...\Multiwfn_3.8_dev_bin_Win64`). The path is remembered.
3. **.fchk file** → *Choose* your Gaussian `.fchk`. (It is copied into the
   Multiwfn folder before running, so you do not need to place it there yourself.)
4. **Run AIM analysis** → produces and auto-loads `CPprop.txt`, `CPs.pdb`,
   `mol.pdb`, `paths.pdb`.
5. **Run NCI/RDG** (choose grid quality Low / Medium / High) → produces and
   auto-loads `output.txt`, `func1.cub`, `func2.cub`. Then use
   *Layers → Build iso-surface* to show the NCI surface.
6. **Run IGMH** — see the IGMH section just below.
7. The Multiwfn output is shown live in the log box; a status line reports
   success or failure.

**Saving the produced files**: set a **Save folder** and either tick
*Auto-copy after a run* or press *Copy produced files to the save folder*.

Notes:
- You do **not** need to edit `AIM.bat` — the required key sequence is built in.
- High grid quality takes longer; Medium is a good default.
- Other Multiwfn versions may use different menus/keys, so success is not
  guaranteed outside 3.8 (dev).
- This feature is desktop-only (the browser version cannot launch programs).

> **Already have the output files?** You do not need the desktop build to view
> them: in the **New file** tab, drag & drop the whole set (AIM, NCI and/or IGMH
> files, including `atmdg.txt` / `IBSIW.txt` / `atmdg.pdb`). The loaded-file
> status is grouped by analysis type (AIM / NCI / IGMH) so you can see what is in.

---

## 18. IGMH analysis (desktop / Windows)

IGMH describes the non-covalent interaction between **two fragments**. Run it
from the **New file** tab → **IGMH analysis** section:

1. Enter **Fragment 1** and **Fragment 2** as atom indices in Multiwfn format
   (e.g. `1-79,140-163,204,205` and `80-139,164-203`).
2. Choose the **IGMH grid quality** (Low / Medium / High) — this is the grid for
   the δg iso-surface cubes.
3. Choose the **Contribution grid** (Medium / High / Ultrafine / Perfect,
   default Medium) — this is the integration grid for the per-atom / per-pair
   contribution (Multiwfn option 6). Medium is accurate enough for IGMH.
4. Press **Run IGMH**. It produces and loads:
   - the scatter (`output.txt`) and the cubes `dg_inter.cub`, `dg_intra.cub`,
     `dg.cub`, `sl2r.cub`;
   - the contribution files `atmdg.txt`, `IBSIW.txt`, `atmdg.pdb`.

### Show the IGMH iso-surface (Layers tab → "IGMH iso-surface")

1. Choose the **surface quantity** (δg_inter = inter-fragment, default; δg_intra;
   or δg) — this picks which δg cube is used as the surface.
2. Set the **δg iso-value**, colour scale, opacity and resolution.
3. Press **Build / update IGMH iso-surface**. The surface is coloured by
   sign(λ₂)ρ (`sl2r.cub`), blue → green → red, like the NCI surface.

> NCI and IGMH share one surface slot, so building one replaces the other on
> screen. The clip-to-spheres region (NCI section) applies to both.

---

## 19. Non-covalent contribution (Layers tab)

After an IGMH run (or after dropping `atmdg.txt` / `IBSIW.txt`), two panels in
the **Layers** tab quantify the interaction.

### Contribution tables

- Under **"IGMH non-covalent contribution"**, pick the **index** (δg from
  `atmdg.txt`, the default, or IBSIW from `IBSIW.txt`) and how many **top** rows
  to show.
- You get ranked **per-atom** contributions for each fragment and the top
  **atomic pairs**, each with its percentage. **Save full data as CSV** exports
  every row (not just the top ones).

### Contribution by interaction type (π–π, CH–π, …)

This breaks the fragment–fragment interaction into chemically meaningful types,
by re-summing Multiwfn's pair δg values (no extra approximation):

1. **Define atom sites.** Enter a **site name** and its **atom indices**
   (e.g. `RingA = 42-60`, `RingB = 80-100`, `CH-donor = 14,15`), then **Add site**.
   Use the atom-number overlay (next section) and the per-atom tables to decide
   which atoms belong where.
2. **Register interaction types.** Give a **type name** (e.g. `π–π`), choose
   **Site A** and **Site B**, then **Add interaction type**. Example:
   `π–π = RingA × RingB`, `CH–π = CH-donor × RingB`.
3. The results table shows each type's **Σδg** and its **share (%)** of the total
   inter-fragment interaction, plus the number of atomic pairs it covers.
   **Save type contributions as CSV** to export.

> The share is computed against Multiwfn's reported "Sum of all atomic pair δg"
> when available. A type where A and B overlap counts each qualifying pair once.

---

## 20. Colour atoms by δg, and show atom numbers

- **Layers → "Colour atoms by δg contribution"**: tick it to colour the molecule
  by each atom's δg contribution, read from `atmdg.pdb` (or `atmdg.txt` if no
  PDB). Pale grey → orange → red. Use **Auto** or type a colour-scale **max**.
- **Layers → "Overlay atom numbers"**: draws each atom's index (the Multiwfn
  atom number = `mol.pdb` / `atmdg.pdb` serial) on the structure — handy when
  defining interaction-type sites above.
- **CP groups panel → "Show grouped CPs"**: a single checkbox to hide or show all
  grouped CPs at once, independent of the per-kind Layers toggles.

---

## 21. Troubleshooting

- **Black screen** — no files loaded yet; load data or the sample.
- **`npm` not working (Windows)** — see the execution-policy note in 1-2.
- **Red error in the terminal** — copy the exact message when asking for help.
- **Clicking a CP shows nothing** — `CPprop.txt` may not be loaded, or the
  `CPs.pdb` order may not match the CP numbering.
