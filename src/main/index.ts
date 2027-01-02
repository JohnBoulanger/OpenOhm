import { join } from "node:path";
import { app, BrowserWindow } from "electron";
import icon from "../../resources/icon.png?asset";
import windowsIcon from "../../resources/icon.ico?asset";
import { offerAI } from "./ai/actions";
import { offerDesign } from "./design/actions";
import { offerDrawing } from "./draw/actions";
import { offerGadgets } from "./gadgets/actions";
import { offerParts } from "./parts/actions";

function openWindow() {
  const window = new BrowserWindow({
    title: "OpenOhm",
    icon: process.platform === "win32" ? windowsIcon : icon,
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
    webPreferences: { sandbox: true, preload: join(import.meta.dirname, "../preload/index.cjs") },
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

app.on("second-instance", () => {
  const [window] = BrowserWindow.getAllWindows();
  if (window?.isMinimized()) window.restore();
  window?.focus();
});

if (app.requestSingleInstanceLock())
  void app.whenReady().then(() => {
    if (!app.isPackaged) app.dock?.setIcon(icon);
    offerAI();
    offerGadgets();
    offerDesign();
    offerDrawing();
    offerParts();
    return openWindow();
  });
else app.quit();
