import { strFromU8, unzipSync } from "fflate";
import load from "manifold-3d";
import { expect, test } from "vitest";
import type { Gadget } from "../../gadget/gadget";
import type { Part } from "../../gadget/part";
import { makeCase } from "./case";
import { innerWall, placedParts, putOnWall } from "./place";
import { printFile } from "./print";
import { kit, type Piece } from "./shapes";
import {
  changed,
  fact,
  lamp,
  library,
  neoKey,
  pad,
  padWithKnob,
  plugSizes,
  qtPy,
  ring,
  turnToFront,
  withSecondRing,
} from "./testPad";

const shapes = await load();
shapes.setup();

const held = (part: Part) => {
  if (part.inCase === "loose") throw new Error(`The ${part.name} is loose.`);
  return part.inCase;
};

async function made(gadget: Gadget, parts: Partial<Record<string, Part>> = library) {
  const result = await makeCase(gadget, parts, plugSizes);
  if ("problems" in result) throw new Error(result.problems.join("\n"));
  const solid = ({ points, triangles }: Piece) =>
    new shapes.Manifold(
      new shapes.Mesh({ numProp: 3, vertProperties: points, triVerts: triangles }),
    );
  const [shell, lid] = [solid(result.made.shell), solid(result.made.lid)];
  const filled = (piece: typeof shell) => (x: number, y: number, z: number) =>
    piece.intersect(shapes.Manifold.cube(0.02, true).translate([x, y, z])).volume() > 4e-6;
  return { ...result.made, solids: { shell, lid }, inShell: filled(shell), inLid: filled(lid) };
}

async function problems(gadget: Gadget, parts: Partial<Record<string, Part>> = library) {
  const result = await makeCase(gadget, parts, plugSizes);
  return "problems" in result ? result.problems : [];
}

test("the biggest USB-C plug reaches the board's socket through the back", async () => {
  const { inShell, inLid } = await made(pad);
  const socketUp = 4.27 - 5.87 / 2;
  for (const x of [-12.35 / 2, 0, 12.35 / 2])
    for (const z of [-6.5 / 2, 0, 6.5 / 2])
      for (const y of [23.1, 24, 24.9]) expect(inShell(x, y, socketUp + z)).toBe(false);
  expect(inShell(8, 24, socketUp)).toBe(true);
  expect(inShell(0, 24, socketUp + 5)).toBe(true);
  expect(inLid(0, 22, socketUp)).toBe(false);
});

test("the board rests in the grip and can't slide away from the wall", async () => {
  const { inLid } = await made(pad);
  const [under, over, inFront] = [1.1 - 2.935 - 0.5, 2.67 - 2.935 + 0.5, 23 - 21.7 - 0.5];
  for (const x of [-8.5, 8.5]) {
    expect(inLid(x, 10, under)).toBe(true);
    expect(inLid(x, 10, over)).toBe(true);
    expect(inLid(x, 10, (under + over) / 2)).toBe(false);
    expect(inLid(x, inFront, (under + over) / 2)).toBe(true);
  }
  expect(inLid(2.17, inFront, 1.2)).toBe(false);
});

test("a screw post meets each of the key board's four holes", async () => {
  const { inShell } = await made(pad);
  const boardFace = 17.5 - 5;
  for (const x of [-19.05, 19.05])
    for (const y of [-8.255, 8.255]) {
      expect(inShell(x, y, boardFace + 1)).toBe(false);
      expect(inShell(x, y + Math.sign(y) * 1.5, boardFace + 0.1)).toBe(true);
      expect(inShell(x, y + Math.sign(y) * 1.5, boardFace - 0.1)).toBe(false);
      expect(inShell(x, y, 17.4)).toBe(true);
    }
});

test("each switch clips into its own square hole in a 1.5 mm wall", async () => {
  const { inShell } = await made(pad);
  for (const x of [-28.575, -9.525, 9.525, 28.575]) {
    expect(inShell(x - 6.99, 0, 17)).toBe(false);
    expect(inShell(x + 6.99, 6.99, 17)).toBe(false);
    expect(inShell(x, 7.3, 16.1)).toBe(true);
    expect(inShell(x, 7.3, 15.9)).toBe(false);
  }
});

test("changing a size redraws the case and keeps the parts where they were", async () => {
  const wider = await made(
    changed(({ case: box }) => {
      if (box.shape === "box") box.millimetres.width = 140;
    }),
  );
  expect(wider.solids.shell.boundingBox().max[0]).toBeCloseTo(70);
  expect(wider.solids.lid.boundingBox().min[0]).toBeCloseTo(-70);
  expect(wider.inShell(-19.05, 8.255, 13.5)).toBe(false);
  expect(wider.inShell(-19.05, 9.755, 13.5)).toBe(true);
  expect(wider.inShell(0, 24, 1.335)).toBe(false);
});

test("a dial's shaft comes out through the top and its body stays inside", async () => {
  const { inShell } = await made(padWithKnob);
  expect(inShell(45, 0, 16.5)).toBe(false);
  expect(inShell(45 + 3.3, 0, 16.5)).toBe(false);
  expect(inShell(45 + 4, 0, 16.5)).toBe(true);
  const boardFace = 15.5 - 6.5;
  expect(inShell(45 + 10.16 + 1.5, 10.16, boardFace + 0.1)).toBe(true);
  expect(inShell(45 + 10.16 + 1.5, 10.16, boardFace - 0.1)).toBe(false);
});

test("the two pieces close without running into each other", async () => {
  const { solids } = await made(pad);
  expect(solids.shell.intersect(solids.lid).volume()).toBeLessThan(0.01);
});

test("four screws go through the bottom into posts", async () => {
  const { inShell, inLid } = await made(pad);
  const meets = -17.5 + 4;
  for (const x of [-45, 45])
    for (const y of [-20, 20]) {
      expect(inLid(x, y, meets - 0.5)).toBe(false);
      expect(inLid(x, y + 2, meets - 0.5)).toBe(true);
      expect(inLid(x, y + 2.5, -17)).toBe(false);
      expect(inShell(x, y, meets + 5)).toBe(false);
      expect(inShell(x, y + 2, meets + 0.1)).toBe(true);
      expect(inShell(x, y + 2, meets - 0.1)).toBe(false);
    }
});

test("a round case gets a flat inside where a part meets its side", async () => {
  const pot = changed((gadget) => {
    gadget.case = { shape: "round", colour: "cream", millimetres: { across: 130, height: 120 } };
    gadget.parts.brain!.place!.up = 20;
  });
  const { opens, inShell } = await made(pot);
  expect(opens).toBe("bottom");
  expect(inShell(0, 64, 21.335)).toBe(false);
  expect(inShell(0, 62.6, 30)).toBe(true);
  expect(inShell(0, 62.2, 30)).toBe(false);
  expect(inShell(62.6, 0, 30)).toBe(false);
});

test("a case with its biggest part on the front opens at the back", async () => {
  const sign = changed(turnToFront);
  const { opens, inShell, inLid } = await made(sign);
  expect(opens).toBe("back");
  expect(inShell(9.525, -24, 0)).toBe(false);
  expect(inShell(-59, -4.5, 0)).toBe(false);
  expect(inShell(-59, 5, 0)).toBe(true);
  expect(inShell(-59, 3, 0)).toBe(false);
  for (const z of [-6.4, 6.4]) expect(inShell(-59, 3, z)).toBe(true);
  expect(inShell(-59, 0, 8)).toBe(true);
  expect(inLid(-45, 15, 8.5) || inLid(-45, 15, -8.5)).toBe(true);
});

test("a board with screw holes stands on posts", async () => {
  const drilled: Part = {
    ...qtPy,
    inCase: {
      ...held(qtPy),
      screwHoles: [
        { fromLeft: fact(3), fromFront: fact(5), across: fact(2.5) },
        { fromLeft: fact(14.8), fromFront: fact(5), across: fact(2.5) },
      ],
    },
  };
  const { inLid } = await made(pad, { ...library, "adafruit-qt-py-esp32-s3": drilled });
  const under = 1.1 - 2.935;
  for (const x of [-5.9, 5.9]) {
    expect(inLid(x, 23 - 21.7 + 5, under - 1)).toBe(false);
    expect(inLid(x + 1.5, 23 - 21.7 + 5, under - 0.1)).toBe(true);
    expect(inLid(x + 1.5, 23 - 21.7 + 5, under + 0.1)).toBe(false);
  }
});

test.each<[string, string, Gadget]>([
  ["the wall across from the opening", "ring", lamp],
  ["the front", "second", withSecondRing({ wall: "front", right: 0, up: 0, turn: 0 })],
  ["a side, turned", "second", withSecondRing({ wall: "left", right: 20, up: -3, turn: 90 })],
  [
    "the side that comes off",
    "second",
    withSecondRing({ wall: "bottom", right: 0, up: -25, turn: 0 }),
  ],
  [
    "the bottom of a round case",
    "ring",
    changed((gadget) => {
      gadget.case = { shape: "round", colour: "white", millimetres: { across: 110, height: 60 } };
      gadget.parts.ring!.place!.wall = "bottom";
    }, lamp),
  ],
])("a light ring on %s can't slide or fall out", async (_, name, gadget) => {
  const { shell, lid } = await made(gadget);
  const { placed } = placedParts(gadget, library);
  const one = placed.find((part) => part.name === name)!;
  const frame = putOnWall(one, innerWall(gadget, placed, one.place.wall));
  const k = await kit();
  const [middle, tall] = [44.45 / 2, 3.17];
  const light = k
    .rod(2, [middle, middle, 0], 0, tall, middle)
    .subtract(k.rod(2, [middle, middle, 0], -1, tall + 1, 15.875));
  const plastic = k.solid(shell).add(k.solid(lid));
  const hits = (move: [number, number, number]) =>
    k.place(light.translate(move), frame).intersect(plastic).volume();

  expect(hits([0, 0, 0])).toBeLessThan(0.01);
  for (const by of [0.3, -0.3])
    for (const move of [
      [by, 0, 0],
      [0, by, 0],
      [0, 0, by],
    ] as [number, number, number][])
      expect(hits(move)).toBeGreaterThan(0.05);
});

test("each light in the ring shines through its own hole", async () => {
  const { inShell } = await made(lamp);
  for (const [x, y] of [
    [0, 18.796],
    [-13.335, 13.462],
    [19.05, -0.254],
  ] as const) {
    expect(inShell(x, y, 29)).toBe(false);
    expect(inShell(x * 0.85, y * 0.85, 29)).toBe(true);
  }
});

test("the case presses where a flat part has no loose pins", async () => {
  const middle = { side: "bottom" as const, fromLeft: fact(1), fromFront: fact(22.225) };
  const pinned: Part = {
    ...ring,
    inCase: { ...held(ring), loosePins: { ...held(ring).loosePins, G: middle } },
  };
  const gadget = changed((lamp) => (lamp.parts.brain!.place!.right = 30), lamp);
  const behind = 28 - 3.17 - 1;
  const usual = await made(gadget);
  expect([usual.inLid(-22, 0, behind), usual.inLid(0, -22, behind)]).toEqual([true, false]);
  const moved = await made(gadget, { ...library, "adafruit-neopixel-ring-16": pinned });
  expect([moved.inLid(-22, 0, behind), moved.inLid(0, -22, behind)]).toEqual([false, true]);
});

test.each<[string, (gadget: Gadget) => void, Partial<Record<string, Part>>, string]>([
  [
    "another part behind a flat one",
    (gadget) => {
      gadget.parts.keys = {
        library: "adafruit-neokey-1x4",
        name: "Keys",
        does: "Four keys.",
        place: { wall: "bottom", right: 0, up: 0, turn: 0 },
      };
      gadget.parts.brain!.place!.up = 8;
    },
    {},
    "parts.ring: Another part is in the way behind the NeoPixel Ring 16, so the case can't hold it. Move one of them.",
  ],
  [
    "a part with no screw holes that has to stay back from the wall",
    () => {},
    { "adafruit-neopixel-ring-16": { ...ring, inCase: { ...held(ring), gap: fact(3) } } },
    "parts.ring: The NeoPixel Ring 16 has to stay back from the wall, and it has no screw holes to hold it there.",
  ],
  [
    "a part that can't slide into a thin wall",
    (gadget) => {
      gadget.parts.keys = {
        ...gadget.parts.ring!,
        place: { wall: "front", right: 0, up: 0, turn: 0 },
      };
    },
    {
      "adafruit-neopixel-ring-16": {
        ...ring,
        inCase: { ...held(ring), thickestWall: fact(1) },
      },
    },
    "parts.keys: The NeoPixel Ring 16 sits in a thin part of the wall, so it can't slide in. Put it on the top.",
  ],
])("says what is wrong with %s", async (_, change, parts, reason) => {
  expect(await problems(changed(change, lamp), { ...library, ...parts })).toContain(reason);
});

test("the saved file has both pieces flat on the bed, side by side, in millimetres", async () => {
  const { opens, shell, lid } = await made(pad);
  const files = unzipSync(printFile('Mum & "Dad"', { opens, shell, lid }));
  expect(Object.keys(files)).toEqual(["[Content_Types].xml", "_rels/.rels", "3D/3dmodel.model"]);
  const model = strFromU8(files["3D/3dmodel.model"]!);
  expect(model).toContain('<model unit="millimeter"');
  expect(model).toContain("Mum &#38; &#34;Dad&#34;, bottom");

  const pieces = model.split("<object ").slice(1);
  expect(pieces).toHaveLength(2);
  for (const piece of pieces) {
    const points = [...piece.matchAll(/<vertex x="(.+?)" y="(.+?)" z="(.+?)"/g)].map((found) =>
      found.slice(1).map(Number),
    );
    for (const axis of [0, 1, 2])
      expect(Math.min(...points.map((point) => point[axis] ?? NaN))).toBe(0);
    const edges = new Set<string>();
    for (const [, a, b, c] of piece.matchAll(/v1="(\d+)" v2="(\d+)" v3="(\d+)"/g))
      for (const edge of [`${a} ${b}`, `${b} ${c}`, `${c} ${a}`]) edges.add(edge);
    for (const edge of edges) expect(edges).toContain(edge.split(" ").reverse().join(" "));
  }
  expect(model).toContain('objectid="2" transform="1 0 0 0 1 0 0 0 1 110.0000 0 0"');
});

test.each<[string, (gadget: Gadget) => void, Partial<Record<string, Part>>, string]>([
  [
    "a part that isn't in the library",
    () => {},
    { "adafruit-neokey-1x4": undefined },
    'parts.keys: There is no part called "adafruit-neokey-1x4" in the library.',
  ],
  [
    "a loose part on a wall",
    (gadget) => (gadget.parts.cable!.place = gadget.parts.brain!.place),
    {},
    "parts.cable: The STEMMA QT cable, 100 mm is loose, so it can't sit on a wall.",
  ],
  [
    "a missing position",
    () => {},
    {
      "adafruit-qt-py-esp32-s3": {
        ...qtPy,
        inCase: {
          ...held(qtPy),
          board: { bottom: { value: null, missing: "No drawing." }, top: fact(2.67) },
        },
      },
    },
    "parts.brain: QT Py ESP32-S3.inCase.board.bottom is missing. No drawing.",
  ],
  [
    "a case that is too small",
    (gadget) => {
      if (gadget.case.shape === "box") gadget.case.millimetres.height = 15;
    },
    {},
    "case: Make the case at least 20 mm on every side.",
  ],
  [
    "a plug nobody has measured",
    () => {},
    {
      "adafruit-qt-py-esp32-s3": {
        ...qtPy,
        plugs: { ...qtPy.plugs, "USB-C": { fits: "barrel", is: "socket", pins: ["VBUS", "GND"] } },
      },
    },
    "parts.brain: OpenOhm doesn't know how big a hole a barrel plug needs.",
  ],
  [
    "a part with nothing to hold it to the wall",
    () => {},
    { "adafruit-neokey-1x4": { ...neoKey, inCase: { ...held(neoKey), screwHoles: [] } } },
    'parts.keys: The NeoKey 1x4 QT has no screw holes, and holding its edges would cover its "STEMMA QT left" socket.',
  ],
  [
    "a board standing opposite the opening",
    (gadget) => (gadget.parts.brain!.place!.wall = "top"),
    {},
    "parts.brain: The case opens at the bottom, so the QT Py ESP32-S3 can't stand on the top. Put it on another wall.",
  ],
  [
    "a board turned on its side",
    (gadget) => (gadget.parts.brain!.place!.turn = 90),
    {},
    "parts.brain: Turn the QT Py ESP32-S3 a quarter, so it lies flat when the case is open.",
  ],
  [
    "keys on the side of a round case",
    (gadget) => {
      gadget.case = { shape: "round", colour: "cream", millimetres: { across: 70, height: 60 } };
      gadget.parts.keys!.place!.wall = "front";
    },
    {},
    "parts.keys: The NeoKey 1x4 QT is too wide for this case.",
  ],
])("says what is wrong with %s", async (_, change, parts, reason) => {
  expect(await problems(changed(change), { ...library, ...parts })).toContain(reason);
});
