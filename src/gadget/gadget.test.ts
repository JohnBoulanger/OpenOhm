import { expect, test } from "vitest";
import { latestFormat, openGadget, type Gadget } from "./gadget";

const everyFile = import.meta.glob<string>("./examples/**/*.{json,py,png}", {
  eager: true,
  query: "?raw",
  import: "default",
});

function folder(name: string) {
  const start = `./examples/${name}/`;
  return Object.fromEntries(
    Object.entries(everyFile)
      .filter(([path]) => path.startsWith(start))
      .map(([path, text]) => [path.slice(start.length), text]),
  );
}

const pot = folder("thirsty-plant-pot");

function problemsAfter(change: (gadget: Gadget) => void) {
  const gadget = JSON.parse(pot["gadget.json"] ?? "") as Gadget;
  change(gadget);
  const opened = openGadget({ ...pot, "gadget.json": JSON.stringify(gadget) });
  return "problems" in opened ? opened.problems : [];
}

test.each([
  ["light", "weather-lamp"],
  ["sensor", "thirsty-plant-pot"],
  ["button", "shortcut-pad"],
])("opens a %s gadget", (_, name) => {
  expect(openGadget(folder(name))).toHaveProperty("gadget");
});

test("a gadget from a newer OpenOhm asks for an update", () => {
  expect(problemsAfter((gadget) => Object.assign(gadget, { format: latestFormat + 1 }))).toEqual([
    "This gadget was made with a newer OpenOhm (format 2). Update OpenOhm to open it.",
  ]);
});

test("a folder without a readable gadget.json says so", () => {
  expect(openGadget({})).toEqual({ problems: ["This folder has no gadget.json."] });
  expect(openGadget({ "gadget.json": "{" })).toEqual({
    problems: [
      expect.stringMatching(/^gadget\.json isn't finished or has a typing mistake\./) as string,
    ],
  });
});

test.each<[string, (gadget: Gadget) => void, string]>([
  [
    "a missing name",
    (gadget) => Reflect.deleteProperty(gadget, "name"),
    "name: This is missing. It should be words in quotes.",
  ],
  [
    "a field OpenOhm doesn't have",
    (gadget) => Object.assign(gadget, { price: 40 }),
    'OpenOhm doesn\'t know "price". Check the spelling or take it out.',
  ],
  [
    "a wire colour that doesn't exist",
    (gadget) => Object.assign(gadget.connections["face-to-probe"]!, { colour: "plaid" }),
    'connections.face-to-probe.colour: This should be one of "red", "black", "white", "yellow", "orange", "green", "blue", "purple", "brown", "grey".',
  ],
  [
    "a case shape that doesn't exist",
    (gadget) => Object.assign(gadget.case, { shape: "banana" }),
    "case.shape: OpenOhm doesn't know this shape.",
  ],
  [
    "a case with no height",
    (gadget) => (gadget.case.millimetres.height = 0),
    "case.millimetres.height: This has to be more than zero.",
  ],
  [
    "a password in the file",
    (gadget) =>
      Object.assign(gadget.settings, { wifi: { kind: "secret", name: "Wi-Fi", value: "hunter2" } }),
    'settings.wifi: OpenOhm doesn\'t know "value". Check the spelling or take it out.',
  ],
  [
    "a file outside the gadget's folder",
    (gadget) => (gadget.parts["face"]!.shows = "pictures/../../secret.png"),
    'parts.face.shows: Name a file in this gadget\'s pictures folder, like "pictures/smile.png".',
  ],
  [
    "a picture that isn't there",
    (gadget) => (gadget.parts["face"]!.shows = "pictures/wink.png"),
    "parts.face.shows: The file \"pictures/wink.png\" isn't in this gadget's folder.",
  ],
  [
    "one entry for two wired parts",
    (gadget) => (gadget.parts["probe"]!.count = 2),
    "parts.probe.count: Each part that is wired up or sits on a wall needs its own entry. Only loose things like screws can share one.",
  ],
  [
    "a wire to a part that isn't there",
    (gadget) => (gadget.connections["face-to-probe"]!.to = "prob.STEMMA"),
    'connections.face-to-probe.to: There is no part called "prob". The parts are "brain", "face", "probe", "face-cable", "probe-cable", "power".',
  ],
  [
    "a wire that goes nowhere",
    (gadget) => (gadget.connections["power-to-brain"]!.to = "power.USB-C"),
    'connections.power-to-brain: Both ends are "power.USB-C".',
  ],
  [
    "a slider past its end",
    (gadget) => Object.assign(gadget.settings["brightness"]!, { value: 120 }),
    "settings.brightness: 120 isn't between 5 and 100.",
  ],
  [
    "code lines that aren't there",
    (gadget) => (gadget.code[2]!.lines = [50, 90]),
    'code.2.lines: 50 to 90 isn\'t in "code/code.py", which has 50 lines.',
  ],
  [
    "a wire that no step connects",
    (gadget) => gadget.steps.pop(),
    'steps: The connection "power-to-brain" is in no step. It should be in exactly one.',
  ],
])("says what is wrong with %s", (_, change, reason) => {
  expect(problemsAfter(change)).toEqual([reason]);
});
