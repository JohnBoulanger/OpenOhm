import { contextBridge, ipcRenderer } from "electron";
import type { Choice } from "../main/ai/choice";
import type { Claude } from "../main/ai/claude";
import type { OpenedGadget } from "../main/gadgets/actions";
import type { SavedGadget } from "../main/gadgets/library";

export type { Claude, OpenedGadget, SavedGadget };

const actions = {
  savedAI: () => ipcRenderer.invoke("saved-ai") as Promise<Choice | "first-time">,
  lookForClaude: () => ipcRenderer.invoke("look-for-claude") as Promise<Claude>,
  plugInClaude: () => ipcRenderer.invoke("plug-in-claude") as Promise<Claude>,
  lookAround: () => ipcRenderer.invoke("look-around") as Promise<void>,
  getClaudeCode: () => ipcRenderer.invoke("get-claude-code") as Promise<void>,
  savedGadgets: () => ipcRenderer.invoke("saved-gadgets") as Promise<SavedGadget[]>,
  openGadget: (id: string) => ipcRenderer.invoke("open-gadget", id) as Promise<OpenedGadget>,
};

declare global {
  interface Window {
    openohm: typeof actions;
  }
}

contextBridge.exposeInMainWorld("openohm", actions);
