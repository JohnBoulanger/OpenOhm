import { contextBridge, ipcRenderer } from "electron";
import type { Gadget } from "../gadget/gadget";
import type { Drawer } from "../gadget/shoppingList";
import type { Choice } from "../main/ai/choice";
import type { Claude } from "../main/ai/claude";
import type { DesignEnd, Stage as DesignStage } from "../main/design/design";
import type { Drawing } from "../main/draw/draw";
import type { OpenedGadget } from "../main/gadgets/actions";
import type { SavedGadget } from "../main/gadgets/library";
import type { Swaps } from "../main/parts/swap";

export type { Claude, DesignEnd, DesignStage, Drawing, OpenedGadget, SavedGadget, Swaps };

const actions = {
  savedAI: () => ipcRenderer.invoke("saved-ai") as Promise<Choice | "first-time">,
  lookForClaude: () => ipcRenderer.invoke("look-for-claude") as Promise<Claude>,
  plugInClaude: () => ipcRenderer.invoke("plug-in-claude") as Promise<Claude>,
  lookAround: () => ipcRenderer.invoke("look-around") as Promise<void>,
  getClaudeCode: () => ipcRenderer.invoke("get-claude-code") as Promise<void>,
  savedGadgets: () => ipcRenderer.invoke("saved-gadgets") as Promise<SavedGadget[]>,
  openGadget: (id: string) => ipcRenderer.invoke("open-gadget", id) as Promise<OpenedGadget>,
  designGadget: (request: string) =>
    ipcRenderer.invoke("design-gadget", request) as Promise<DesignEnd>,
  stopDesign: () => ipcRenderer.invoke("stop-design") as Promise<void>,
  onDesigning: (tell: (stage: DesignStage) => void) => {
    const hear = (_: unknown, stage: DesignStage) => tell(stage);
    ipcRenderer.on("designing", hear);
    return () => void ipcRenderer.off("designing", hear);
  },
  drawGadget: (gadget: Gadget) =>
    ipcRenderer.invoke("draw-gadget", gadget) as Promise<Drawing | { problems: string[] }>,
  setLights: (lights: "on" | "off") => ipcRenderer.invoke("set-lights", lights) as Promise<void>,
  drawer: () => ipcRenderer.invoke("drawer") as Promise<Drawer>,
  putInDrawer: (part: string, count: number) =>
    ipcRenderer.invoke("put-in-drawer", part, count) as Promise<Drawer>,
  swaps: (gadget: Gadget) => ipcRenderer.invoke("swaps", gadget) as Promise<Swaps>,
  swapPart: (id: string, from: string, to: string) =>
    ipcRenderer.invoke("swap-part", id, from, to) as Promise<Gadget | undefined>,
};

declare global {
  interface Window {
    openohm: typeof actions;
  }
}

contextBridge.exposeInMainWorld("openohm", actions);
