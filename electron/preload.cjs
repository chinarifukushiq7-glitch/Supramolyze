// Preload runs in an isolated context. We expose nothing privileged: the
// renderer reads files through the standard browser File API (file input and
// drag-and-drop), which works unchanged inside Electron. Kept as a hook point
// for future native features (e.g. an OS "open file" dialog).
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("supramolyze", {
  isElectron: true,
  platform: process.platform,
  // Subscribe to Edit-menu Undo/Redo coming from the native menu.
  onEdit: (cb) => {
    ipcRenderer.on("app-edit", (_e, action) => cb(action));
  },
});
