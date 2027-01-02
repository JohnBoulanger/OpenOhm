import { app, ipcMain } from "electron";
import type { Gadget } from "../../gadget/gadget";
import { library } from "../../gadget/parts";
import { checkInBackground } from "../case/background";
import { folderOf } from "../gadgets/actions";
import { isSameFiles } from "../gadgets/files";
import { openSaved, save } from "../gadgets/versions";
import { putInDrawer, readDrawer } from "./drawer";
import { swap, swapsFor } from "./swap";

async function swapPart(id: string, from: string, to: string) {
  const folder = folderOf(id);
  const opened = openSaved(folder);
  if ("problems" in opened) return undefined;
  const swapped = await swap(opened.gadget, from, to, library, checkInBackground);
  if (!swapped || !isSameFiles(openSaved(folder).files, opened.files)) return undefined;
  const text = `${JSON.stringify(swapped, null, 2)}\n`;
  save(
    folder,
    { ...opened.files, "gadget.json": Buffer.from(text) },
    `Swapped the ${library[from]!.name} for the ${library[to]!.name}`,
  );
  return swapped;
}

export function offerParts() {
  const folder = app.getPath("userData");

  ipcMain.handle("drawer", () => readDrawer(folder));
  ipcMain.handle("put-in-drawer", (_, part: string, count: number) =>
    putInDrawer(folder, part, count),
  );
  ipcMain.handle("swaps", (_, gadget: Gadget) => swapsFor(gadget, library, checkInBackground));
  ipcMain.handle("swap-part", (_, id: string, from: string, to: string) => swapPart(id, from, to));
}
