import { expect, test } from "vitest";
import { z } from "zod";
import { partSchema } from "./part";

const parts = import.meta.glob("../../parts/*.json", { eager: true, import: "default" });

test("every number in parts/ has a link to the maker's datasheet", () => {
  const problems = Object.entries(parts).flatMap(([file, part]) => {
    const { error } = partSchema.safeParse(part);
    return error ? [`${file}\n${z.prettifyError(error)}`] : [];
  });
  expect(problems.join("\n\n")).toBe("");
});
