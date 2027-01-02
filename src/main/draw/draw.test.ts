import { expect, test } from "vitest";
import { openGadget, type Gadget } from "../../gadget/gadget";
import { library, plugSizes } from "../../gadget/parts";
import { readFiles } from "../gadgets/files";
import { aroundPiece, aroundThing, moved, type Box } from "./apart";
import { drawGadget, type Drawing } from "./draw";

const samples = ["focus-cube", "shortcut-pad", "thirsty-plant-pot"];

function sample(name: string): Gadget {
  const files = Object.entries(readFiles(`samples/${name}`));
  const opened = openGadget(
    Object.fromEntries(files.map(([path, bytes]) => [path, Buffer.from(bytes).toString()])),
  );
  if ("problems" in opened) throw new Error(opened.problems.join("\n"));
  return opened.gadget;
}

async function draw(gadget: Gadget): Promise<Drawing> {
  const drawn = await drawGadget(gadget, library, plugSizes);
  if ("problems" in drawn) throw new Error(drawn.problems.join("\n"));
  return drawn;
}

const thing = ({ things }: Drawing, name: string) => {
  const found = things.find((one) => one.name === name);
  if (!found) throw new Error(`${name} isn't drawn.`);
  return found;
};

const middle = ({ low, high }: Box) => low.map((n, axis) => (n + high[axis]!) / 2);

const touching = (one: Box, other: Box) =>
  [0, 1, 2].every(
    (axis) =>
      one.low[axis]! < other.high[axis]! - 0.01 && other.low[axis]! < one.high[axis]! - 0.01,
  );

test.each(samples)("every part of %s is drawn or named, and nothing touches", async (name) => {
  const gadget = sample(name);
  const drawn = await draw(gadget);
  const names = [...drawn.things.map((one) => one.name), ...drawn.notDrawn];
  expect(names.sort()).toEqual(
    Object.values(gadget.parts)
      .map((part) => part.name)
      .sort(),
  );

  const { apart } = drawn;
  const boxes: [string, Box][] = [
    ["shell", moved(aroundPiece(drawn.case.shell), apart.shell)],
    ["lid", moved(aroundPiece(drawn.case.lid), apart.lid)],
    ...drawn.things.map((one, index): [string, Box] => [
      one.name,
      moved(aroundThing(one), apart.things[index]!),
    ]),
  ];
  const touches = boxes.flatMap(([one, box], index) =>
    boxes
      .slice(index + 1)
      .flatMap(([other, otherBox]) => (touching(box, otherBox) ? [`${one} and ${other}`] : [])),
  );
  expect(touches).toEqual([]);
  const lowest = Math.min(...boxes.map(([, { low }]) => low[2]));
  expect(lowest).toBeCloseTo(apart.floor);
});

test("only cables and screws are left to name", async () => {
  const drawn = await Promise.all(samples.map(async (name) => draw(sample(name))));
  const left = drawn.flatMap(({ notDrawn }) => notDrawn);
  expect(left.filter((name) => !/(cable|screws)$/.test(name))).toEqual([]);
});

test("keys sit on the key board and the knob on the dial", async () => {
  const drawn = await draw(sample("shortcut-pad"));
  const board = aroundThing(thing(drawn, "The key board"));
  const caps = thing(drawn, "Keycaps");
  expect(thing(drawn, "Key switches").copies).toHaveLength(4);
  expect(caps.copies).toHaveLength(4);
  expect(middle(aroundThing(caps))[0]).toBeCloseTo(middle(board)[0]!);
  expect(aroundThing(caps).low[2]).toBeGreaterThan(aroundPiece(drawn.case.shell).high[2]);

  const dial = aroundThing(thing(drawn, "The dial"));
  const knob = aroundThing(thing(drawn, "The knob"));
  const [across, deep] = middle(dial);
  expect(middle(knob)[0]).toBeCloseTo(across!);
  expect(middle(knob)[1]).toBeCloseTo(deep!);
});

test("two dials get a knob each", async () => {
  const gadget = sample("shortcut-pad");
  const { dial, knob, brain } = gadget.parts;
  gadget.parts = {
    brain: brain!,
    dial: dial!,
    knob: knob!,
    other: { ...dial!, name: "Other dial", place: { ...dial!.place!, right: -45 } },
    "other-knob": { ...knob!, name: "Other knob" },
  };
  gadget.connections = {};
  const drawn = await draw(gadget);
  const knobs = ["The knob", "Other knob"].map((name) => thing(drawn, name));
  expect(knobs.map(({ copies }) => copies.length)).toEqual([1, 1]);
  expect(knobs.map((one) => middle(aroundThing(one))[0])).toEqual([
    expect.closeTo(45),
    expect.closeTo(-45),
  ]);
});

test("a screen lights up once, and a key board once for each key", async () => {
  const [face] = thing(await draw(sample("focus-cube")), "The screen").lights;
  expect(face?.out.map(Math.round)).toEqual([expect.closeTo(0), -1, expect.closeTo(0)]);
  expect(thing(await draw(sample("shortcut-pad")), "The key board").lights).toHaveLength(4);
});

test("a case that can't be made says why", async () => {
  const gadget = sample("focus-cube");
  gadget.case = {
    shape: "box",
    colour: "white",
    millimetres: { width: 10, depth: 60, height: 72 },
  };
  expect(await drawGadget(gadget, library, plugSizes)).toEqual({
    problems: ["case: Make the case at least 20 mm on every side."],
  });
});
