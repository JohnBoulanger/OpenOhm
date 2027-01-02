import type { CrossSection, Manifold } from "manifold-3d";
import type { Gadget } from "../../gadget/gadget";
import type { Part, PlugSizes } from "../../gadget/part";
import {
  axisOf,
  caseSize,
  dot,
  facing,
  gripped,
  innerWall,
  mm,
  opensAt,
  placedParts,
  play,
  plugPlay,
  postFor,
  putOnWall,
  readSpot,
  reasonsNot,
  sizeOf,
  standsOnEdge,
  wallBehind,
  wallThickness,
  wayOut,
  type Placed,
  type Side,
  type Vec,
} from "./place";
import { kit, smooth, type Kit, type Piece } from "./shapes";

export type Case = { opens: Side; shell: Piece; lid: Piece };

const smallest = 20;
const corner = 4;
export const skin = 0.8;
const lip = { thick: 1.5, tall: 3 };
// A flat top wider than 10 mm sags while it prints: https://ultimaker.com/learn/design-for-fff-3d-printing-maximize-your-success/
const flatTop = 9;
export const grip = { edge: 0.7, thick: 2, stop: 3 };
const finger = { half: 2, flare: 0.05 };
const headerPitch = 2.54;
export const apart = 1;

// The head is at most 5 mm across and 2.12 mm tall: https://cdn.sparkfun.com/assets/8/c/f/c/d/metric-screws-machine-pan_PRT-28764.pdf
export const closing = {
  across: 2.5,
  head: 5.6,
  headDeep: 2.2,
  pad: 2,
  deep: 9,
  fromEdge: 5,
  post: 3.5,
};

// A plastic screw wants a hole 0.8 times its size: https://www.bossard.com/es-es/-/media/bossard-group/website/documents/brochures/brochures-es/delta-pt-en.pdf
const holeFor = (screw: number) => 0.4 * screw;

type Drawn = Record<"pockets" | "holders" | "cuts" | "fromOtherHalf", Manifold[]> & {
  presses?: Manifold[][];
};

const withAxis = (at: Vec, changes: Record<number, number>) =>
  at.map((n, axis) => changes[axis] ?? n) as Vec;

const holesIn = ({ held }: Placed) =>
  held.screwHoles.map((hole) => ({
    at: [mm(hole.fromLeft), mm(hole.fromFront), 0] as Vec,
    across: mm(hole.across),
  }));

function slopeTop(hole: Manifold, printsUp: Vec, out: number, k: Kit) {
  const { min, max } = hole.boundingBox();
  const up = axisOf(printsUp);
  const across = 3 - up - out;
  const slope = (max[across]! - min[across]! - flatTop) / 2;
  if (up === out || slope <= 0) return hole;
  const top = printsUp[up]! > 0 ? max[up]! + slope : min[up]! - slope;
  return k.Manifold.hull([
    hole,
    k.box(
      withAxis(min, { [up]: (min[up]! + max[up]!) / 2, [across]: min[across]! + slope }),
      withAxis(max, { [up]: top, [across]: max[across]! - slope }),
    ),
  ]);
}

function drawOpenings(
  { part, held, plugHoles }: Placed,
  from: number,
  far: number,
  printsUp: Vec,
  plugs: PlugSizes,
  k: Kit,
) {
  const { axis: out, sign } = wayOut(part, { side: held.outward });
  const to = sign * far;

  const openings = held.openings.map((opening) => {
    if (!("across" in opening))
      return k.inFrontOf(opening.at, mm(opening.width) + play, mm(opening.height) + play, from, to);
    const at: Vec = [0, 0, 0];
    for (const one of readSpot(opening.at)) at[one.axis] = one.at;
    return k.rod(out, at, from, to, mm(opening.across) / 2 + play);
  });
  const sockets = plugHoles.flatMap(([name, spot]) => {
    const size = plugs[part.plugs[name]?.fits ?? ""];
    if (!size) return [];
    const { start, axis, sign } = wayOut(part, spot);
    const hole = k.inFrontOf(
      spot,
      mm(size.width) + 2 * plugPlay,
      mm(size.height) + 2 * plugPlay,
      spot.side === held.outward ? from : start,
      sign * far,
    );
    return [slopeTop(hole, printsUp, axis, k)];
  });
  return [...openings, ...sockets];
}

function drawGrips(one: Placed, far: number, lid: number, printsUp: Vec, k: Kit) {
  const { held } = one;
  const size = sizeOf(one.part);
  const out = held.outward === "top" ? 1 : -1;
  const wall = (out === 1 ? size[2] : 0) + out * (held.gap ? mm(held.gap) : 0);
  const inWall = wall + (out * wallBehind(one)) / 2;
  const back = mm(held.outward === "top" ? held.board.bottom : held.board.top);
  const behind = back - out * play;
  const thick = play + grip.thick;

  type Edge = { axis: 0 | 1; sign: 1 | -1 };
  const beyond = ({ axis, sign }: Edge, by: number) => (sign === 1 ? size[axis] : 0) + sign * by;
  const block = (
    edge: Edge,
    [from, to]: [number, number],
    [low, high]: [number, number],
    along: [number, number] = [-finger.half, finger.half],
  ) => {
    const middle = size[1 - edge.axis]! / 2;
    const at = (by: number, beside: number, z: number) =>
      withAxis([0, 0, z], { [edge.axis]: beyond(edge, by), [1 - edge.axis]: middle + beside });
    return k.box(at(from, along[0], low), at(to, along[1], high));
  };

  const upAxis = axisOf(printsUp);
  const up = Math.sign(printsUp[upAxis]!);
  const reachTo = (tip: Manifold) => {
    const { min, max } = tip.boundingBox();
    const tall = Math.max(...[min, max].map((end) => Math.abs(lid - end[upAxis]!)));
    const foot = lid + (Math.sign(lid - min[upAxis]!) * wallThickness) / 2;
    const wider = (end: Vec, by: number) =>
      withAxis(end.map((n) => n + by * tall * finger.flare) as Vec, { [upAxis]: foot });
    const base = k.box(wider(min, -1), withAxis(wider(max, 1), { [upAxis]: lid }));
    return k.Manifold.hull([tip, base]);
  };
  const edges = (axis: 0 | 1): Edge[] => [
    { axis, sign: 1 },
    { axis, sign: -1 },
  ];

  if (upAxis === 2) {
    const inTheWay = ({ axis, sign }: Edge) =>
      Object.values(held.loosePins).filter((pin) => {
        if (pin.side === held.outward) return false;
        const at = Object.fromEntries(readSpot(pin).map((one) => [one.axis, one.at]));
        const toEdge = sign * (beyond({ axis, sign }, 0) - (at[axis] ?? Infinity));
        const toMiddle = Math.abs((at[1 - axis] ?? Infinity) - size[1 - axis]! / 2);
        return toEdge < grip.edge + headerPitch / 2 && toMiddle < finger.half + headerPitch / 2;
      }).length;
    const pairs = ([0, 1] as const)
      .map(edges)
      .map((pair) => ({ pair, pins: pair.reduce((sum, edge) => sum + inTheWay(edge), 0) }))
      .sort((a, b) => a.pins - b.pins);
    return {
      holders: [...edges(0), ...edges(1)].map((edge) => block(edge, [play, thick], [inWall, back])),
      presses: pairs.map(({ pair }) =>
        pair.map((edge) =>
          reachTo(block(edge, [-grip.edge, thick], [behind, behind - out * grip.thick])),
        ),
      ),
    };
  }

  const ends = upAxis as 0 | 1;
  const lip: [number, number] = [behind, behind - out * grip.thick];
  const near: Edge = { axis: ends, sign: up === 1 ? 1 : -1 };
  const deep: Edge = { axis: ends, sign: up === 1 ? -1 : 1 };
  return {
    holders: [
      block(deep, [play, far], [inWall, back]),
      ...edges(ends === 0 ? 1 : 0).flatMap((edge) => [
        block(edge, [play, thick], [inWall, lip[1]], [up * finger.half, -up * far]),
        block(edge, [-grip.edge, thick], lip),
      ]),
    ],
    presses: [[reachTo(block(near, [play, thick], [inWall, lip[1]]))]],
  };
}

function drawFlat(
  one: Placed,
  far: number,
  lid: number,
  printsUp: Vec,
  plugs: PlugSizes,
  k: Kit,
): Drawn {
  const { part, held } = one;
  const size = sizeOf(part);
  const out = held.outward === "top" ? 1 : -1;
  const board = mm(held.outward === "top" ? held.board.top : held.board.bottom);
  const behind = wallBehind(one);
  const wall = (out === 1 ? size[2] : 0) + out * (held.gap ? mm(held.gap) : 0);

  const pocket = k.box(
    [-play, -play, wall - out * (wallThickness - behind)],
    [size[0] + play, size[1] + play, wall],
  );
  const screws = gripped(one) ? [] : holesIn(one);
  return {
    pockets: behind < wallThickness ? [pocket] : [],
    holders: screws.map(({ at, across }) =>
      k.rod(2, at, board, wall + (out * behind) / 2, postFor(across)),
    ),
    fromOtherHalf: [],
    ...(gripped(one) && drawGrips(one, far, lid, printsUp, k)),
    cuts: [
      ...screws.map(({ at, across }) =>
        k.rod(2, at, board - out, wall + out * (behind - skin), holeFor(across)),
      ),
      ...drawOpenings(one, board, far, printsUp, plugs, k),
    ],
  };
}

function drawOnEdge(
  one: Placed,
  far: number,
  lid: number,
  printsUp: Vec,
  plugs: PlugSizes,
  k: Kit,
): Drawn {
  const { part, held } = one;
  const size = sizeOf(part);
  const { out: outward, right } = facing[held.outward];
  const [out, beside] = [axisOf(outward), axisOf(right)];
  const sign = outward[out] ?? 1;
  const nearWall = sign === 1 ? (size[out] ?? 0) : 0;
  const farEnd = sign === 1 ? 0 : (size[out] ?? 0);

  const lidBelow = lid < size[2] / 2;
  const [near, top] = lidBelow
    ? [mm(held.board.bottom), mm(held.board.top)]
    : [mm(held.board.top), mm(held.board.bottom)];
  const up = lidBelow ? 1 : -1;
  const foot = lid - (up * wallThickness) / 2;

  const posts = () =>
    holesIn(one).map(({ at, across }) =>
      k
        .rod(2, at, foot, near, postFor(across))
        .subtract(k.rod(2, at, lid - up * (wallThickness - skin), near + up, holeFor(across))),
    );

  const edges = () => {
    const width = size[beside] ?? 0;
    const roof = top + up * grip.thick;
    const thick = play + grip.thick;
    const block = (from: [number, number], to: [number, number]) =>
      k.box(
        withAxis([0, 0, foot], { [beside]: from[0], [out]: from[1] }),
        withAxis([0, 0, roof], { [beside]: to[0], [out]: to[1] }),
      );
    const end = farEnd - sign * thick;
    const stop = farEnd - sign * play;
    const start = nearWall - sign * play;
    const board = k.box(
      withAxis([0, 0, near - up * play], { [beside]: -play, [out]: farEnd - sign * play }),
      withAxis([0, 0, top + up * play], { [beside]: width + play, [out]: nearWall + sign }),
    );
    return [
      k.Manifold.union([
        block([-thick, end], [grip.edge, start]),
        block([width - grip.edge, end], [width + thick, start]),
        block([-thick, end], [grip.stop, stop]),
        block([width - grip.stop, end], [width + thick, stop]),
      ]).subtract(board),
    ];
  };

  return {
    pockets: [],
    holders: [],
    cuts: drawOpenings(one, nearWall, far, printsUp, plugs, k),
    fromOtherHalf: held.screwHoles.length > 0 ? posts() : edges(),
  };
}

function drawBlank(gadget: Gadget, placed: Placed[], opens: Side, k: Kit) {
  const size = caseSize(gadget);
  const { right, up, out } = facing[opens];
  const [width, height, length] = [right, up, out].map((v) => size[axisOf(v)] ?? 0) as Vec;
  const round = gadget.case.shape === "round";
  const outline = (inset: number): CrossSection => {
    if (round) return k.CrossSection.circle(width / 2 - inset, smooth);
    const radius = corner - inset;
    return k.CrossSection.square(
      [width - 2 * (inset + radius), height - 2 * (inset + radius)],
      true,
    ).offset(radius, "Round", 2, smooth);
  };

  const flats = (["front", "back", "left", "right"] as const)
    .filter((side) => round && placed.some(({ place }) => place.wall === side))
    .map((side) => {
      const middle = innerWall(gadget, placed, side) - width;
      return k.CrossSection.square(2 * width, true).translate([
        dot(facing[side].out, right) * middle,
        dot(facing[side].out, up) * middle,
      ]);
    });
  const hollow = flats.reduce((shape, flat) => shape.intersect(flat), outline(wallThickness));

  const end = length / 2;
  const inside = end - wallThickness;
  const solid = (shape: CrossSection, from: number, to: number) =>
    shape.extrude(to - from).translate([0, 0, from]);
  const corners: [number, number][] = round
    ? [45, 135, 225, 315].map((angle) => {
        const turn = (angle * Math.PI) / 180;
        return [
          (width / 2 - closing.fromEdge) * Math.cos(turn),
          (width / 2 - closing.fromEdge) * Math.sin(turn),
        ];
      })
    : [1, -1].flatMap((x) =>
        [1, -1].map((y): [number, number] => [
          x * (width / 2 - closing.fromEdge),
          y * (height / 2 - closing.fromEdge),
        ]),
      );
  const rods = (from: number, to: number, radius: number) =>
    k.Manifold.union(corners.map(([x, y]) => k.rod(2, [x, y, 0], from, to, radius)));

  const meets = inside - closing.pad;
  const shell = solid(outline(0), -end, inside)
    .subtract(solid(hollow, wallThickness - end, inside))
    .add(
      rods(wallThickness / 2 - end, meets, closing.post).intersect(solid(outline(0), -end, inside)),
    );
  const shellCuts = rods(meets - closing.deep, meets + 1, holeFor(closing.across));

  const clear = hollow.offset(-play, "Round", 2, smooth);
  const plate = solid(outline(0), inside, end).add(
    rods(meets, inside + wallThickness / 2, corner).intersect(solid(clear, meets, end)),
  );
  const rim = solid(
    clear.subtract(hollow.offset(-play - lip.thick, "Round", 2, smooth)),
    inside - lip.tall,
    inside + wallThickness / 2,
  ).subtract(rods(-end, meets, closing.post + play));
  const plateCuts = rods(meets - 1, end + 1, closing.across / 2 + play).add(
    rods(end - closing.headDeep, end + 1, closing.head / 2),
  );

  const upright = (shape: Manifold) => k.place(shape, { x: right, y: up, z: out, move: [0, 0, 0] });
  return {
    inside,
    whole: upright(solid(outline(0), -end, end)),
    shell: upright(shell),
    shellCuts: upright(shellCuts),
    clear: upright(solid(clear, -end, end)),
    plate: upright(plate),
    rim: upright(rim),
    plateCuts: upright(plateCuts),
  };
}

export async function makeCase(
  gadget: Gadget,
  library: Partial<Record<string, Part>>,
  plugSizes: PlugSizes,
): Promise<{ made: Case } | { problems: string[] }> {
  const { placed, problems } = placedParts(gadget, library);
  if (Math.min(...caseSize(gadget)) < smallest)
    problems.push(`case: Make the case at least ${smallest} mm on every side.`);
  if (problems.length > 0) return { problems };

  const opens = opensAt(gadget, placed);
  const reasons = placed.flatMap((one) => reasonsNot(one, gadget, opens, plugSizes));
  if (reasons.length > 0) return { problems: reasons };

  const k = await kit();
  const blank = drawBlank(gadget, placed, opens, k);
  const far = 2 * Math.hypot(...caseSize(gadget));
  const lid = facing[opens];

  const standing = placed.map((one) => ({
    one,
    frame: putOnWall(one, innerWall(gadget, placed, one.place.wall)),
  }));
  const around = ({ one, frame }: (typeof standing)[number], by: number) =>
    k.place(k.box([-by, -by, -by], sizeOf(one.part).map((n) => n + by) as Vec), frame);

  const stuck: string[] = [];
  const drawn = standing.map((spot) => {
    const { one, frame } = spot;
    const onLid = one.place.wall === opens;
    const printsUp = [frame.x, frame.y, frame.z].map((axis) => dot(lid.out, axis)) as Vec;
    const otherHalf = onLid ? -blank.inside : blank.inside;
    const lidAt = (otherHalf - dot(lid.out, frame.move)) * Math.sign(printsUp[axisOf(printsUp)]!);
    const shapes = standsOnEdge(one)
      ? drawOnEdge(one, far, lidAt, printsUp, plugSizes, k)
      : drawFlat(one, far, lidAt, printsUp, plugSizes, k);
    const put = (all: Manifold[]) => all.map((shape) => k.place(shape, frame));

    const others = standing.filter((other) => other !== spot).map((other) => around(other, apart));
    const press = shapes.presses
      ?.map(put)
      .find((pair) => pair.every((end) => others.every((other) => end.intersect(other).isEmpty())));
    if (shapes.presses && !press)
      stuck.push(
        `parts.${one.name}: Another part is in the way behind the ${one.part.name}, so the case can't hold it. Move one of them.`,
      );
    return {
      onLid,
      room: [around(spot, play)],
      pockets: put(shapes.pockets),
      holders: put(shapes.holders),
      cuts: put(shapes.cuts),
      fromOtherHalf: [...put(shapes.fromOtherHalf), ...(press ?? [])],
    };
  });
  if (stuck.length > 0) return { problems: stuck };

  const all = (pick: (one: (typeof drawn)[number]) => Manifold[]) =>
    k.Manifold.union(drawn.flatMap(pick));
  const cuts = all(({ cuts }) => cuts);
  const shell = blank.shell
    .subtract(all(({ onLid, pockets }) => (onLid ? [] : pockets)))
    .add(all(({ onLid, holders }) => (onLid ? [] : holders)).intersect(blank.whole))
    .add(all(({ onLid, fromOtherHalf }) => (onLid ? fromOtherHalf : [])).intersect(blank.whole))
    .subtract(cuts)
    .subtract(blank.shellCuts);
  const cover = blank.plate
    .subtract(all(({ onLid, pockets }) => (onLid ? pockets : [])))
    .add(blank.rim.subtract(all(({ room }) => room)))
    .add(all(({ onLid, holders }) => (onLid ? holders : [])))
    .add(all(({ onLid, fromOtherHalf }) => (onLid ? [] : fromOtherHalf)).intersect(blank.clear))
    .subtract(cuts)
    .subtract(blank.plateCuts);

  const piece = (shape: Manifold): Piece => {
    const { vertProperties, triVerts } = shape.getMesh();
    return { points: vertProperties.slice(), triangles: triVerts.slice() };
  };
  return { made: { opens, shell: piece(shell), lid: piece(cover) } };
}
