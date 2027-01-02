import { expect, test } from "vitest";
import { z } from "zod";
import plugSizes from "../../parts/plugs/sizes.json";
import { partSchema, plugSizesSchema, type Part } from "./part";

const parts = import.meta.glob("../../parts/*.json", { eager: true, import: "default" });
const pictures = import.meta.glob("../../parts/pictures/*.webp", { query: "?url" });
const board = parts["../../parts/adafruit-qt-py-esp32-s3.json"] as Part;

function problemsAfter(change: (part: Part) => void) {
  const part = structuredClone(board);
  change(part);
  return partSchema.safeParse(part).error?.issues.map(({ message }) => message) ?? [];
}

test("every number in parts/ has a link to the maker's datasheet", () => {
  const problems = Object.entries(parts).flatMap(([file, part]) => {
    const { error } = partSchema.safeParse(part);
    return error ? [`${file}\n${z.prettifyError(error)}`] : [];
  });
  expect(problems.join("\n\n")).toBe("");
});

test("every plug size has a link to where it comes from", () => {
  const { error } = plugSizesSchema.safeParse(plugSizes);
  expect(error ? z.prettifyError(error) : "").toBe("");
});

test("every picture a part names is in parts/pictures/", () => {
  const named = Object.values(parts as Record<string, Part>).flatMap(({ picture }) =>
    typeof picture === "string" ? [`../../parts/${picture}`] : [],
  );
  expect(named.filter((file) => !(file in pictures))).toEqual([]);
});

test("a part that goes on another one names a real part", () => {
  const named = Object.values(parts as Record<string, Part>).flatMap(({ goesOn }) =>
    Object.keys(goesOn ?? {}).map((id) => `../../parts/${id}.json`),
  );
  expect(named).not.toEqual([]);
  expect(named.filter((file) => !(file in parts))).toEqual([]);
});

function held(part: Part) {
  if (part.inCase === "loose") throw new Error("This part is loose.");
  return part.inCase;
}

const howToWriteANumber =
  'Write this number as {"value": 5, "datasheet": "https://…", "says": "the datasheet\'s own words"}. If the datasheet doesn\'t say, write {"value": null, "missing": "what you couldn\'t find"}.';

test.each<[string, (part: Part) => void, string]>([
  [
    "a number with no datasheet link",
    (part) => Reflect.deleteProperty(part.millimetres.width, "datasheet"),
    howToWriteANumber,
  ],
  [
    "a held part that also goes on another one",
    (part) => Object.assign(part, { goesOn: { "adafruit-neokey-1x4": 1 } }),
    "Only a loose part can go on another one. The case holds this one.",
  ],
  [
    "a link that isn't https",
    (part) =>
      Object.assign(part.millimetres.width, { datasheet: "http://example.com/datasheet.pdf" }),
    "Add the https link to the page of the maker's datasheet that gives this number.",
  ],
  [
    "a number without the datasheet's words",
    (part) => Object.assign(part.millimetres.width, { says: " " }),
    "Copy the words from the datasheet that give this number.",
  ],
  ["a bare number", (part) => Object.assign(part.millimetres, { width: 17.8 }), howToWriteANumber],
  [
    "an empty number with no reason",
    (part) => Object.assign(part.millimetres, { width: { value: null } }),
    howToWriteANumber,
  ],
  [
    "a part with one shop",
    (part) => Reflect.deleteProperty(part.shops, "DigiKey"),
    "List at least two shops that sell this part.",
  ],
  [
    "a picture from somewhere else",
    (part) => (part.picture = "https://example.com/board.webp"),
    'Name a picture we made, like "pictures/knob.webp". If there isn\'t one yet, write {"missing": "why"}.',
  ],
  [
    "a part with no price",
    (part) => Reflect.deleteProperty(part, "price"),
    'Write the price as {"usDollars": 9.95, "shop": "one of the shops above", "read": "2027-01-02"}, for one of it or one pack. If no shop shows one in US dollars, write {"missing": "why"}.',
  ],
  [
    "a price from a shop with no link",
    (part) => (part.price = { usDollars: 5, shop: "Somewhere", read: "2027-01-02" }),
    'There is no link for the shop "Somewhere".',
  ],
  ["a pin described twice", (part) => part.pins[0]!.names.push("GND"), '"GND" is described twice.'],
  [
    "a plug with a pin nobody described",
    (part) => part.plugs["USB-C"]!.pins.push("D+"),
    'Nothing here says what "D+" does.',
  ],
  [
    "a pin nothing can reach",
    (part) => {
      part.loosePins.splice(part.loosePins.indexOf("A3"), 1);
      Reflect.deleteProperty(held(part).loosePins, "A3");
    },
    '"A3" isn\'t a loose pin or in a plug, so nothing can reach it.',
  ],
  [
    "a part that doesn't say how it sits in a case",
    (part) => Reflect.deleteProperty(part, "inCase"),
    'Say how this part sits in a case, as parts/README.md explains, or write "loose" if nothing holds it, like a cable.',
  ],
  [
    "a socket with no position",
    (part) => Reflect.deleteProperty(held(part).sockets, "USB-C"),
    'Say where the "USB-C" socket sits.',
  ],
  [
    "a position for a plug the part doesn't have",
    (part) => (held(part).sockets.HDMI = held(part).sockets["USB-C"]!),
    'There is no plug called "HDMI".',
  ],
  [
    "a loose pin with no position",
    (part) => Reflect.deleteProperty(held(part).loosePins, "A3"),
    'Say where the loose pin "A3" sits.',
  ],
  [
    "a position for a loose pin the part doesn't have",
    (part) => (held(part).loosePins.A9 = held(part).loosePins.A3!),
    'There is no loose pin called "A9".',
  ],
  [
    "a wire that doesn't say what is on its ends",
    (part) => {
      part.pins.push({ does: "carries", names: ["wire"], maxAmps: part.millimetres.width });
      part.loosePins.push("wire");
      held(part).loosePins.wire = held(part).loosePins.A3!;
    },
    'Name what is on the wire\'s ends, from plugs/sizes.json. Write "bare" for a wire you solder.',
  ],
  [
    "a model that is too small",
    (part) => (part.model = [{ from: [0, 0, 0], to: [17.8, 20, 5.87], colour: "#1d2530" }]),
    "The model's depth goes from 0 to 20 mm. It has to go from 0 to 21.7.",
  ],
  [
    "a model with a shape inside out",
    (part) =>
      (part.model = [
        { from: [0, 0, 0], to: [17.8, 21.7, 5.87], colour: "#1d2530" },
        { from: [5, 5, 4], to: [9, 9, 2], colour: "#1d2530" },
      ]),
    'Every number in "to" has to be bigger than the one in "from".',
  ],
  [
    "a part with no model",
    (part) => Reflect.deleteProperty(part, "model"),
    'List the shapes this part is made of, as parts/README.md explains. If its size isn\'t known, write {"missing": "why"}.',
  ],
  [
    "a shaft that sticks out of a part lying down",
    (part) => (held(part).sticksOut = part.millimetres.height),
    "Only a part whose top faces out can stick out through the wall.",
  ],
  [
    "an opening on a side that faces in",
    (part) =>
      held(part).openings.push({
        at: held(part).sockets["STEMMA QT"]!,
        across: part.millimetres.width,
      }),
    "Openings go on the side that faces out, which is the back.",
  ],
])("says what is wrong with %s", (_, change, reason) => {
  expect(problemsAfter(change)).toEqual([reason]);
});
