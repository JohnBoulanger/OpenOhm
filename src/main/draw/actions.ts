import { once } from "node:events";
import { ipcMain, nativeTheme } from "electron";
import type { Gadget } from "../../gadget/gadget";
import type { drawGadget } from "./draw";
import startWorker from "./worker?nodeWorker";

export function offerDrawing() {
  ipcMain.handle("draw-gadget", async (_, gadget: Gadget) => {
    const [drawn] = await once(startWorker({ workerData: gadget }), "message");
    return drawn as Awaited<ReturnType<typeof drawGadget>>;
  });
  ipcMain.handle("set-lights", (_, lights: "on" | "off") => {
    nativeTheme.themeSource = lights === "off" ? "dark" : "light";
  });
}
