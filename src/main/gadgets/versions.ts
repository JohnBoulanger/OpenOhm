import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { gadgetFile, openGadget } from "../../gadget/gadget";
import {
  isSame,
  isSameFiles,
  readFiles,
  replaceFile,
  replaceFiles,
  writeFiles,
  type Files,
} from "./files";

const number = z.int().positive();

const historySchema = z.strictObject({
  format: z.literal(1),
  version: number,
  versions: z.array(z.strictObject({ number, says: z.string(), saved: z.iso.datetime() })),
  undo: z.array(number),
  redo: z.array(number),
  replacing: number.optional(),
});

type History = z.infer<typeof historySchema>;

const versionFolder = (folder: string, version: number) =>
  join(folder, "versions", String(version));
const historyFile = (folder: string) => join(folder, "versions", "history.json");
const waitingFile = (folder: string) => join(folder, "versions", "waiting");

function readHistory(folder: string) {
  if (!existsSync(historyFile(folder))) return undefined;
  return historySchema.parse(JSON.parse(readFileSync(historyFile(folder), "utf8")));
}

const writeHistory = (folder: string, history: History) =>
  replaceFile(historyFile(folder), JSON.stringify(history, null, 2), waitingFile(folder));

function addVersion(
  folder: string,
  history: History | undefined,
  files: Files,
  says: string,
): History {
  const added = {
    number: (history?.versions.at(-1)?.number ?? 0) + 1,
    says,
    saved: new Date().toISOString(),
  };
  const kept = versionFolder(folder, added.number);
  rmSync(kept, { recursive: true, force: true, maxRetries: 5 });
  mkdirSync(kept, { recursive: true });
  writeFiles(kept, files);
  return {
    format: 1,
    version: added.number,
    versions: [...(history?.versions ?? []), added],
    undo: history ? [...history.undo, history.version] : [],
    redo: [],
  };
}

function show(folder: string, history: History, replacing: number) {
  const kept = versionFolder(folder, history.version);
  if (!existsSync(kept)) throw new Error(`The folder "${kept}" is missing.`);
  writeHistory(folder, { ...history, replacing });
  replaceFiles(folder, readFiles(kept), waitingFile(folder));
  writeHistory(folder, history);
  return history;
}

function catchUp(folder: string) {
  const history = readHistory(folder);
  const files = readFiles(folder);

  const keep = (says: string) => {
    const next = addVersion(folder, history, files, says);
    writeHistory(folder, next);
    return next;
  };
  if (!history) {
    if (!files["gadget.json"]) throw new Error(`There is no gadget in "${folder}".`);
    return keep("First version");
  }

  const { replacing, ...settled } = history;
  const shown = readFiles(versionFolder(folder, history.version));
  if (replacing === undefined)
    return isSameFiles(files, shown) ? history : keep("Changed outside OpenOhm");

  const replaced = readFiles(versionFolder(folder, replacing));
  const changedOutside = Object.entries(files).some(
    ([path, bytes]) => !isSame(bytes, shown[path]) && !isSame(bytes, replaced[path]),
  );
  return changedOutside ? keep("Changed outside OpenOhm") : show(folder, settled, replacing);
}

const checked = (files: Files) =>
  openGadget(
    Object.fromEntries(
      Object.entries(files).map(([path, bytes]) => [path, Buffer.from(bytes).toString("utf8")]),
    ),
  );

function describe(folder: string, { version, versions, undo, redo }: History) {
  const files = readFiles(folder);
  return {
    ...checked(files),
    files,
    version,
    versions,
    canUndo: undo.length > 0,
    canRedo: redo.length > 0,
  };
}

export function check(files: Files) {
  const strange = Object.keys(files).filter((path) => !gadgetFile.test(path));
  if (strange.length > 0) throw new Error(`These don't belong in a gadget: ${strange.join(", ")}`);
  const opened = checked(files);
  if ("problems" in opened) throw new Error(opened.problems.join("\n"));
  return opened.gadget;
}

export const openSaved = (folder: string) => describe(folder, catchUp(folder));

export function save(folder: string, files: Files, says: string) {
  check(files);
  const history = catchUp(folder);
  if (isSameFiles(files, readFiles(folder))) return describe(folder, history);
  const next = addVersion(folder, history, files, says);
  return describe(folder, show(folder, next, history.version));
}

export function undo(folder: string) {
  const history = catchUp(folder);
  const version = history.undo.at(-1);
  if (version === undefined) return describe(folder, history);
  const next = {
    ...history,
    version,
    undo: history.undo.slice(0, -1),
    redo: [...history.redo, history.version],
  };
  return describe(folder, show(folder, next, history.version));
}

export function redo(folder: string) {
  const history = catchUp(folder);
  const version = history.redo.at(-1);
  if (version === undefined) return describe(folder, history);
  const next = {
    ...history,
    version,
    undo: [...history.undo, history.version],
    redo: history.redo.slice(0, -1),
  };
  return describe(folder, show(folder, next, history.version));
}

export function goToVersion(folder: string, version: number) {
  const history = catchUp(folder);
  if (!history.versions.some((kept) => kept.number === version))
    throw new Error(`There is no version ${version}.`);
  if (version === history.version) return describe(folder, history);
  const next = { ...history, version, undo: [...history.undo, history.version], redo: [] };
  return describe(folder, show(folder, next, history.version));
}
