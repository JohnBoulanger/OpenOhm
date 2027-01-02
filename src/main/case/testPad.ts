import cable from "../../../parts/adafruit-stemma-qt-cable.json";
import lights from "../../../parts/adafruit-neopixel-ring-16.json";
import keys from "../../../parts/adafruit-neokey-1x4.json";
import board from "../../../parts/adafruit-qt-py-esp32-s3.json";
import sizes from "../../../parts/plugs/sizes.json";
import padFile from "../../gadget/examples/shortcut-pad/gadget.json";
import lampFile from "../../gadget/examples/weather-lamp/gadget.json";
import { openGadget, type Gadget } from "../../gadget/gadget";
import { partSchema, plugSizesSchema, type Part } from "../../gadget/part";

export const plugSizes = plugSizesSchema.parse(sizes);
export const qtPy = partSchema.parse(board);
export const neoKey = partSchema.parse(keys);
export const wire = partSchema.parse(cable);
export const ring = partSchema.parse(lights);
export const library: Partial<Record<string, Part>> = {
  "adafruit-qt-py-esp32-s3": qtPy,
  "adafruit-neokey-1x4": neoKey,
  "adafruit-stemma-qt-cable": wire,
  "adafruit-neopixel-ring-16": ring,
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

export const fact = (value: number) => ({
  value,
  datasheet: "https://example.com",
  says: "a test",
});

lamp.connections["ring-power"]!.to = "ring.V+";
lamp.connections["ring-ground"]!.to = "ring.G";
lamp.connections["ring-data"]!.to = "ring.IN";
library["jumper-wires"] = {
  ...wire,
  name: "Test wire",
  millimetres: { ...wire.millimetres, width: fact(150) },
  loosePins: ["wire"],
  wireEnds: "bare",
  plugs: {},
};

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
