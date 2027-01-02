import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import type { Gadget } from "../../gadget/gadget";
import type { Part } from "../../gadget/part";
import { library, plugSizes } from "../../gadget/parts";
import { everyCheck } from "../case/everyCheck";
import { readFiles } from "../gadgets/files";
import { check } from "../gadgets/versions";
import { putInDrawer, readDrawer } from "./drawer";
import { swap, swapsFor } from "./swap";

const checkWith = (parts: typeof library) => (gadget: Gadget) =>
  everyCheck(gadget, parts, plugSizes);

const cable = "adafruit-stemma-qt-cable";
const twin = "pololu-jst-sh-cable-10cm";
const cube = check(readFiles("samples/focus-cube"));

test.each(["shortcut-pad", "thirsty-plant-pot", "focus-cube"])(
  "%s can only swap its small cables",
  { timeout: 30_000 },
  async (name) => {
    const gadget = check(readFiles(`samples/${name}`));
    expect(await swapsFor(gadget, library, checkWith(library))).toEqual({ [cable]: [twin] });
  },
);

test("a swap changes every copy of the part and nothing else", { timeout: 30_000 }, async () => {
  const swapped = await swap(cube, cable, twin, library, checkWith(library));
  const expected = JSON.stringify(cube).replaceAll(cable, twin);
  expect(swapped).toEqual(JSON.parse(expected));
});

const like = (id: string, change: Partial<Part>): Part => ({ ...library[id]!, ...change });
const fact = (value: number) => ({ value, datasheet: "https://example.com", says: "a test" });
const weak = library[cable]!.pins.map((group) =>
  group.does === "carries" ? { ...group, maxAmps: fact(0.01) } : group,
);

test.each<[string, string, Part]>([
  [
    "a cable that is too short",
    cable,
    like(cable, { millimetres: { ...library[cable]!.millimetres, width: fact(20) } }),
  ],
  ["a cable too thin for the current", cable, like(cable, { pins: weak })],
  [
    "a cable with the wrong plug",
    cable,
    { ...library["adafruit-stemma-to-qt-cable"]!, job: library[cable]!.job },
  ],
  ["a part with another job", cable, like(cable, { job: "something else" })],
  ["a part with no job", cable, like(cable, { job: undefined })],
])("%s is never offered", { timeout: 30_000 }, async (_, from, other) => {
  const parts = { ...library, other };
  expect(await swap(cube, from, "other", parts, checkWith(parts))).toBeUndefined();
});

test("a screw is never offered, because the checks can't tell if it is the right length", async () => {
  const screw = "keystone-screw-m2-5-4mm";
  const both = {
    ...library,
    [screw]: like(screw, { job: "screw" }),
    other: like("sparkfun-screw-m2-5-8mm", { job: "screw" }),
  };
  expect(await swap(cube, screw, "other", both, checkWith(both))).toBeUndefined();
});

test("the drawer remembers how many of each part there are", () => {
  const folder = mkdtempSync(join(tmpdir(), "openohm-"));
  onTestFinished(() => rmSync(folder, { recursive: true }));
  expect(readDrawer(folder)).toEqual({});
  putInDrawer(folder, cable, 3);
  putInDrawer(folder, twin, 1);
  expect(readDrawer(folder)).toEqual({ [cable]: 3, [twin]: 1 });
  expect(putInDrawer(folder, cable, 0)).toEqual({ [twin]: 1 });
  expect(readDrawer(folder)).toEqual({ [twin]: 1 });

  writeFileSync(join(folder, "drawer.json"), "{");
  expect(() => readDrawer(folder)).toThrow();
  expect(() => putInDrawer(folder, cable, 1)).toThrow();
});
