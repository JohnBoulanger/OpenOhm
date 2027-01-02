import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gadgetFile } from "../../gadget/gadget";

export type Files = Record<string, Uint8Array>;

export const isSame = (one: Uint8Array | undefined, other: Uint8Array | undefined) =>
  one !== undefined && other !== undefined && Buffer.compare(one, other) === 0;

export function isSameFiles(one: Files, other: Files) {
  const paths = Object.keys(one);
  return (
    paths.length === Object.keys(other).length &&
    paths.every((path) => isSame(one[path], other[path]))
  );
}

// Windows refuses to rename a file while an antivirus program looks at it: https://github.com/isaacs/node-graceful-fs#improvements-over-fs-module
const busy = new Set(["EPERM", "EACCES", "EBUSY"]);

export function move(from: string, to: string) {
  const giveUp = performance.now() + 1000;
  for (;;)
    try {
      return renameSync(from, to);
    } catch (error) {
      const { code = "" } = error as NodeJS.ErrnoException;
      if (!busy.has(code) || performance.now() > giveUp) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
}

export function writeFiles(folder: string, files: Files) {
  for (const [path, bytes] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), bytes, { flush: true });
  }
}

export function replaceFile(path: string, bytes: Uint8Array | string, waiting: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(waiting, bytes, { flush: true });
  move(waiting, path);
}

export function readFiles(folder: string): Files {
  const found = ["", "code/", "pictures/"].flatMap((inside) => {
    try {
      return readdirSync(join(folder, inside), { withFileTypes: true })
        .filter((entry) => entry.isFile() && gadgetFile.test(inside + entry.name))
        .map((entry) => inside + entry.name);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  });
  return Object.fromEntries(found.map((path) => [path, readFileSync(join(folder, path))]));
}

export function replaceFiles(folder: string, files: Files, waiting: string) {
  const before = readFiles(folder);
  for (const path of Object.keys(before)) if (!files[path]) rmSync(join(folder, path));
  for (const [path, bytes] of Object.entries(files))
    if (!isSame(before[path], bytes)) replaceFile(join(folder, path), bytes, waiting);
}
