import type { Gadget } from "../../gadget/gadget";
import type { Part, PlugSizes } from "../../gadget/part";
import { shareToUse } from "../../gadget/power";
import { closing } from "../case/case";
import { roomToTurn } from "../case/fits";
import {
  axisOf,
  dot,
  facing,
  mm,
  readSpot,
  sizeOf,
  turned,
  wallThickness,
  wayOut,
  type Side,
  type Vec,
} from "../case/place";
import { addScrews } from "../case/screws";

type Library = Partial<Record<string, Part>>;
type Held = Exclude<Part["inCase"], "loose">;
type Fact = { value: number | null };

const walls = Object.keys(facing) as Side[];
const round = (number: number) => Math.round(number * 10) / 10;
const amount = ({ value }: Fact, unit: string) => (value === null ? "unknown" : `${value} ${unit}`);
const between = ({ min, max }: { min: Fact; max: Fact }, unit: string) =>
  min.value === max.value ? amount(min, unit) : `${amount(min, unit)} to ${amount(max, unit)}`;

export function whyNotInACase(id: string, library: Library): string[] {
  const part = library[id];
  if (!part || part.inCase === "loose") return [];
  const alone: Gadget = {
    format: 1,
    name: part.name,
    about: part.does,
    parts: {
      it: {
        library: id,
        name: part.name,
        does: part.does,
        place: { wall: "top", right: 0, up: 0, turn: 0 },
      },
    },
    connections: {},
    case: { shape: "box", colour: "white", millimetres: { width: 300, depth: 300, height: 300 } },
    settings: {},
    code: [],
    steps: [],
  };
  const added = addScrews(alone, library);
  return "problems" in added
    ? added.problems.map((problem) => problem.replace(/^parts\.it: /, ""))
    : [];
}

function describePins(group: Part["pins"][number]) {
  switch (group.does) {
    case "power in":
      return `takes power, ${between(group.volts, "V")}, and can draw ${amount(group.maxAmps, "A")}`;
    case "power out": {
      const { maxAmps, partUses, volts } = group;
      const kept = partUses === "nothing" ? 0 : partUses.value;
      const spare =
        maxAmps.value === null || kept === null
          ? "an unknown amount"
          : `${Math.round((maxAmps.value - kept) * shareToUse * 1000) / 1000} A`;
      return `gives ${amount(volts, "V")}, with ${spare} for all other parts together`;
    }
    case "ground":
      return "ground";
    case "carries":
      return `carries up to ${Math.round((group.maxAmps.value ?? 0) * shareToUse * 1000) / 1000} A`;
    case "signal":
      return [
        group.sends && `sends ${between(group.sends, "V")}`,
        group.reads &&
          `reads a signal from ${amount(group.reads.onFrom, "V")} up, never more than ${amount(group.reads.max, "V")}`,
      ]
        .filter(Boolean)
        .join(", ");
  }
}

function describePart(id: string, part: Part, library: Library) {
  const title = `${id}: ${part.name}. ${part.does}`;
  if (whyNotInACase(id, library).length > 0)
    return `${title} DON'T USE IT: OpenOhm's cases can't hold it yet.`;
  const plugs = Object.entries(part.plugs).map(
    ([name, { fits, is, pins }]) => `  Plug "${name}": a ${fits} ${is} with ${pins.join(", ")}`,
  );
  return [
    `${title} ${part.inCase === "loose" ? "Loose, so the case doesn't hold it." : "Sits in the case."}`,
    ...plugs,
    ...(part.loosePins.length > 0 ? [`  Single pins: ${part.loosePins.join(", ")}`] : []),
    ...part.pins.map((group) => `  ${group.names.join(", ")}: ${describePins(group)}`),
  ].join("\n");
}

export const describeLibrary = (library: Library) =>
  `The parts library. These are the only parts there are.\n\n${Object.entries(library)
    .flatMap(([id, part]) => (part && !part.screw ? [describePart(id, part, library)] : []))
    .join("\n\n")}`;

const turns = [0, 90, 180, 270] as const;

const edgeRule = (["top", "front", "left"] as const)
  .map((main) => {
    const { out, opposite } = facing[main];
    const places = walls
      .filter((wall) => wall !== main && wall !== opposite)
      .map((wall) => {
        const flat = turns.filter(
          (turn) => axisOf(turned({ wall, turn, right: 0, up: 0 }).up) === axisOf(out),
        );
        return `${wall} with turn ${flat.join(" or ")}`;
      });
    return `- Main wall ${main} or ${opposite}: ${places.join(", ")}.`;
  })
  .join("\n");

function wayItOpens(held: Held, side: Side) {
  const { right, up, opposite } = facing[held.outward];
  if (side === held.outward) return "opens through the wall";
  if (side === opposite) return "opens into the case";
  const [across, along] = [dot(facing[side].out, right), dot(facing[side].out, up)];
  if (across) return `opens to the ${across > 0 ? "right" : "left"}`;
  return along > 0 ? "opens upwards" : "opens downwards";
}

function describePlacing(name: string, part: Part, held: Held, plugs: PlugSizes) {
  const size = sizeOf(part);
  const { right, up, out } = facing[held.outward];
  const [across, along, deep] = [right, up, out].map((way) => size[axisOf(way)]!) as Vec;
  const gap = held.gap ? mm(held.gap) : 0;
  const sockets = Object.entries(held.sockets).map(([socket, spot]) => {
    const at = size.map((n) => n / 2) as Vec;
    for (const one of readSpot(spot)) at[one.axis] = one.at;
    const edge = wayOut(part, spot);
    at[edge.axis] = edge.start;
    const from = at.map((n, axis) => n - size[axis]! / 2) as Vec;
    const fits = plugs[part.plugs[socket]?.fits ?? ""];
    const big = fits ? `, for a plug ${mm(fits.width)} by ${mm(fits.height)} mm` : "";
    return `  Socket "${socket}" ${wayItOpens(held, spot.side)}, ${round(dot(from, right))} right and ${round(dot(from, up))} up of its middle${big}.`;
  });
  const kind =
    held.outward === "top" || held.outward === "bottom"
      ? held.screwHoles.length > 1
        ? "A flat part with screws: main wall, or the wall opposite it."
        : "A flat part without screws."
      : "An edge part: it stands out from a side wall. The case holds it by its two sides, so keep 3 mm free beside it.";
  return [
    `${name} (${part.name}): ${kind} With turn 0 it covers ${round(across)} mm across and ${round(along)} mm up the wall, and reaches ${round(deep + gap)} mm into the case.`,
    ...sockets,
  ].join("\n");
}

export function describeCase(gadget: Gadget, library: Library, plugs: PlugSizes) {
  const parts = Object.entries(gadget.parts).flatMap(([name, { library: id }]) => {
    const part = library[id];
    return part && part.inCase !== "loose" ? [describePlacing(name, part, part.inCase, plugs)] : [];
  });
  const cables = Object.entries(gadget.connections).flatMap(([name, { from, to, cable }]) => {
    const wire = library[gadget.parts[cable ?? ""]?.library ?? ""];
    if (!wire) return [];
    const fits =
      library[gadget.parts[from.slice(0, from.indexOf("."))]?.library ?? ""]?.plugs[
        from.slice(from.indexOf(".") + 1)
      ]?.fits;
    const long = plugs[fits ?? ""]?.length?.value ?? 0;
    const room = long + roomToTurn(wire.millimetres.height.value ?? 0);
    return [
      `${name}, from "${from}" to "${to}": needs ${round(room)} mm free straight out from each socket, and can go ${wire.millimetres.width.value ?? "?"} mm in all.`,
    ];
  });
  const corner = closing.fromEdge + closing.post;
  return [
    `The case is measured on the outside. Its walls are ${wallThickness} mm thick. A screw post fills each corner, up to ${corner} mm from the two outside edges, all the way from the main wall to the opening.`,
    "",
    "Parts to place:",
    ...parts,
    "",
    "Cables:",
    ...cables,
    "",
    "Where an edge part can go, so that it lies flat when the case is open:",
    edgeRule,
  ].join("\n");
}
