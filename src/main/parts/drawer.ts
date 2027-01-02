import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { Drawer } from "../../gadget/shoppingList";
import { replaceFile } from "../gadgets/files";

const drawer = z.strictObject({
  format: z.literal(1),
  parts: z.record(z.string(), z.int().positive()),
});

const file = (folder: string) => join(folder, "drawer.json");

export function readDrawer(folder: string): Drawer {
  let text: string;
  try {
    text = readFileSync(file(folder), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
  return drawer.parse(JSON.parse(text)).parts;
}

export function putInDrawer(folder: string, part: string, count: number): Drawer {
  const parts = { ...readDrawer(folder), [part]: count };
  if (count === 0) delete parts[part];
  const saved = JSON.stringify(drawer.parse({ format: 1, parts }), null, 2);
  replaceFile(file(folder), saved, `${file(folder)}.new`);
  return parts;
}
