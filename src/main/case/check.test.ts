import type { Manifold } from "manifold-3d";
import { beforeAll, expect, test, vi } from "vitest";
import type { Gadget } from "../../gadget/gadget";
import type { Part, PlugSizes } from "../../gadget/part";
import { makeCase, type Case } from "./case";
import { checkCase } from "./check";
import { checkFit } from "./fits";
import { checkPrint } from "./printable";
import { kit } from "./shapes";
import {
  changed,
  fact,
  lamp,
  library,
  pad,
  padWithKnob,
  plugSizes,
  qtPy,
  softWire,
  turnToFront,
  wire,
  withSecondRing,
} from "./testPad";

vi.setConfig({ testTimeout: 30_000 });

const k = await kit();
const resized = (sizes: { width?: number; depth?: number; height?: number }) =>
  changed(({ case: box }) => Object.assign(box.millimetres, sizes));

const unknown = { value: null, missing: "No drawing." };

async function draw(gadget: Gadget): Promise<Case> {
  const result = await makeCase(gadget, library, plugSizes);
  if ("problems" in result) throw new Error(result.problems.join("\n"));
  return result.made;
}

let made: Case;
beforeAll(async () => {
  made = await draw(pad);
});

const fit = (
  gadget: Gadget,
  { shell, lid }: Case,
  parts: Partial<Record<string, Part>> = {},
  plugs: PlugSizes = plugSizes,
) =>
  checkFit(
    gadget,
    { ...library, ...parts },
    plugs,
    [
      { name: "the case", shape: k.solid(shell) },
      { name: "the bottom of the case", shape: k.solid(lid) },
    ],
    k,
  );

test("the shortcut pad's case passes", async () => {
  expect(await checkCase(pad, library, plugSizes, made)).toEqual({
    passes: true,
    problems: [],
    unmeasured: [],
  });
});

test.each<[string, Gadget]>([
  [
    "a round case",
    changed((gadget) => {
      gadget.case = { shape: "round", colour: "cream", millimetres: { across: 100, height: 42 } };
    }),
  ],
  ["a case that opens at the back", changed(turnToFront)],
  ["a pad with a dial that sticks out", padWithKnob],
  ["the weather lamp, with wires soldered on", lamp],
  ["a light ring on the front", withSecondRing({ wall: "front", right: 0, up: 0, turn: 0 })],
  ["a light ring on its side", withSecondRing({ wall: "left", right: 20, up: -3, turn: 90 })],
  ["a light ring that comes off", withSecondRing({ wall: "bottom", right: 0, up: -25, turn: 0 })],
])("%s passes", async (_, gadget) => {
  const { problems, unmeasured } = await checkCase(gadget, library, plugSizes, await draw(gadget));
  expect([...problems, ...unmeasured]).toEqual([]);
});

test("a case drawn 2 mm too small fails", async () => {
  const small = await draw(resized({ width: 98, depth: 48, height: 33 }));
  const { passes, problems } = await checkCase(pad, library, plugSizes, small);
  expect(passes).toBe(false);
  expect(problems).toContain("parts.keys: The NeoKey 1x4 QT runs into the case by 1 mm.");
});

test.each<[string, Gadget, string]>([
  [
    "no room for the cable's plug",
    resized({ width: 97 }),
    'connections.keys-to-brain: The cable needs 9 mm of room at "keys.STEMMA QT left", and the case leaves 8.4 mm.',
  ],
  [
    "a part that is wider than the case",
    resized({ width: 78 }),
    "parts.keys: The NeoKey 1x4 QT runs into the case by 1.1 mm.",
  ],
  [
    "two parts almost touching",
    resized({ height: 25 }),
    "parts.brain: The QT Py ESP32-S3 is 0.03 mm from the NeoKey 1x4 QT. Leave at least 1 mm.",
  ],
  [
    "two parts in the same place",
    changed((gadget) => (gadget.parts.brain!.place!.up = 8)),
    "parts.brain: The QT Py ESP32-S3 runs into the NeoKey 1x4 QT by 3 mm.",
  ],
  [
    "a part hanging out of the case",
    changed((gadget) => (gadget.parts.keys!.place!.right = 30)),
    "parts.keys: The NeoKey 1x4 QT sticks out of the case by 18.1 mm.",
  ],
])("finds %s", async (_, gadget, problem) => {
  expect(fit(gadget, await draw(gadget)).problems).toContain(problem);
});

test("finds a hole that is too small for its plug", () => {
  const plugs = { ...plugSizes, "USB-C": { width: fact(12.35), height: fact(7.1) } };
  expect(fit(pad, made, {}, plugs).problems).toEqual([
    "parts.brain: The hole for the USB-C plug leaves 0.2 mm around it. It needs at least 0.5 mm.",
  ]);
});

test("finds a cable that is too short", () => {
  const short = { ...wire, millimetres: { ...wire.millimetres, width: fact(50) } };
  expect(fit(pad, made, { "adafruit-stemma-qt-cable": short }).problems).toEqual([
    "connections.keys-to-brain: The cable has to go about 62 mm, and it can be as short as 50 mm.",
  ]);
});

test.each<[string, (gadget: Gadget) => void, Partial<Record<string, Part>>, PlugSizes, string]>([
  [
    "a part nobody has measured",
    () => {},
    {
      "adafruit-qt-py-esp32-s3": { ...qtPy, millimetres: { ...qtPy.millimetres, width: unknown } },
    },
    plugSizes,
    "parts.brain: QT Py ESP32-S3.size.width is missing. No drawing.",
  ],
  [
    "a plug nobody has measured",
    () => {},
    {},
    { "USB-C": plugSizes["USB-C"]! },
    "connections.keys-to-brain: OpenOhm doesn't know how big a JST SH 4-pin plug is.",
  ],
  [
    "a plug for the wall nobody has measured",
    () => {},
    {},
    { ...plugSizes, "USB-C": { width: unknown, height: fact(6.5) } },
    'parts.brain: "USB-C".width is missing. No drawing.',
  ],
  [
    "a cable nobody has measured",
    () => {},
    {
      "adafruit-stemma-qt-cable": {
        ...wire,
        millimetres: { ...wire.millimetres, height: unknown },
      },
    },
    plugSizes,
    "connections.keys-to-brain: STEMMA QT cable, 100 mm.height is missing. No drawing.",
  ],
  [
    "a connection with no cable",
    (gadget) => delete gadget.connections["keys-to-brain"]!.cable,
    {},
    plugSizes,
    "connections.keys-to-brain: OpenOhm doesn't know which cable this is.",
  ],
  [
    "a pin the part doesn't have",
    (gadget) => (gadget.connections["keys-to-brain"]!.from = "brain.A9"),
    {},
    plugSizes,
    'connections.keys-to-brain: OpenOhm doesn\'t know where "brain.A9" is on the QT Py ESP32-S3.',
  ],
  [
    "a cable with plugs on a loose pin",
    (gadget) => (gadget.connections["keys-to-brain"]!.from = "brain.A3"),
    {},
    plugSizes,
    "connections.keys-to-brain: OpenOhm doesn't know what is on the ends of the STEMMA QT cable, 100 mm.",
  ],
  [
    "a cable that leaves the case",
    (gadget) => delete gadget.parts.keys!.place,
    {},
    plugSizes,
    'connections.keys-to-brain: OpenOhm can\'t tell how the cable gets from "brain.STEMMA QT" to "keys.STEMMA QT left" through the case.',
  ],
])("says it couldn't measure %s", (_, change, parts, plugs, reason) => {
  expect(fit(changed(change), made, parts, plugs).unmeasured).toContain(reason);
});

const keysToBrainOutside = (socket: string) =>
  changed((gadget) => {
    delete gadget.parts.brain!.place;
    delete gadget.connections["keys-to-dial"];
    gadget.connections["keys-to-brain"]!.to = `keys.${socket}`;
  }, padWithKnob);

test("a cable leaves through its own hole, unless a part is in the way", async () => {
  const outside = keysToBrainOutside("STEMMA QT left");
  const { problems, unmeasured } = await checkCase(
    outside,
    library,
    plugSizes,
    await draw(outside),
  );
  expect([...problems, ...unmeasured]).toEqual([]);

  const blocked = keysToBrainOutside("STEMMA QT right");
  expect(fit(blocked, await draw(blocked)).unmeasured).toEqual([
    'connections.keys-to-brain: OpenOhm can\'t tell how the cable gets from "brain.STEMMA QT" to "keys.STEMMA QT right" through the case.',
  ]);
});

test("finds a push-on wire that the board's rails are in the way of", async () => {
  const pushOn = { ...library["adafruit-silicone-wire-26awg"]!, wireEnds: "test" };
  const plugs = {
    ...plugSizes,
    test: { width: fact(2.5), height: fact(2.5), length: fact(14) },
  };
  const { problems } = fit(
    lamp,
    await draw(lamp),
    { "adafruit-silicone-wire-26awg": pushOn },
    plugs,
  );
  expect(problems).toContain(
    'connections.ring-data: The cable needs 18 mm of room at "brain.A3", and the bottom of the case leaves 0 mm.',
  );
});

test("finds a soldered wire too thick to pass the board's rails", async () => {
  const thick = { "adafruit-silicone-wire-26awg": softWire };
  const { problems } = fit(lamp, await draw(lamp), thick);
  expect(problems).toContain(
    'connections.ring-power: The cable needs 7.5 mm of room at "brain.5V", and the bottom of the case leaves 0 mm.',
  );
});

test("something it couldn't measure never passes", async () => {
  expect(await checkCase(pad, library, { "USB-C": plugSizes["USB-C"]! }, made)).toEqual({
    passes: false,
    problems: [],
    unmeasured: ["connections.keys-to-brain: OpenOhm doesn't know how big a JST SH 4-pin plug is."],
  });
  const torn = { ...made.shell, triangles: made.shell.triangles.slice(3) };
  expect(await checkCase(pad, library, plugSizes, { ...made, shell: torn })).toEqual({
    passes: false,
    problems: [],
    unmeasured: ["case: The case isn't a closed shape, so nothing in it could be measured."],
  });
});

const plate = k.box([-20, -20, 0], [20, 20, 2]);
const wall = (thick: number) => k.box([0, -20, 1], [thick, 20, 20]);
const window = (wide: number) => wall(2).subtract(k.box([-1, -wide / 2, 8], [3, wide / 2, 14]));
const midAir = (side: string) =>
  `case: The case has an edge near the ${side} that would print in mid-air. Plastic can cross a gap of 10 mm, or reach out 0.9 mm.`;

test.each<[string, Manifold, string[]]>([
  ["a 2 mm wall", plate.add(wall(2)), []],
  ["a 0.8 mm wall", plate.add(wall(0.8)), []],
  [
    "a 0.5 mm wall",
    plate.add(wall(0.5)),
    ["case: The case has a wall 0.5 mm thick, near the front. It needs at least 0.8 mm."],
  ],
  [
    "a floor worn to 0.4 mm",
    plate.subtract(k.box([-5, -5, 0.4], [5, 5, 3])),
    ["case: The case has a wall 0.4 mm thick, near the bottom. It needs at least 0.8 mm."],
  ],
  ["a 9 mm window", plate.add(window(9)), []],
  ["an 11 mm window", plate.add(window(11)), [midAir("top")]],
  ["a 0.9 mm ledge", plate.add(wall(2)).add(k.box([1, -5, 17], [2.9, 5, 20])), []],
  ["a 2 mm ledge", plate.add(wall(2)).add(k.box([1, -5, 17], [4, 5, 20])), [midAir("top")]],
  [
    "a slope of 45 degrees",
    plate.add(k.Manifold.hull([k.box([-2, -5, 1], [2, 5, 2]), k.box([-12, -5, 12], [12, 5, 13])])),
    [],
  ],
  [
    "a slope of 60 degrees",
    plate.add(k.Manifold.hull([k.box([-2, -5, 1], [2, 5, 2]), k.box([-19, -5, 11], [19, 5, 12])])),
    [midAir("bottom"), midAir("left"), midAir("right")],
  ],
  [
    "a loose block",
    plate.add(k.box([-5, -5, 10], [5, 5, 15])),
    ["case: The case is in 2 pieces that don't touch.", midAir("top")],
  ],
])("prints or refuses %s", (_, shape, problems) => {
  expect(checkPrint("The case", shape, "top", false, k)).toEqual(problems);
});
