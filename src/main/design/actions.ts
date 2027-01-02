import { ipcMain } from "electron";
import { library, plugSizes } from "../../gadget/parts";
import { sendToClaude } from "../ai/claude";
import { checkInBackground } from "../case/background";
import { saveNewGadget } from "../gadgets/actions";
import { designGadget, type DesignEnd } from "./design";

export function offerDesign() {
  let current: AbortController | undefined;

  ipcMain.handle("stop-design", () => current?.abort());
  ipcMain.handle("design-gadget", async ({ sender }, request: string): Promise<DesignEnd> => {
    current?.abort();
    const stop = new AbortController();
    current = stop;
    const close = () => stop.abort();
    sender.once("destroyed", close);
    try {
      const designed = await designGadget(request, {
        send: sendToClaude,
        library,
        plugSizes,
        everyProblem: checkInBackground,
        tell: (stage) => stop.signal.aborted || sender.send("designing", stage),
        stop: stop.signal,
      });
      if (!("gadget" in designed)) return designed;
      return { id: saveNewGadget(designed.gadget), says: designed.says };
    } catch (error) {
      return stop.signal.aborted ? { cancelled: true } : { broke: String(error) };
    } finally {
      if (!sender.isDestroyed()) sender.off("destroyed", close);
    }
  });
}
