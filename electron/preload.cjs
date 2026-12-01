// Preload runs in an isolated context. We expose nothing privileged: the
// renderer reads files through the standard browser File API (file input and
// drag-and-drop), which works unchanged inside Electron. Kept as a hook point
// for future native features (e.g. an OS "open file" dialog).
const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("supramolyze", {
  isElectron: true,
  platform: process.platform,
});
