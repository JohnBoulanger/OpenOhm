import { ipcMain, nativeTheme } from "electron";
import type { Gadget } from "../../gadget/gadget";
import { library, plugSizes } from "../../gadget/parts";
import { drawGadget } from "./draw";

export function offerDrawing() {
  ipcMain.handle("draw-gadget", (_, gadget: Gadget) => drawGadget(gadget, library, plugSizes));
  ipcMain.handle("set-lights", (_, lights: "on" | "off") => {
    nativeTheme.themeSource = lights === "off" ? "dark" : "light";
  });
}
