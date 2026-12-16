// Electron main process (CommonJS for broad electron compatibility).
const { app, BrowserWindow, Menu, shell, ipcMain, dialog } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");

const isDev = !app.isPackaged && process.env.ELECTRON_START_URL;

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    backgroundColor: "#15151a",
    title: "Supramolyze",
    webPreferences: {
      // Security: no Node in the renderer; isolate context.
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.cjs"),
    },
  });

  if (isDev) {
    // Dev: load the Vite dev server (set ELECTRON_START_URL when running).
    win.loadURL(process.env.ELECTRON_START_URL);
    win.webContents.openDevTools({ mode: "detach" });
  } else {
    // Production: load the built files.
    win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }

  // Open external links in the user's browser, not inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http")) {
      shell.openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" }; // allow blob:/data: (HTML export, images)
  });
}

// Minimal application menu (keeps standard shortcuts: copy, quit, reload, zoom).
function buildMenu() {
  const isMac = process.platform === "darwin";
  // Edit menu holds ONLY Undo/Redo; these send an event to the renderer so the
  // app can undo/redo its own Preferences/Layers settings history.
  const sendEdit = (action) => {
    const win = BrowserWindow.getFocusedWindow();
    if (win) win.webContents.send("app-edit", action);
  };

  const template = [
    ...(isMac ? [{ role: "appMenu" }] : []),
    { role: "fileMenu" },
    {
      label: "Edit",
      submenu: [
        { label: "Undo", accelerator: "CmdOrCtrl+Z", click: () => sendEdit("undo") },
        { label: "Redo", accelerator: "CmdOrCtrl+Shift+Z", click: () => sendEdit("redo") },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "forceReload" },
        { type: "separator" },
        { role: "resetZoom" },
        // Provide multiple accelerators so zoom-in works without Shift too.
        { label: "Zoom In", role: "zoomIn", accelerator: "CmdOrCtrl+=" },
        { label: "Zoom In (numpad/plus)", role: "zoomIn", accelerator: "CmdOrCtrl+Plus", visible: false, acceleratorWorksWhenHidden: true },
        { label: "Zoom Out", role: "zoomOut", accelerator: "CmdOrCtrl+-" },
        { type: "separator" },
        { role: "togglefullscreen" },
        { role: "toggleDevTools" },
      ],
    },
    { role: "windowMenu" },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ----------------------------------------------------------------- Multiwfn
// Run Multiwfn.exe with a fixed stdin key sequence and stream its stdout to
// the renderer. Windows only. The .fchk is copied into the Multiwfn folder
// first (mirrors the user's manual workflow), and outputs are produced there.

function mwLog(line) {
  const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
  if (win) win.webContents.send("mw:log", line);
}

function runMultiwfn(mwDir, args, stdinLines) {
  return new Promise((resolve) => {
    const exe = path.join(mwDir, "Multiwfn.exe");
    if (!fs.existsSync(exe)) {
      resolve({ ok: false, error: `Multiwfn.exe not found in ${mwDir}` });
      return;
    }
    let child;
    try {
      child = spawn(exe, args, { cwd: mwDir, windowsHide: true });
    } catch (e) {
      resolve({ ok: false, error: String(e) });
      return;
    }
    child.stdout.on("data", (d) => mwLog(d.toString()));
    child.stderr.on("data", (d) => mwLog(d.toString()));
    child.on("error", (e) => resolve({ ok: false, error: String(e) }));
    child.on("close", (code) => resolve({ ok: code === 0, code }));
    // Feed the key sequence (one entry per line). Append a few blank lines so a
    // final unexpected prompt reads an empty line instead of hitting EOF (which
    // Multiwfn reports as a fatal "end of file during read" error).
    child.stdin.write(stdinLines.join("\n") + "\n\n\n");
    child.stdin.end();
  });
}

function registerMultiwfnIpc() {
  ipcMain.handle("mw:pick-dir", async () => {
    const r = await dialog.showOpenDialog({ properties: ["openDirectory"] });
    return r.canceled ? null : r.filePaths[0];
  });

  ipcMain.handle("mw:pick-fchk", async () => {
    const r = await dialog.showOpenDialog({
      properties: ["openFile"],
      filters: [{ name: "Gaussian fchk", extensions: ["fchk", "fch", "FChk"] }],
    });
    return r.canceled ? null : r.filePaths[0];
  });

  // AIM: copy the fchk into mwDir, run `Multiwfn.exe <fchk>` with the AIM key
  // sequence on stdin. Produces CPprop.txt, CPs.pdb, mol.pdb, paths.pdb there.
  ipcMain.handle("mw:run-aim", async (_e, { mwDir, fchkPath }) => {
    try {
      const base = path.basename(fchkPath);
      const dest = path.join(mwDir, base);
      if (path.resolve(fchkPath) !== path.resolve(dest)) fs.copyFileSync(fchkPath, dest);
      // Same key sequence as AIM.txt, then explicit menu exits (0 -> q) so the
      // process terminates instead of waiting for more stdin (avoids the
      // "end of file during read, CONIN$" Fortran error).
      const AIM = ["2","2","3","4","5","8","-4","6","0","-5","6","0","7","-1","-10","100","2","1","mol.pdb","0","q"];
      mwLog(`\n=== AIM analysis: ${base} ===\n`);
      const r = await runMultiwfn(mwDir, [base], AIM);
      // Judge success by the produced files, not the exit code (Multiwfn may
      // exit non-zero even when the output was written correctly).
      const produced = ["CPprop.txt", "CPs.pdb", "mol.pdb", "paths.pdb"].every(
        (n) => fs.existsSync(path.join(mwDir, n)),
      );
      return produced ? { ok: true } : { ok: false, error: r.error ?? `code ${r.code}` };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  });

  // IGMH: run Multiwfn (no arg), feed fchk -> 20 -> 11 -> nFrag -> fragment
  // atom-index strings -> surface grid -> post-processing menu:
  //   2 (output.txt) -> 3 (cubes) -> 6 (evaluate contribution) -> contribGrid
  //   -> y (write atmdg.pdb) -> 0 0 q.
  // Produces output.txt, dg_inter/dg_intra/dg/sl2r.cub, atmdg.txt, IBSIW.txt,
  // atmdg.pdb.
  ipcMain.handle(
    "mw:run-igmh",
    async (_e, { mwDir, fchkPath, grid, contribGrid, fragments }) => {
      try {
        const base = path.basename(fchkPath);
        const dest = path.join(mwDir, base);
        if (path.resolve(fchkPath) !== path.resolve(dest)) fs.copyFileSync(fchkPath, dest);
        const g = grid === 1 || grid === 3 ? String(grid) : "2";
        // Contribution integration grid: 1 Medium (default) .. 4 Perfect.
        const cg = [1, 2, 3, 4].includes(contribGrid) ? String(contribGrid) : "1";
        const frags = (fragments || []).map((f) => String(f).trim()).filter(Boolean);
        if (frags.length < 2) return { ok: false, error: "need at least 2 fragments" };
        const IGMH = [
          base, "20", "11", String(frags.length), ...frags,
          g, "2", "3", "6", cg, "y", "0", "0", "q",
        ];
        mwLog(
          `\n=== IGMH analysis (surface grid ${g}, contribution grid ${cg}, ` +
            `${frags.length} fragments): ${base} ===\n`,
        );
        const r = await runMultiwfn(mwDir, [], IGMH);
        // Cubes + scatter are the hard requirement; contribution files are
        // treated as best-effort (surface still usable if 6 is unavailable).
        const produced = ["output.txt", "dg_inter.cub", "dg_intra.cub", "dg.cub", "sl2r.cub"].every(
          (n) => fs.existsSync(path.join(mwDir, n)),
        );
        return produced ? { ok: true } : { ok: false, error: r.error ?? `code ${r.code}` };
      } catch (e) {
        return { ok: false, error: String(e) };
      }
    },
  );

  // NCI/RDG: run Multiwfn (no arg), feed the fchk path then 20 -> 1 -> grid ->
  // 2 (output.txt) -> 3 (cubes) -> 0 0 q. Produces output.txt, func1/func2.cub.
  ipcMain.handle("mw:run-nci", async (_e, { mwDir, fchkPath, grid }) => {
    try {
      const base = path.basename(fchkPath);
      const dest = path.join(mwDir, base);
      if (path.resolve(fchkPath) !== path.resolve(dest)) fs.copyFileSync(fchkPath, dest);
      const g = grid === 1 || grid === 3 ? String(grid) : "2";
      const NCI = [base, "20", "1", g, "2", "3", "0", "0", "q"];
      mwLog(`\n=== NCI/RDG analysis (grid ${g}): ${base} ===\n`);
      const r = await runMultiwfn(mwDir, [], NCI);
      const produced = ["output.txt", "func1.cub", "func2.cub"].every(
        (n) => fs.existsSync(path.join(mwDir, n)),
      );
      return produced ? { ok: true } : { ok: false, error: r.error ?? `code ${r.code}` };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  });

  // Read a produced output file (text) from the Multiwfn folder.
  ipcMain.handle("mw:read-output", async (_e, { mwDir, name }) => {
    try {
      const p = path.join(mwDir, name);
      if (!fs.existsSync(p)) return { ok: false, error: `${name} not found` };
      return { ok: true, text: fs.readFileSync(p, "utf8") };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  });

  // Pick a folder to save the produced outputs into.
  ipcMain.handle("mw:pick-savedir", async () => {
    const r = await dialog.showOpenDialog({ properties: ["openDirectory", "createDirectory"] });
    return r.canceled ? null : r.filePaths[0];
  });

  // Copy produced output files from the Multiwfn folder to destDir.
  ipcMain.handle("mw:save-outputs", async (_e, { mwDir, destDir, names }) => {
    try {
      if (!destDir) return { ok: false, error: "no destination" };
      let copied = 0;
      for (const name of names) {
        const src = path.join(mwDir, name);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, path.join(destDir, name));
          copied++;
        }
      }
      return { ok: true, copied };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  });
}

app.whenReady().then(() => {
  buildMenu();
  registerMultiwfnIpc();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
