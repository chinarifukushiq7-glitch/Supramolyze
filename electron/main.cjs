// Electron main process (CommonJS for broad electron compatibility).
const { app, BrowserWindow, Menu, shell } = require("electron");
const path = require("node:path");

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

app.whenReady().then(() => {
  buildMenu();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
