import { join } from "node:path";
import { app, BrowserWindow } from "electron";

function openWindow() {
  const window = new BrowserWindow({
    title: "OpenOhm",
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 760,
    useContentSize: true,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === "darwin" && {
      titleBarStyle: "hiddenInset",
      titleBarOverlay: true,
    }),
    webPreferences: { sandbox: true },
  });

  window.once("ready-to-show", () => window.show());
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());

  const devServer = process.env.ELECTRON_RENDERER_URL;
  if (devServer && !app.isPackaged) return window.loadURL(devServer);
  return window.loadFile(join(import.meta.dirname, "../renderer/index.html"));
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) void openWindow();
});

void app.whenReady().then(openWindow);
