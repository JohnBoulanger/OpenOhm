import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { basename, join } from "node:path";
import { z } from "zod";
import { move, writeFiles, type Files } from "./files";
import { check, openSaved } from "./versions";

const deletedFolder = "Deleted gadgets";
const unfinished = ".unfinished-";
const daysKept = 30;
const day = 24 * 60 * 60 * 1000;

// Windows can't use these names or signs for a folder: https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file#naming-conventions
const refusedSigns = /[<>:"/\\|?*\p{Cc}]/gu;
const refusedNames = /^(con|prn|aux|nul|com[\d¹²³]|lpt[\d¹²³])(\.|$)/i;

function folderName(name: string) {
  const plain = [...name.replace(refusedSigns, " ").replace(/\s+/g, " ")]
    .slice(0, 40)
    .join("")
    .replace(/^[. ]+|[. ]+$/g, "");
  return !plain || refusedNames.test(plain) ? `Gadget ${plain}`.trim() : plain;
}

function freeFolder(library: string, name: string) {
  for (let count = 1; ; count++) {
    const tried = count === 1 ? name : `${name} ${count}`;
    const isTaken =
      tried.toLowerCase() === deletedFolder.toLowerCase() || existsSync(join(library, tried));
    if (!isTaken) return join(library, tried);
  }
}

export function createGadget(library: string, files: Files) {
  const { name } = check(files);
  mkdirSync(library, { recursive: true });
  const started = mkdtempSync(join(library, unfinished));
  writeFiles(started, files);
  openSaved(started);
  const folder = freeFolder(library, folderName(name));
  move(started, folder);
  return folder;
}

function savedName(folder: string) {
  try {
    const text = readFileSync(join(folder, "gadget.json"), "utf8");
    return z.object({ name: z.string().trim().min(1) }).parse(JSON.parse(text)).name;
  } catch {
    return basename(folder);
  }
}

export type SavedGadget = { id: string; name: string };

export function savedGadgets(library: string): SavedGadget[] {
  if (!existsSync(library)) return [];
  return readdirSync(library)
    .filter((entry) => entry !== deletedFolder && !entry.startsWith(unfinished))
    .flatMap((id) => {
      const saved = statSync(join(library, id, "gadget.json"), { throwIfNoEntry: false });
      return saved?.isFile()
        ? [{ id, name: savedName(join(library, id)), changed: saved.mtimeMs }]
        : [];
    })
    .sort((one, other) => other.changed - one.changed)
    .map(({ id, name }) => ({ id, name }));
}

export function deleteGadget(library: string, folder: string) {
  mkdirSync(join(library, deletedFolder), { recursive: true });
  const when = new Date().toISOString().slice(0, 19).replaceAll(":", ".");
  const deleted = freeFolder(join(library, deletedFolder), `${when} ${basename(folder)}`);
  move(folder, deleted);
  return deleted;
}

export function deletedGadgets(library: string) {
  if (!existsSync(join(library, deletedFolder))) return [];
  return readdirSync(join(library, deletedFolder)).flatMap((entry) => {
    const [, date, hours, minutes, seconds, name] =
      /^(\d{4}-\d\d-\d\d)T(\d\d)\.(\d\d)\.(\d\d) (.+)$/.exec(entry) ?? [];
    if (!name) return [];
    const deleted = Date.parse(`${date}T${hours}:${minutes}:${seconds}Z`);
    const folder = join(library, deletedFolder, entry);
    return [{ folder, name, keptUntil: new Date(deleted + daysKept * day) }];
  });
}

export function bringBack(library: string, deletedGadget: string) {
  const found = deletedGadgets(library).find(({ folder }) => folder === deletedGadget);
  if (!found) throw new Error(`"${deletedGadget}" isn't a deleted gadget.`);
  const folder = freeFolder(library, found.name);
  move(found.folder, folder);
  return folder;
}

export function clearOld(library: string) {
  const old = deletedGadgets(library)
    .filter(({ keptUntil }) => keptUntil.getTime() < Date.now())
    .map(({ folder }) => folder);
  const leftOver = existsSync(library)
    ? readdirSync(library)
        .filter((entry) => entry.startsWith(unfinished))
        .map((entry) => join(library, entry))
    : [];
  for (const folder of [...old, ...leftOver])
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
}
