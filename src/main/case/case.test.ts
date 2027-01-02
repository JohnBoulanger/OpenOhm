import { strFromU8, unzipSync } from "fflate";
import load from "manifold-3d";
import { expect, test } from "vitest";
import cable from "../../../parts/adafruit-stemma-qt-cable.json";
import keys from "../../../parts/adafruit-neokey-1x4.json";
import board from "../../../parts/adafruit-qt-py-esp32-s3.json";
import sizes from "../../../parts/plugs/sizes.json";
import padFile from "../../gadget/examples/shortcut-pad/gadget.json";
import { openGadget, type Gadget } from "../../gadget/gadget";
import { partSchema, plugSizesSchema, type Part } from "../../gadget/part";
import { makeCase, type Piece } from "./case";
import { printFile } from "./print";

const shapes = await load();
shapes.setup();

const plugSizes = plugSizesSchema.parse(sizes);
const qtPy = partSchema.parse(board);
const neoKey = partSchema.parse(keys);
const library = {
  "adafruit-qt-py-esp32-s3": qtPy,
  "adafruit-neokey-1x4": neoKey,
  "adafruit-stemma-qt-cable": partSchema.parse(cable),
};

const opened = openGadget({ "gadget.json": JSON.stringify(padFile) });
if ("problems" in opened) throw new Error(opened.problems.join("\n"));
const pad = opened.gadget;

function changed(change: (gadget: Gadget) => void) {
  const gadget = structuredClone(pad);
  change(gadget);
  return gadget;
}

const fact = (value: number) => ({ value, datasheet: "https://example.com", says: "a test" });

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
  const sign = changed((gadget) => {
    gadget.case = {
      shape: "box",
      colour: "white",
      millimetres: { width: 120, depth: 50, height: 60 },
    };
    gadget.parts.keys!.place!.wall = "front";
    gadget.parts.brain!.place = { wall: "left", right: 0, up: 0, turn: 90 };
  });
  const { opens, inShell, inLid } = await made(sign);
  expect(opens).toBe("back");
  expect(inShell(9.525, -24, 0)).toBe(false);
  expect(inShell(-59, -4.5, 0)).toBe(false);
  expect(inShell(-59, 3, 0)).toBe(true);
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
    "parts.keys: The NeoKey 1x4 QT has no screw holes, so OpenOhm can't hold it against a wall yet.",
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
