import { readdirSync } from "node:fs";
import { expect, test } from "vitest";
import { openGadget } from "../../gadget/gadget";
import { library, plugSizes } from "../../gadget/parts";
import { everyCheck } from "../case/everyCheck";
import { readFiles } from "./files";

async function reasonsAgainst(folder: string) {
  const files = Object.entries(readFiles(`samples/${folder}`));
  const opened = openGadget(
    Object.fromEntries(files.map(([path, bytes]) => [path, Buffer.from(bytes).toString()])),
  );
  return "problems" in opened ? opened.problems : everyCheck(opened.gadget, library, plugSizes);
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
    expect(await reasonsAgainst(name)).toEqual([]);
    expect(await reasonsAgainst(`broken/${name}`)).toEqual(reasons);
  },
);
