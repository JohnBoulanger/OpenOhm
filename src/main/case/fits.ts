import type { Manifold } from "manifold-3d";
import type { Gadget } from "../../gadget/gadget";
import { missingIn } from "../../gadget/library";
import type { Part, PlugSizes, Spot } from "../../gadget/part";
import { apart, grip } from "./case";
import {
  axisOf,
  caseSize,
  facing,
  gripped,
  innerWall,
  mm,
  placedParts,
  play,
  plugPlay,
  postFor,
  putOnWall,
  sizeOf,
  standsOnEdge,
  wayOut,
  type Frame,
  type Placed,
  type Vec,
} from "./place";
import type { Kit } from "./shapes";

type Found = { problems: string[]; unmeasured: string[] };

const tiny = 0.02;
const searchFor = 5;

// A wire runs straight for twice its thickness, then bends no tighter than twice its thickness: https://workmanship.nasa.gov/lib/insp/2%20books/links/sections/Appendix.html
export const roomToTurn = (wire: number) => 5 * wire;

const shown = (millimetres: number) => `${Math.round(millimetres * 10) / 10} mm`;
const exact = (millimetres: number) => `${Math.round(millimetres * 100) / 100} mm`;

function depth(shape: Manifold) {
  if (shape.isEmpty() || shape.volume() < tiny ** 2) return 0;
  const depths = shape.decompose().map((piece) => {
    const { min, max } = piece.boundingBox();
    return Math.min(...max.map((n, axis) => n - min[axis]!));
  });
  const deepest = Math.max(...depths);
  return deepest > tiny ? deepest : 0;
}

type Library = Partial<Record<string, Part>>;
type Plug = PlugSizes[string];
type Box = { name: string; shape: Manifold };
type Room = { one: Placed; frame: Frame; whole: Manifold; solid: Manifold; around: Manifold };

function roomFor(one: Placed, gadget: Gadget, placed: Placed[], k: Kit): Room {
  const { part, held } = one;
  const frame = putOnWall(one, innerWall(gadget, placed, one.place.wall));
  const size = sizeOf(part);
  const whole = k.box([0, 0, 0], size);
  const board = k.box([0, 0, mm(held.board.bottom)], [size[0], size[1], mm(held.board.top)]);

  const beside = axisOf(facing[held.outward].right);
  const covered = (axis: number) => (standsOnEdge(one) ? axis === beside : axis !== 2);
  const middle = [0, 1, 2].map((axis) => (covered(axis) ? grip.edge + play : 0)) as Vec;
  const ungripped = k.box(middle, size.map((n, axis) => n - middle[axis]!) as Vec);
  const posts = held.screwHoles.map(({ fromLeft, fromFront, across }) =>
    k.rod(2, [mm(fromLeft), mm(fromFront), 0], -1, size[2] + 1, postFor(mm(across)) + play),
  );
  const free = gripped(one) ? ungripped : whole.subtract(k.Manifold.union(posts));

  const { out } = facing[held.outward];
  const offTheWall = whole.translate(out.map((n) => -n * play) as Vec);
  const around = (gripped(one) ? free.add(board) : free).intersect(offTheWall);
  const [inPlace, solid, apartFromWall] = [whole, free.add(board), around].map((shape) =>
    k.place(shape, frame),
  ) as [Manifold, Manifold, Manifold];
  return { one, frame, whole: inPlace, solid, around: apartFromWall };
}

function checkRoom({ one, whole, solid, around }: Room, plastic: Box[], hull: Manifold) {
  const label = `parts.${one.name}: The ${one.part.name}`;
  const beyond = depth(whole.subtract(hull));
  if (beyond) {
    const [part, space] = [whole.boundingBox(), hull.boundingBox()];
    const past = part.max.map((n, axis) =>
      Math.max(n - space.max[axis]!, space.min[axis]! - part.min[axis]!),
    );
    return [`${label} sticks out of the case by ${shown(Math.max(beyond, ...past))}.`];
  }
  return plastic.flatMap(({ name, shape }) => {
    const overlap = depth(solid.intersect(shape));
    if (overlap) return [`${label} runs into ${name} by ${shown(overlap)}.`];
    const gap = around.minGap(shape, searchFor);
    return gap < play - tiny
      ? [`${label} is ${exact(gap)} from ${name}. It needs at least ${play} mm.`]
      : [];
  });
}

function checkNeighbours(rooms: Room[]) {
  return rooms.flatMap((room, index) =>
    rooms.slice(index + 1).flatMap((other) => {
      const label = `parts.${room.one.name}: The ${room.one.part.name}`;
      const overlap = depth(room.whole.intersect(other.whole));
      if (overlap) return [`${label} runs into the ${other.one.part.name} by ${shown(overlap)}.`];
      const gap = room.whole.minGap(other.whole, searchFor);
      return gap < apart - tiny
        ? [`${label} is ${exact(gap)} from the ${other.one.part.name}. Leave at least ${apart} mm.`]
        : [];
    }),
  );
}

function outOf({ one, frame }: Room, spot: Spot, { width, height }: Plug, by: number, k: Kit) {
  const { start, sign } = wayOut(one.part, spot);
  return k.place(k.inFrontOf(spot, mm(width), mm(height), start, start + sign * by), frame);
}

const pastTheCase = (gadget: Gadget) => 2 * Math.hypot(...caseSize(gadget));

function checkPlugHoles(room: Room, gadget: Gadget, plastic: Box[], plugs: PlugSizes, k: Kit) {
  const { name, part, held } = room.one;
  const found: Found = { problems: [], unmeasured: [] };
  for (const [socket, spot] of Object.entries(held.sockets)) {
    if (spot.side !== held.outward) continue;
    const fits = part.plugs[socket]!.fits;
    const size = plugs[fits];
    const missing = size
      ? missingIn({ width: size.width, height: size.height }, `"${fits}"`)
      : [`OpenOhm doesn't know how big a ${fits} plug is.`];
    found.unmeasured.push(...missing.map((reason) => `parts.${name}: ${reason}`));
    if (!size || missing.length > 0) continue;

    const plug = outOf(room, spot, size, pastTheCase(gadget), k);
    const gap = Math.min(...plastic.map(({ shape }) => plug.minGap(shape, searchFor)));
    if (gap < plugPlay - tiny)
      found.problems.push(
        `parts.${name}: The hole for the ${fits} plug leaves ${exact(gap)} around it. It needs at least ${plugPlay} mm.`,
      );
  }
  return found;
}

function leavesStraight(
  room: Room,
  socket: string,
  rooms: Room[],
  gadget: Gadget,
  plastic: Box[],
  plugs: PlugSizes,
  k: Kit,
) {
  const { part, held } = room.one;
  const [spot, size] = [held.sockets[socket], plugs[part.plugs[socket]?.fits ?? ""]];
  if (!spot || !size || missingIn(size, "").length > 0) return false;
  const plug = outOf(room, spot, size, pastTheCase(gadget), k);
  return (
    plastic.every(({ shape }) => plug.minGap(shape, searchFor) >= plugPlay - tiny) &&
    rooms.every((other) => other === room || plug.intersect(other.whole).isEmpty())
  );
}

function checkCables(
  gadget: Gadget,
  library: Library,
  rooms: Room[],
  plastic: Box[],
  k: Kit,
  plugs: PlugSizes,
) {
  const found: Found = { problems: [], unmeasured: [] };
  for (const [name, { from, to, cable }] of Object.entries(gadget.connections)) {
    const label = `connections.${name}`;
    const unsure = (reason: string) => found.unmeasured.push(`${label}: ${reason}`);
    const ends = [from, to].map((end) => {
      const dot = end.indexOf(".");
      const pin = end.slice(dot + 1);
      const room = rooms.find(({ one }) => one.name === end.slice(0, dot));
      const { sockets, loosePins } = room?.one.held ?? {};
      return { end, pin, room, spot: sockets?.[pin] ?? loosePins?.[pin] };
    });
    const inside = ends.flatMap(({ end, pin, room, spot }) =>
      room && spot?.side !== room.one.held.outward ? [{ end, pin, room, spot }] : [],
    );
    if (inside.length === 0) continue;
    const [only, second] = inside;
    if (only && !second && !leavesStraight(only.room, only.pin, rooms, gadget, plastic, plugs, k))
      unsure(`OpenOhm can't tell how the cable gets from "${from}" to "${to}" through the case.`);

    const wire = library[gadget.parts[cable ?? ""]?.library ?? ""];
    const missing = wire
      ? missingIn(wire.millimetres, wire.name)
      : ["OpenOhm doesn't know which cable this is."];
    missing.forEach(unsure);
    if (!wire || missing.length > 0) continue;

    const reaches = inside.flatMap(({ end, pin, room, spot }) => {
      if (!spot) {
        unsure(`OpenOhm doesn't know where "${end}" is on the ${room.one.part.name}.`);
        return [];
      }
      const fits = room.one.part.plugs[pin]?.fits ?? wire.wireEnds;
      if (!fits) {
        unsure(`OpenOhm doesn't know what is on the ends of the ${wire.name}.`);
        return [];
      }
      const { depth: width, height } = wire.millimetres;
      const bare = fits === "bare";
      const size: Plug | undefined = bare ? { width, height } : plugs[fits];
      const { length } = size ?? {};
      if (!size || (!length && !bare)) {
        unsure(`OpenOhm doesn't know how big a ${fits} plug is.`);
        return [];
      }
      const unknown = missingIn(size, `"${fits}"`);
      unknown.forEach(unsure);
      if (unknown.length > 0) return [];

      const by = (length ? mm(length) : 0) + roomToTurn(mm(wire.millimetres.height));
      const shape = outOf(room, spot, size, by, k);
      const others = rooms
        .filter((other) => other !== room)
        .map(({ one, whole }) => ({ name: `the ${one.part.name}`, shape: whole }));
      for (const thing of [...plastic, ...others]) {
        const blocked = shape.intersect(thing.shape);
        if (depth(blocked))
          found.problems.push(
            `${label}: The cable needs ${shown(by)} of room at "${end}", and ${thing.name} leaves ${shown(room.whole.minGap(blocked, by))}.`,
          );
      }
      const { min, max } = shape.boundingBox();
      return [{ by, middle: min.map((n, axis) => (n + max[axis]!) / 2) }];
    });

    const [one, other] = reaches;
    if (!one || !other) continue;
    const needs =
      (one.by + other.by) / 2 +
      one.middle.reduce((sum, n, axis) => sum + Math.abs(n - other.middle[axis]!), 0);
    const shortest = mm(wire.millimetres.width);
    if (needs > shortest)
      found.problems.push(
        `${label}: The cable has to go about ${shown(needs)}, and it can be as short as ${shown(shortest)}.`,
      );
  }
  return found;
}

export function checkFit(
  gadget: Gadget,
  library: Library,
  plugs: PlugSizes,
  plastic: Box[],
  k: Kit,
) {
  const { placed, problems } = placedParts(gadget, library);
  const rooms = placed.map((one) => roomFor(one, gadget, placed, k));
  const half = caseSize(gadget).map((n) => n / 2) as Vec;
  const hull = k.Manifold.hull(plastic.map(({ shape }) => shape)).intersect(
    k.box(half.map((n) => -n) as Vec, half),
  );
  const holes = rooms.map((room) => checkPlugHoles(room, gadget, plastic, plugs, k));
  const cables = checkCables(gadget, library, rooms, plastic, k, plugs);
  return {
    problems: [
      ...rooms.flatMap((room) => checkRoom(room, plastic, hull)),
      ...checkNeighbours(rooms),
      ...holes.flatMap((hole) => hole.problems),
      ...cables.problems,
    ],
    unmeasured: [...problems, ...holes.flatMap((hole) => hole.unmeasured), ...cables.unmeasured],
  };
}
