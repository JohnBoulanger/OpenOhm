import { basename, join } from "node:path";
import { app, ipcMain } from "electron";
import type { Gadget } from "../../gadget/gadget";
import type { Files } from "./files";
import { clearOld, createGadget, savedGadgets } from "./library";
import { openSaved } from "./versions";

type Opened = { gadget: Gadget; pictures: Files } | { problems: string[] };
export type OpenedGadget = { id: string } & Opened;

const libraryFolder = () =>
  process.env.OPENOHM_GADGETS ?? join(app.getPath("documents"), "OpenOhm");

export function folderOf(id: string) {
  if (!savedGadgets(libraryFolder()).some((saved) => saved.id === id))
    throw new Error(`There is no saved gadget called "${id}".`);
  return join(libraryFolder(), id);
}

export function saveNewGadget(gadget: Gadget) {
  const text = Buffer.from(JSON.stringify(gadget, null, 2));
  return basename(createGadget(libraryFolder(), { "gadget.json": text }));
}

export function offerGadgets() {
  clearOld(libraryFolder());

  ipcMain.handle("saved-gadgets", () => savedGadgets(libraryFolder()));
  ipcMain.handle("open-gadget", (_, id: string): OpenedGadget => {
    const opened = openSaved(folderOf(id));
    if ("problems" in opened) return { id, problems: opened.problems };
    const pictures = Object.entries(opened.files).filter(([path]) => path.startsWith("pictures/"));
    return { id, gadget: opened.gadget, pictures: Object.fromEntries(pictures) };
  });
}
