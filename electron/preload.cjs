// Preload runs in an isolated context and exposes a small, explicit API.
// The renderer reads files through the standard browser File API; the extra
// methods below enable the optional Multiwfn integration (desktop only).
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("supramolyze", {
  isElectron: true,
  platform: process.platform,

  // Edit-menu Undo/Redo coming from the native menu.
  onEdit: (cb) => {
    ipcRenderer.on("app-edit", (_e, action) => cb(action));
  },

  // --- Multiwfn integration (desktop only) ---
  // Pick the Multiwfn directory via a native folder dialog.
  pickMultiwfnDir: () => ipcRenderer.invoke("mw:pick-dir"),
  // Pick a .fchk file.
  pickFchk: () => ipcRenderer.invoke("mw:pick-fchk"),
  // Run AIM analysis. opts: { mwDir, fchkPath }
  runAIM: (opts) => ipcRenderer.invoke("mw:run-aim", opts),
  // Run NCI/RDG analysis. opts: { mwDir, fchkPath, grid: 1|2|3 }
  runNCI: (opts) => ipcRenderer.invoke("mw:run-nci", opts),
  // Run IGMH analysis.
  // opts: { mwDir, fchkPath, grid, contribGrid: 1|2|3|4, fragments: string[] }
  runIGMH: (opts) => ipcRenderer.invoke("mw:run-igmh", opts),
  // Read a produced output file back as text. opts: { mwDir, name }
  readOutput: (opts) => ipcRenderer.invoke("mw:read-output", opts),
  // Pick a destination folder to save outputs into.
  pickSaveDir: () => ipcRenderer.invoke("mw:pick-savedir"),
  // Copy produced output files from mwDir to destDir. opts: { mwDir, destDir, names }
  saveOutputs: (opts) => ipcRenderer.invoke("mw:save-outputs", opts),
  // Subscribe to live log lines from a running Multiwfn process.
  onMwLog: (cb) => {
    ipcRenderer.on("mw:log", (_e, line) => cb(line));
  },
});
