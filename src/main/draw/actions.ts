import { once } from "node:events";
import { ipcMain, nativeTheme } from "electron";
import type { Gadget } from "../../gadget/gadget";
import type { drawGadget } from "./draw";
import startWorker from "./worker?nodeWorker";

export function offerDrawing() {
  ipcMain.handle("draw-gadget", async (_, gadget: Gadget) => {
    const answer = await once(startWorker({ workerData: gadget }), "message");
    return answer[0] as Awaited<ReturnType<typeof drawGadget>>;
  });
  ipcMain.handle("set-lights", (_, lights: "on" | "off") => {
    nativeTheme.themeSource = lights === "off" ? "dark" : "light";
  });
}
