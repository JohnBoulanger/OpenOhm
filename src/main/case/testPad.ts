import encoder from "../../../parts/adafruit-rotary-encoder-qt.json";
import smallBoard from "../../../parts/adafruit-qt-py-rp2040.json";
import cable from "../../../parts/adafruit-stemma-qt-cable.json";
import wireFile from "../../../parts/adafruit-silicone-wire-26awg.json";
import lights from "../../../parts/adafruit-neopixel-ring-16.json";
import keys from "../../../parts/adafruit-neokey-1x4.json";
import board from "../../../parts/adafruit-qt-py-esp32-s3.json";
import sizes from "../../../parts/plugs/sizes.json";
import padFile from "../../gadget/examples/shortcut-pad/gadget.json";
import lampFile from "../../gadget/examples/weather-lamp/gadget.json";
import { openGadget, type Gadget } from "../../gadget/gadget";
import { partSchema, plugSizesSchema, type Part } from "../../gadget/part";

export const fact = (value: number) => ({
  value,
  datasheet: "https://example.com",
  says: "a test",
});

export const plugSizes = plugSizesSchema.parse(sizes);
export const qtPy = partSchema.parse(board);
export const neoKey = partSchema.parse(keys);
export const wire = partSchema.parse(cable);
export const softWire = partSchema.parse(wireFile);
export const ring = partSchema.parse(lights);
export const library: Partial<Record<string, Part>> = {
  "adafruit-qt-py-esp32-s3": qtPy,
  "adafruit-neokey-1x4": neoKey,
  "adafruit-stemma-qt-cable": wire,
  "adafruit-neopixel-ring-16": ring,
  "adafruit-qt-py-rp2040": partSchema.parse(smallBoard),
  "adafruit-rotary-encoder-qt": partSchema.parse(encoder),
  "adafruit-silicone-wire-26awg": {
    ...softWire,
    millimetres: { ...softWire.millimetres, depth: fact(0.8), height: fact(0.8) },
  },
};

function open(file: unknown) {
  const opened = openGadget({ "gadget.json": JSON.stringify(file) });
  if ("problems" in opened) throw new Error(opened.problems.join("\n"));
  return opened.gadget;
}
export const pad = open(padFile);
export const lamp = open(lampFile);

export function changed(change: (gadget: Gadget) => void, from = pad) {
  const gadget = structuredClone(from);
  change(gadget);
  return gadget;
}

export function turnToFront(gadget: Gadget) {
  gadget.case = {
    shape: "box",
    colour: "white",
    millimetres: { width: 120, depth: 50, height: 60 },
  };
  gadget.parts.keys!.place!.wall = "front";
  gadget.parts.brain!.place = { wall: "left", right: 0, up: 0, turn: 90 };
}

type Place = NonNullable<Gadget["parts"][string]["place"]>;
export const withSecondRing = (place: Place) =>
  changed((gadget) => {
    gadget.parts.ring!.place!.up = 15;
    gadget.parts.second = { ...gadget.parts.ring!, place };
    gadget.case = {
      shape: "box",
      colour: "white",
      millimetres: { width: 90, depth: 120, height: 80 },
    };
  }, lamp);

export const padWithKnob = changed((gadget) => {
  gadget.parts.brain!.library = "adafruit-qt-py-rp2040";
  gadget.parts.keys!.place!.right = -25;
  gadget.parts.dial = {
    library: "adafruit-rotary-encoder-qt",
    name: "The dial",
    does: "Turns the volume up and down.",
    place: { wall: "top", right: 45, up: 0, turn: 0 },
  };
  gadget.parts["dial-cable"] = { ...gadget.parts.cable! };
  gadget.connections["keys-to-dial"] = {
    from: "keys.STEMMA QT right",
    to: "dial.STEMMA QT left",
    cable: "dial-cable",
  };
  Object.assign(gadget.case.millimetres, { width: 150 });
});
