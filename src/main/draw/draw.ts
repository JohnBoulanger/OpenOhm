import type { Gadget } from "../../gadget/gadget";
import type { Part, PlugSizes, Shape } from "../../gadget/part";
import { makeCase, type Case } from "../case/case";
import {
  add,
  axisOf,
  facing,
  innerWall,
  placedParts,
  putOnWall,
  readSpot,
  scale,
  sizeOf,
  type Frame,
  type Side,
  type Vec,
} from "../case/place";
import { takeApart } from "./apart";

type Light = { middle: Vec; right: Vec; up: Vec; out: Vec; round: boolean };

export type Thing = {
  name: string;
  shapes: Shape[];
  copies: Frame[];
  size: Vec;
  sits: "in the case" | "on a part" | "on the floor";
  stacked: number;
  lights: Light[];
  shows?: string;
};

type Library = Partial<Record<string, Part>>;
type Standing = Pick<Thing, "sits" | "stacked"> & { part: Part; frames: Frame[] };

const onTheFloor: Frame = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], move: [0, 0, 0] };

export const inside = ({ x, y, z }: Frame, v: Vec) =>
  add(add(scale(x, v[0]), scale(y, v[1])), scale(z, v[2]));

const shapesOf = ({ model }: Part) => (Array.isArray(model) ? model : []);
const sizeOfModel = (part: Part) =>
  [0, 1, 2].map((axis) => Math.max(0, ...shapesOf(part).map(({ to }) => to[axis]!))) as Vec;

const isLongAndThin = (part: Part) => {
  const [length, width, height] = sizeOfModel(part);
  return length > 10 * Math.max(width, height);
};

const middleOf = (spot: Parameters<typeof readSpot>[0]) => {
  const middle: Vec = [0, 0, 0];
  for (const { axis, at } of readSpot(spot)) middle[axis] = at;
  return middle;
};

function seatsOn({ part, frames }: Standing, above: Part, height: number): Frame[] {
  const [width, depth] = sizeOfModel(above);
  const middles =
    part.inCase === "loose"
      ? [scale(sizeOfModel(part), 0.5)]
      : part.inCase.openings.map(({ at }) => middleOf(at));
  return frames.flatMap((frame) =>
    middles.map(([x, y]) => ({
      ...frame,
      move: add(frame.move, inside(frame, [x - width / 2, y - depth / 2, height])),
    })),
  );
}

function sitOnOthers(gadget: Gadget, library: Library, standing: Map<string, Standing>) {
  const waiting = new Map(
    Object.entries(gadget.parts).filter(([name, one]) => {
      return !standing.has(name) && library[one.library]?.goesOn;
    }),
  );
  const seats = new Map<string, { frame: Frame; stacked: number }[]>();
  for (let before = -1; before !== waiting.size;) {
    before = waiting.size;
    for (const [name, { library: id, count }] of waiting) {
      const part = library[id]!;
      const free =
        seats.get(id) ??
        [...standing].flatMap(([under, spot]) => {
          const height = part.goesOn?.[gadget.parts[under]!.library];
          if (height === undefined) return [];
          return seatsOn(spot, part, height).map((frame) => ({ frame, stacked: spot.stacked + 1 }));
        });
      if (free.length === 0) continue;
      const sharing = [...waiting.values()].filter((other) => other.library === id).length;
      const taken = free.splice(0, count ?? Math.ceil(free.length / sharing));
      seats.set(id, free);
      const stacked = Math.max(...taken.map((seat) => seat.stacked));
      const frames = taken.map((seat) => seat.frame);
      standing.set(name, { part, frames, sits: "on a part", stacked });
      waiting.delete(name);
    }
  }
}

function lightsOf({ part, frames }: Standing): Light[] {
  if (part.inCase === "loose") return [];
  const { outward, openings } = part.inCase;
  const { right, up, out } = facing[outward];
  const axis = axisOf(out);
  return frames.flatMap((frame) =>
    openings.flatMap((opening) => {
      const round = "across" in opening;
      const { value: width } = round ? opening.across : opening.width;
      const { value: height } = round ? opening.across : opening.height;
      if (width === null || height === null) return [];
      const middle = middleOf(opening.at);
      middle[axis] = out[axis]! > 0 ? sizeOf(part)[axis]! : 0;
      return {
        middle: add(frame.move, inside(frame, middle)),
        right: inside(frame, scale(right, width / 2)),
        up: inside(frame, scale(up, height / 2)),
        out: inside(frame, out),
        round,
      };
    }),
  );
}

export type Drawing = {
  case: Case & { colour: Gadget["case"]["colour"]; names: Record<"shell" | "lid", Side> };
  things: Thing[];
  apart: ReturnType<typeof takeApart>;
  notDrawn: string[];
};

export async function drawGadget(
  gadget: Gadget,
  library: Library,
  plugSizes: PlugSizes,
): Promise<Drawing | { problems: string[] }> {
  const { placed, problems } = placedParts(gadget, library);
  if (problems.length > 0) return { problems };
  const drawn = await makeCase(gadget, library, plugSizes);
  if ("problems" in drawn) return drawn;

  const standing = new Map<string, Standing>();
  for (const one of placed) {
    const frames = [putOnWall(one, innerWall(gadget, placed, one.place.wall))];
    standing.set(one.name, { part: one.part, frames, sits: "in the case", stacked: 0 });
  }
  sitOnOthers(gadget, library, standing);

  const joined = new Set(
    Object.values(gadget.connections)
      .flatMap(({ from, to }) => [from, to])
      .map((end) => end.slice(0, end.indexOf("."))),
  );
  const things: Thing[] = [];
  const notDrawn: string[] = [];
  for (const [id, { name, library: part, shows }] of Object.entries(gadget.parts)) {
    const made = library[part];
    const standsBeside = made && !isLongAndThin(made) && joined.has(id);
    const spot: Standing | false | undefined =
      standing.get(id) ??
      (standsBeside && { part: made, frames: [onTheFloor], sits: "on the floor", stacked: 0 });
    if (!spot || shapesOf(spot.part).length === 0) notDrawn.push(name);
    else
      things.push({
        name,
        shapes: shapesOf(spot.part),
        copies: spot.frames,
        size: sizeOfModel(spot.part),
        sits: spot.sits,
        stacked: spot.stacked,
        lights: shows && spot.sits === "in the case" ? lightsOf(spot) : [],
        ...(shows && { shows }),
      });
  }

  return {
    case: {
      ...drawn.made,
      colour: gadget.case.colour,
      names: { shell: facing[drawn.made.opens].opposite, lid: drawn.made.opens },
    },
    things,
    apart: takeApart(drawn.made, things),
    notDrawn,
  };
}
