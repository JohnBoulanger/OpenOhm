import cable from "../../../parts/adafruit-stemma-qt-cable.json";
import keys from "../../../parts/adafruit-neokey-1x4.json";
import board from "../../../parts/adafruit-qt-py-esp32-s3.json";
import sizes from "../../../parts/plugs/sizes.json";
import padFile from "../../gadget/examples/shortcut-pad/gadget.json";
import { openGadget, type Gadget } from "../../gadget/gadget";
import { partSchema, plugSizesSchema, type Part } from "../../gadget/part";

export const plugSizes = plugSizesSchema.parse(sizes);
export const qtPy = partSchema.parse(board);
export const neoKey = partSchema.parse(keys);
export const wire = partSchema.parse(cable);
export const library: Partial<Record<string, Part>> = {
  "adafruit-qt-py-esp32-s3": qtPy,
  "adafruit-neokey-1x4": neoKey,
  "adafruit-stemma-qt-cable": wire,
};

const opened = openGadget({ "gadget.json": JSON.stringify(padFile) });
if ("problems" in opened) throw new Error(opened.problems.join("\n"));
export const pad = opened.gadget;

export function changed(change: (gadget: Gadget) => void) {
  const gadget = structuredClone(pad);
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
