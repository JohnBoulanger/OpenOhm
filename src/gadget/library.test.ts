import { expect, test } from "vitest";
import board from "../../parts/adafruit-qt-py-esp32-s3.json";
import lampFile from "./examples/weather-lamp/gadget.json";
import { openGadget } from "./gadget";
import { checkParts } from "./library";
import { partSchema, type Part } from "./part";
import { testLibrary as library } from "./testLibrary";

const brain = partSchema.parse(board);

const unpublished = { value: null, missing: "Not published." };
const unfinished: Part = {
  ...brain,
  pins: brain.pins.map((group) =>
    group.does === "power in"
      ? { ...group, maxAmps: unpublished }
      : group.does === "power out" && group.names.includes("5V")
        ? { ...group, maxAmps: unpublished, partUses: unpublished }
        : group,
  ),
};

const ring = library["adafruit-neopixel-ring-16"];
const wires = library["adafruit-silicone-wire-26awg"];

const opened = openGadget({ "gadget.json": JSON.stringify(lampFile) });
if ("problems" in opened) throw new Error(opened.problems.join("\n"));
const lamp = opened.gadget;

test("passes when every number the gadget needs is known", () => {
  expect(checkParts(lamp, library)).toEqual([]);
});

test("fails on a board's missing numbers", () => {
  expect(checkParts(lamp, { ...library, "adafruit-qt-py-esp32-s3": unfinished })).toEqual([
    expect.stringMatching(/^parts\.brain: "VBUS"\.maxAmps is missing\. Not published\./),
    expect.stringMatching(/^parts\.brain: "5V"\.maxAmps is missing\. Not published\./),
    expect.stringMatching(/^parts\.brain: "5V"\.partUses is missing\. Not published\./),
  ]);
});

test("a missing size matters only for a part inside the case", () => {
  const missing = { value: null, missing: "No drawing." };
  const unmeasured = (part: Part): Part => ({
    ...part,
    millimetres: { ...part.millimetres, height: missing },
  });
  expect(
    checkParts(lamp, { ...library, "adafruit-silicone-wire-26awg": unmeasured(wires) }),
  ).toEqual([]);
  expect(checkParts(lamp, { ...library, "adafruit-neopixel-ring-16": unmeasured(ring) })).toEqual([
    "parts.ring: millimetres.height is missing. No drawing.",
  ]);
});

test("a missing socket position matters only for a part inside the case", () => {
  if (brain.inCase === "loose") throw new Error("The board is loose.");
  const unmeasured: Part = {
    ...ring,
    inCase: {
      ...brain.inCase,
      board: { ...brain.inCase.board, top: { value: null, missing: "No drawing." } },
    },
  };
  expect(
    checkParts(lamp, {
      ...library,
      "adafruit-silicone-wire-26awg": { ...wires, inCase: unmeasured.inCase },
    }),
  ).toEqual([]);
  expect(checkParts(lamp, { ...library, "adafruit-neopixel-ring-16": unmeasured })).toEqual([
    "parts.ring: inCase.board.top is missing. No drawing.",
  ]);
});

test("a loose part on a wall", () => {
  expect(
    checkParts(lamp, { ...library, "adafruit-neopixel-ring-16": { ...ring, inCase: "loose" } }),
  ).toEqual([
    "parts.ring.place: The Test ring is loose, so it can't sit on a wall. Take out its place.",
  ]);
});

test("a missing number on a pin nobody uses doesn't matter", () => {
  const without5V = structuredClone(lamp);
  without5V.connections["ring-power"]!.from = "brain.3V";
  const problems = checkParts(without5V, { ...library, "adafruit-qt-py-esp32-s3": unfinished });
  expect(problems.filter((problem) => problem.includes('"5V"'))).toEqual([]);
});

test("a wire to a pin the part doesn't have", () => {
  const wrong = structuredClone(lamp);
  wrong.connections["ring-data"]!.from = "brain.A9";
  expect(checkParts(wrong, library)).toEqual([
    'connections.ring-data: The QT Py ESP32-S3 has no "A9". It has "USB-C", "STEMMA QT", "5V", "GND", "3V", "A0", "A1", "A2", "A3", "SDA", "SCL", "TX", "RX", "SCK", "MI", "MO".',
  ]);
});

test("a part that isn't in the library", () => {
  expect(checkParts(lamp, { ...library, "adafruit-silicone-wire-26awg": undefined })).toEqual([
    'parts.wires.library: There is no part called "adafruit-silicone-wire-26awg" in the library.',
  ]);
});
