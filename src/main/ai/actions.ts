import { app, ipcMain, shell } from "electron";
import { readChoice, saveChoice } from "./choice";
import { lookForClaude } from "./claude";

export function offerAI() {
  const folder = app.getPath("userData");

  ipcMain.handle("saved-ai", () => readChoice(folder));
  ipcMain.handle("look-for-claude", lookForClaude);
  ipcMain.handle("plug-in-claude", async () => {
    const claude = await lookForClaude();
    if (claude === "ready") saveChoice(folder, "claude");
    return claude;
  });
  ipcMain.handle("look-around", () => saveChoice(folder, "none"));
  ipcMain.handle("get-claude-code", () =>
    shell.openExternal("https://code.claude.com/docs/en/terminal-guide"),
  );
}
