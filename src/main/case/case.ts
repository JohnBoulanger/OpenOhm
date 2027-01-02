import load, { type CrossSection, type Manifold } from "manifold-3d";
import type { Gadget } from "../../gadget/gadget";
import { missingIn } from "../../gadget/library";
import type { Part, PlugSizes } from "../../gadget/part";
import {
  axisOf,
  caseSize,
  dot,
  facing,
  innerWall,
  mm,
  opensAt,
  play,
  putOnWall,
  readSpot,
  reasonsNot,
  sizeOf,
  standsOnEdge,
  wallBehind,
  wallThickness,
  type Placed,
  type Side,
  type Vec,
} from "./place";

export type Piece = { points: Float32Array; triangles: Uint32Array };
export type Case = { opens: Side; shell: Piece; lid: Piece };

const smallest = 20;
const corner = 4;
const skin = 0.8;
const plugPlay = 0.5;
const lip = { thick: 1.5, tall: 3 };
const grip = { edge: 1, thick: 2, stop: 3 };
const smooth = { minAngle: 4, minEdgeLength: 0.3 };

// The head is at most 5 mm across and 2.12 mm tall: https://cdn.sparkfun.com/assets/8/c/f/c/d/metric-screws-machine-pan_PRT-28764.pdf
const closing = { across: 2.5, head: 5.6, headDeep: 2.2, pad: 2, deep: 9, fromEdge: 5, post: 3.5 };

// A plastic screw wants a hole 0.8 times its size and a post twice its size: https://www.bossard.com/es-es/-/media/bossard-group/website/documents/brochures/brochures-es/delta-pt-en.pdf
const holeFor = (screw: number) => 0.4 * screw;
const postFor = (screw: number) => screw;

type Frame = ReturnType<typeof putOnWall>;
type Drawn = Record<"pockets" | "holders" | "cuts" | "lidHolders", Manifold[]>;

const kit = async () => {
  const shapes = await load();
  shapes.setup();
  const { Manifold, CrossSection } = shapes;
  const box = (a: Vec, b: Vec) => {
    const low = a.map((n, axis) => Math.min(n, b[axis] ?? n)) as Vec;
    const size = a.map((n, axis) => Math.abs(n - (b[axis] ?? n))) as Vec;
    return Manifold.cube(size).translate(low);
  };
  const rod = (axis: number, at: Vec, from: number, to: number, radius: number) => {
    const upright = Manifold.cylinder(Math.abs(to - from), radius, radius, smooth);
    const lying = axis === 2 ? upright : upright.rotate(axis === 0 ? [90, 0, 90] : [-90, 0, 0]);
    const start: Vec = [...at];
    start[axis] = Math.min(from, to);
    return lying.translate(start);
  };
  const place = (shape: Manifold, { x, y, z, move }: Frame) =>
    shape.transform([...x, 0, ...y, 0, ...z, 0, ...move, 1]);
  return { Manifold, CrossSection, box, rod, place };
};
type Kit = Awaited<ReturnType<typeof kit>>;

const withAxis = (at: Vec, changes: Record<number, number>) =>
  at.map((n, axis) => changes[axis] ?? n) as Vec;

const holesIn = ({ held }: Placed) =>
  held.screwHoles.map((hole) => ({
    at: [mm(hole.fromLeft), mm(hole.fromFront), 0] as Vec,
    across: mm(hole.across),
  }));

function drawOpenings({ part, held }: Placed, from: number, to: number, plugs: PlugSizes, k: Kit) {
  const out = axisOf(facing[held.outward].out);
  const cut = (spot: Parameters<typeof readSpot>[0], width: number, height: number) => {
    const low: Vec = [0, 0, 0];
    const high: Vec = [0, 0, 0];
    readSpot(spot).forEach(({ axis, at }, index) => {
      const half = (index === 0 ? width : height) / 2;
      low[axis] = at - half;
      high[axis] = at + half;
    });
    return k.box(withAxis(low, { [out]: from }), withAxis(high, { [out]: to }));
  };

  const openings = held.openings.map((opening) => {
    if (!("across" in opening))
      return cut(opening.at, mm(opening.width) + play, mm(opening.height) + play);
    const at: Vec = [0, 0, 0];
    for (const one of readSpot(opening.at)) at[one.axis] = one.at;
    return k.rod(out, at, from, to, mm(opening.across) / 2 + play);
  });
  const sockets = Object.entries(held.sockets).flatMap(([name, spot]) => {
    const size = plugs[part.plugs[name]?.fits ?? ""];
    return spot.side === held.outward && size
      ? [cut(spot, mm(size.width) + 2 * plugPlay, mm(size.height) + 2 * plugPlay)]
      : [];
  });
  return [...openings, ...sockets];
}

function drawFlat(one: Placed, far: number, plugs: PlugSizes, k: Kit): Drawn {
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
  return {
    pockets: behind < wallThickness ? [pocket] : [],
    holders: holesIn(one).map(({ at, across }) =>
      k.rod(2, at, board, wall + (out * behind) / 2, postFor(across)),
    ),
    cuts: [
      ...holesIn(one).map(({ at, across }) =>
        k.rod(2, at, board - out, wall + out * (behind - skin), holeFor(across)),
      ),
      ...drawOpenings(one, board, out * far, plugs, k),
    ],
    lidHolders: [],
  };
}

function drawOnEdge(one: Placed, far: number, lid: number, plugs: PlugSizes, k: Kit): Drawn {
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
    const start = nearWall - sign * play;
    const board = k.box(
      withAxis([0, 0, near - up * play], { [beside]: -play, [out]: farEnd - sign * play }),
      withAxis([0, 0, top + up * play], { [beside]: width + play, [out]: nearWall + sign }),
    );
    return [
      k.Manifold.union([
        block([-thick, end], [grip.edge, start]),
        block([width - grip.edge, end], [width + thick, start]),
        block([-thick, end], [grip.stop, farEnd]),
        block([width - grip.stop, end], [width + thick, farEnd]),
      ]).subtract(board),
    ];
  };

  return {
    pockets: [],
    holders: [],
    cuts: drawOpenings(one, nearWall, sign * far, plugs, k),
    lidHolders: held.screwHoles.length > 0 ? posts() : edges(),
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

  const plate = solid(outline(0), inside, end).add(
    rods(meets, inside + wallThickness / 2, corner).intersect(
      solid(hollow.offset(-play, "Round", 2, smooth), meets, end),
    ),
  );
  const rim = solid(
    hollow
      .offset(-play, "Round", 2, smooth)
      .subtract(hollow.offset(-play - lip.thick, "Round", 2, smooth)),
    inside - lip.tall,
    inside + wallThickness / 2,
  ).subtract(rods(-end, meets, closing.post + play));
  const plateCuts = rods(meets - 1, end + 1, closing.across / 2 + play).add(
    rods(end - closing.headDeep, end + 1, closing.head / 2),
  );

  const upright = (shape: Manifold) => k.place(shape, { x: right, y: up, z: out, move: [0, 0, 0] });
  return {
    inside,
    shell: upright(shell),
    shellCuts: upright(shellCuts),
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
      placed.push({ name, part, held: part.inCase, place });
    }
  }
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

  const drawn = placed.map((one) => {
    const frame = putOnWall(one, innerWall(gadget, placed, one.place.wall));
    const lidAt = (blank.inside - dot(lid.out, frame.move)) * Math.sign(dot(lid.out, frame.z));
    const shapes = standsOnEdge(one)
      ? drawOnEdge(one, far, lidAt, plugSizes, k)
      : drawFlat(one, far, plugSizes, k);
    const size = sizeOf(one.part);
    const room = k.box([-play, -play, -play], size.map((n) => n + play) as Vec);
    const put = (all: Manifold[]) => all.map((shape) => k.place(shape, frame));
    return {
      onLid: one.place.wall === opens,
      room: put([room]),
      pockets: put(shapes.pockets),
      holders: put(shapes.holders),
      cuts: put(shapes.cuts),
      lidHolders: put(shapes.lidHolders),
    };
  });

  const all = (pick: (one: (typeof drawn)[number]) => Manifold[]) =>
    k.Manifold.union(drawn.flatMap(pick));
  const cuts = all(({ cuts }) => cuts);
  const shell = blank.shell
    .subtract(all(({ onLid, pockets }) => (onLid ? [] : pockets)))
    .add(all(({ onLid, holders }) => (onLid ? [] : holders)))
    .subtract(cuts)
    .subtract(blank.shellCuts);
  const cover = blank.plate
    .subtract(all(({ onLid, pockets }) => (onLid ? pockets : [])))
    .add(blank.rim.subtract(all(({ room }) => room)))
    .add(all(({ onLid, holders, lidHolders }) => (onLid ? holders : lidHolders)))
    .subtract(cuts)
    .subtract(blank.plateCuts);

  const piece = (shape: Manifold): Piece => {
    const { vertProperties, triVerts } = shape.getMesh();
    return { points: vertProperties.slice(), triangles: triVerts.slice() };
  };
  return { made: { opens, shell: piece(shell), lid: piece(cover) } };
}
