import { contextBridge, ipcRenderer } from "electron";
import type { Choice } from "../main/ai/choice";
import type { Claude } from "../main/ai/claude";

export type { Claude };

const actions = {
  savedAI: () => ipcRenderer.invoke("saved-ai") as Promise<Choice | "first-time">,
  lookForClaude: () => ipcRenderer.invoke("look-for-claude") as Promise<Claude>,
  plugInClaude: () => ipcRenderer.invoke("plug-in-claude") as Promise<Claude>,
  lookAround: () => ipcRenderer.invoke("look-around") as Promise<void>,
  getClaudeCode: () => ipcRenderer.invoke("get-claude-code") as Promise<void>,
};

declare global {
  interface Window {
    openohm: typeof actions;
  }
}

contextBridge.exposeInMainWorld("openohm", actions);
