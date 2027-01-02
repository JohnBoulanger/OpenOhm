import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { checkGadget } from "../../gadget/check";
import { openGadget } from "../../gadget/gadget";
import { partSchema, plugSizesSchema } from "../../gadget/part";
import { makeCase } from "../case/case";
import { checkCase } from "../case/check";
import { readFiles } from "./files";

const read = (file: string): unknown => JSON.parse(readFileSync(`parts/${file}`, "utf8"));
const library = Object.fromEntries(
  readdirSync("parts")
    .filter((file) => file.endsWith(".json"))
    .map((file) => [file.replace(".json", ""), partSchema.parse(read(file))]),
);
const plugs = plugSizesSchema.parse(read("plugs/sizes.json"));

async function everyCheck(folder: string) {
  const files = Object.entries(readFiles(`samples/${folder}`));
  const opened = openGadget(
    Object.fromEntries(files.map(([path, bytes]) => [path, Buffer.from(bytes).toString()])),
  );
  if ("problems" in opened) return opened.problems;
  const { gadget } = opened;
  const problems = checkGadget(gadget, library);
  const drawn = await makeCase(gadget, library, plugs);
  if ("problems" in drawn) return [...problems, ...drawn.problems];
  const fit = await checkCase(gadget, library, plugs, drawn.made);
  return [...problems, ...fit.problems, ...fit.unmeasured];
}

const samples = {
  "shortcut-pad": [
    'parts.brain: "3V" on "The brain" can give other parts 0.1 A. A fifth of that stays spare, which leaves 0.08 A, but they can draw 0.3 A.',
    'parts.computer-cable: "5V" on "Computer cable" can give other parts 0.5 A. A fifth of that stays spare, which leaves 0.4 A, but they can draw 0.9 A.',
  ],
  "thirsty-plant-pot": [
    'connections.brain-to-face: The cable needs 9 mm of room at "face.STEMMA QT left", and the case leaves 7.2 mm.',
  ],
  "focus-cube": [
    'connections.face-to-beeper, beeper-to-dial: "Second short cable" is used 2 times. Each connection needs its own cable.',
  ],
};

test("every sample has a broken copy", () => {
  const broken = readdirSync("samples/broken");
  const sound = readdirSync("samples").filter((name) => name !== "broken" && name !== "README.md");
  expect(sound.sort()).toEqual(Object.keys(samples).sort());
  expect(broken.sort()).toEqual(sound);
});

test.each(Object.entries(samples))(
  "%s passes every check, and its broken copy says why it fails",
  { timeout: 60_000 },
  async (name, reasons) => {
    expect(await everyCheck(name)).toEqual([]);
    expect(await everyCheck(`broken/${name}`)).toEqual(reasons);
  },
);
