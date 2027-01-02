import type { Gadget } from "../../gadget/gadget";
import { missingIn } from "../../gadget/library";
import type { Fact, Part, PlugSizes, Spot, sides } from "../../gadget/part";

export type Side = (typeof sides)[number];
export type Vec = [number, number, number];

export const wallThickness = 2;
export const play = 0.2;
export const plugPlay = 0.5;

// A plastic screw wants a post twice its size: https://www.bossard.com/es-es/-/media/bossard-group/website/documents/brochures/brochures-es/delta-pt-en.pdf
export const postFor = (screw: number) => screw;

export const facing: Record<Side, { right: Vec; up: Vec; out: Vec; opposite: Side }> = {
  front: { right: [1, 0, 0], up: [0, 0, 1], out: [0, -1, 0], opposite: "back" },
  back: { right: [-1, 0, 0], up: [0, 0, 1], out: [0, 1, 0], opposite: "front" },
  left: { right: [0, -1, 0], up: [0, 0, 1], out: [-1, 0, 0], opposite: "right" },
  right: { right: [0, 1, 0], up: [0, 0, 1], out: [1, 0, 0], opposite: "left" },
  top: { right: [1, 0, 0], up: [0, 1, 0], out: [0, 0, 1], opposite: "bottom" },
  bottom: { right: [-1, 0, 0], up: [0, 1, 0], out: [0, 0, -1], opposite: "top" },
};

export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const scale = (a: Vec, by: number): Vec => [a[0] * by, a[1] * by, a[2] * by];
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const axisOf = (direction: Vec) => direction.findIndex((n) => Math.abs(n) > 0.5);

export const mm = (fact: Fact) => {
  if (fact.value === null) throw new Error(fact.missing);
  return fact.value;
};

export const sizeOf = ({ millimetres: { width, depth, height }, inCase }: Part): Vec => [
  mm(width),
  mm(depth),
  mm(height) - (inCase !== "loose" && inCase.sticksOut ? mm(inCase.sticksOut) : 0),
];

export function wayOut(part: Part, { side }: Pick<Spot, "side">) {
  const { out } = facing[side];
  const axis = axisOf(out);
  const sign = out[axis]!;
  return { axis, sign, start: sign > 0 ? sizeOf(part)[axis]! : 0 };
}

export function readSpot(spot: Spot): { axis: number; at: number }[] {
  const from = (axis: number, fact: Fact) => ({ axis, at: mm(fact) });
  if ("fromBottom" in spot)
    return [
      "fromLeft" in spot ? from(0, spot.fromLeft) : from(1, spot.fromFront),
      from(2, spot.fromBottom),
    ];
  return [from(0, spot.fromLeft), from(1, spot.fromFront)];
}

export type Placed = {
  name: string;
  part: Part;
  held: Exclude<Part["inCase"], "loose">;
  place: NonNullable<Gadget["parts"][string]["place"]>;
  plugHoles: [name: string, spot: Spot][];
};

function socketsReachedFromOutside(name: string, held: Placed["held"], gadget: Gadget) {
  const leavesTheCase = (socket: string) =>
    Object.values(gadget.connections).some(({ from, to }) => {
      const end = `${name}.${socket}`;
      const other = from === end ? to : to === end ? from : undefined;
      return other !== undefined && !gadget.parts[other.slice(0, other.indexOf("."))]?.place;
    });
  return Object.entries(held.sockets).filter(
    ([socket, { side }]) => side === held.outward || leavesTheCase(socket),
  );
}

export function placedParts(gadget: Gadget, library: Partial<Record<string, Part>>) {
  const problems: string[] = [];
  const placed: Placed[] = [];
  for (const [name, { library: id, place }] of Object.entries(gadget.parts)) {
    if (!place) continue;
    const part = library[id];
    if (!part) problems.push(`parts.${name}: There is no part called "${id}" in the library.`);
    else if (part.inCase === "loose")
      problems.push(`parts.${name}: The ${part.name} is loose, so it can't sit on a wall.`);
    else {
      const reasons = missingIn({ size: part.millimetres, inCase: part.inCase }, part.name);
      problems.push(...reasons.map((reason) => `parts.${name}: ${reason}`));
      const held = part.inCase;
      const plugHoles = socketsReachedFromOutside(name, held, gadget);
      if (reasons.length === 0) placed.push({ name, part, held, place, plugHoles });
    }
  }
  return { placed, problems };
}

export const standsOnEdge = ({ held: { outward } }: Placed) =>
  outward !== "top" && outward !== "bottom";

export const gripped = (one: Placed) => one.held.screwHoles.length < (standsOnEdge(one) ? 1 : 2);

const onRoundSide = (gadget: Gadget, wall: Side) =>
  gadget.case.shape === "round" && wall !== "top" && wall !== "bottom";

export function caseSize({ case: { shape, millimetres } }: Gadget): Vec {
  return shape === "round"
    ? [millimetres.across, millimetres.across, millimetres.height]
    : [millimetres.width, millimetres.depth, millimetres.height];
}

export function opensAt(gadget: Gadget, placed: Placed[]): Side {
  if (gadget.case.shape === "round") return "bottom";
  const area = ({ part }: Placed) => mm(part.millimetres.width) * mm(part.millimetres.depth);
  const [biggest] = placed.filter((one) => !standsOnEdge(one)).sort((a, b) => area(b) - area(a));
  return biggest ? facing[biggest.place.wall].opposite : "bottom";
}

export function turned({ wall, turn }: Placed["place"]) {
  const { right, up, out } = facing[wall];
  const cos = Math.round(Math.cos((turn * Math.PI) / 180));
  const sin = Math.round(Math.sin((turn * Math.PI) / 180));
  return {
    right: add(scale(right, cos), scale(up, -sin)),
    up: add(scale(right, sin), scale(up, cos)),
    out,
  };
}

function reach({ part, held, place }: Placed) {
  const { right, up } = facing[held.outward];
  const across = sizeOf(part)[axisOf(place.turn % 180 === 0 ? right : up)] ?? 0;
  return Math.abs(place.right) + across / 2 + play;
}

export function innerWall(gadget: Gadget, placed: Placed[], wall: Side) {
  const half = (caseSize(gadget)[axisOf(facing[wall].out)] ?? 0) / 2 - wallThickness;
  if (!onRoundSide(gadget, wall)) return half;
  const widest = Math.max(0, ...placed.filter(({ place }) => place.wall === wall).map(reach));
  return Math.sqrt(half ** 2 - widest ** 2);
}

export const wallBehind = ({ held: { thickestWall } }: Placed) =>
  Math.min(wallThickness, thickestWall ? mm(thickestWall) : wallThickness);

export function putOnWall(one: Placed, inner: number) {
  const from = facing[one.held.outward];
  const to = turned(one.place);
  const turn = (v: Vec) =>
    add(
      add(scale(to.right, dot(v, from.right)), scale(to.up, dot(v, from.up))),
      scale(to.out, dot(v, from.out)),
    );
  const size = sizeOf(one.part);
  const gap = one.held.gap ? mm(one.held.gap) : 0;
  const middle = add(scale(size, 0.5), scale(from.out, (size[axisOf(from.out)] ?? 0) / 2 + gap));
  const { right, up, out } = facing[one.place.wall];
  const onWall = add(
    add(scale(right, one.place.right), scale(up, one.place.up)),
    scale(out, inner + wallThickness - wallBehind(one)),
  );
  return {
    x: turn([1, 0, 0]),
    y: turn([0, 1, 0]),
    z: turn([0, 0, 1]),
    move: add(onWall, scale(turn(middle), -1)),
  };
}

export type Frame = ReturnType<typeof putOnWall>;

const facesLid = (wall: Side, opens: Side) =>
  axisOf(facing[wall].out) === axisOf(facing[opens].out);

export function reasonsNot(
  one: Placed,
  gadget: Gadget,
  opens: Side,
  plugSizes: Partial<PlugSizes>,
) {
  const { name, part, held, place, plugHoles } = one;
  const reasons: string[] = [];
  const say = (reason: string) => reasons.push(`parts.${name}: ${reason}`);

  for (const [socket] of plugHoles) {
    const fits = part.plugs[socket]?.fits ?? socket;
    const size = plugSizes[fits];
    if (size) missingIn(size, `"${fits}"`).forEach(say);
    else say(`OpenOhm doesn't know how big a hole a ${fits} plug needs.`);
  }

  if (onRoundSide(gadget, place.wall)) {
    if (held.thickestWall)
      say(`The ${part.name} needs a flat wall, so it can't go on the side of a round case.`);
    if (reach(one) >= caseSize(gadget)[0] / 2 - wallThickness)
      say(`The ${part.name} is too wide for this case.`);
  }

  const lid = facing[opens];
  const coversSocket = (covered: (axis: number) => boolean) => {
    const blocked = Object.entries(held.sockets).find(([, { side }]) =>
      covered(axisOf(facing[side].out)),
    );
    if (gripped(one) && blocked)
      say(
        `The ${part.name} has no screw holes, and holding its edges would cover its "${blocked[0]}" socket.`,
      );
  };

  if (!standsOnEdge(one)) {
    coversSocket((axis) => axis !== 2);
    if (gripped(one) && held.gap && mm(held.gap) > 0)
      say(
        `The ${part.name} has to stay back from the wall, and it has no screw holes to hold it there.`,
      );
    if (gripped(one) && wallBehind(one) < wallThickness && !facesLid(place.wall, opens))
      say(
        `The ${part.name} sits in a thin part of the wall, so it can't slide in. Put it on the ${lid.opposite}.`,
      );
    return reasons;
  }

  if (facesLid(place.wall, opens))
    say(
      `The case opens at the ${opens}, so the ${part.name} can't stand on the ${place.wall}. Put it on another wall.`,
    );
  else if (axisOf(turned(place).up) !== axisOf(lid.out))
    say(`Turn the ${part.name} a quarter, so it lies flat when the case is open.`);

  const beside = axisOf(facing[held.outward].right);
  coversSocket((axis) => axis === beside);
  return reasons;
}
