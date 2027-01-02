import { expect, test } from "vitest";
import { checkGadget } from "./check";
import type { Gadget } from "./gadget";
import { partSchema, type Part } from "./part";

const files = import.meta.glob("../../parts/*.json", { eager: true, import: "default" });
const library: Record<string, Part> = Object.fromEntries(
  Object.entries(files).map(([file, part]) => [
    file.replace(/^.*\/|\.json$/g, ""),
    partSchema.parse(part),
  ]),
);

const board = "adafruit-qt-py-rp2040";
const computer = "usb-c-cable-from-computer";
const supply = "raspberry-pi-15w-usb-c-supply";
const small = "adafruit-stemma-qt-cable";

type Join = [from: string, to: string, cable?: string];

function gadget(parts: Record<string, string>, joins: Join[]): Gadget {
  const cables = joins.flatMap(([, , cable], index) =>
    cable ? [[`cable-${index}`, cable] as const] : [],
  );
  const named = [...Object.entries(parts), ...cables].map(([id, part]) => [
    id,
    { library: part, name: id, does: "A test." },
  ]);
  return {
    format: 1,
    name: "Test",
    about: "A test.",
    parts: Object.fromEntries(named) as Gadget["parts"],
    connections: Object.fromEntries(
      joins.map(([from, to, cable], index) => [
        `join-${index}`,
        cable ? { from, to, cable: `cable-${index}` } : { from, to },
      ]),
    ),
    case: { shape: "box", colour: "white", millimetres: { width: 90, depth: 90, height: 60 } },
    settings: {},
    code: [],
    steps: [],
  };
}

const plugIn: Join = ["power.USB-C", "brain.USB-C"];

test.each<[string, Gadget]>([
  [
    "a shortcut pad",
    gadget(
      {
        power: computer,
        brain: board,
        keys: "adafruit-neokey-1x4",
        dial: "adafruit-rotary-encoder-qt",
      },
      [
        plugIn,
        ["brain.STEMMA QT", "keys.STEMMA QT left", small],
        ["keys.STEMMA QT right", "dial.STEMMA QT left", small],
      ],
    ),
  ],
  [
    "a thirsty plant pot",
    gadget(
      {
        power: supply,
        brain: board,
        face: "adafruit-oled-128x64",
        probe: "adafruit-stemma-soil-sensor",
      },
      [
        plugIn,
        ["brain.STEMMA QT", "face.STEMMA QT left", small],
        ["face.STEMMA QT right", "probe.STEMMA", "adafruit-stemma-to-qt-cable"],
      ],
    ),
  ],
  [
    "a focus cube",
    gadget(
      {
        power: supply,
        brain: board,
        face: "adafruit-oled-128x64",
        dial: "adafruit-rotary-encoder-qt",
        beeper: "sparkfun-qwiic-buzzer",
      },
      [
        plugIn,
        ["brain.STEMMA QT", "face.STEMMA QT left", small],
        ["face.STEMMA QT right", "dial.STEMMA QT left", small],
        ["dial.STEMMA QT right", "beeper.Qwiic left", small],
      ],
    ),
  ],
  ["a weather cloud", gadget({ power: supply, brain: "adafruit-fruit-jam" }, [plugIn])],
  [
    "a speaker on the Fruit Jam",
    gadget({ power: supply, brain: "adafruit-fruit-jam", speaker: "adafruit-stemma-speaker" }, [
      plugIn,
      ["brain.STEMMA", "speaker.STEMMA", "adafruit-stemma-3-pin-cable"],
    ]),
  ],
])("the real parts are enough for %s", (_, made) => {
  expect(checkGadget(made, library)).toEqual([]);
});
