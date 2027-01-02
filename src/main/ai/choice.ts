import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { replaceFile } from "../gadgets/files";

const choice = z.object({ ai: z.enum(["claude", "none"]) });

export type Choice = z.infer<typeof choice>["ai"];

const file = (folder: string) => join(folder, "ai.json");

export function readChoice(folder: string): Choice | "first-time" {
  try {
    return choice.parse(JSON.parse(readFileSync(file(folder), "utf8"))).ai;
  } catch {
    return "first-time";
  }
}

export function saveChoice(folder: string, ai: Choice) {
  replaceFile(file(folder), JSON.stringify({ ai }), `${file(folder)}.new`);
}
