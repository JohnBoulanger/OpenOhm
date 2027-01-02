import type { Case } from "../case/case";
import { axisOf, facing, scale, type Vec } from "../case/place";
import type { Piece } from "../case/shapes";
import { inside, type Thing } from "./draw";

export type Box = { low: Vec; high: Vec };

const axes = [0, 1, 2] as const;
const clear = 2;
const besideGap = 12;

const around = (points: Vec[]): Box => ({
  low: axes.map((axis) => Math.min(...points.map((point) => point[axis]))) as Vec,
  high: axes.map((axis) => Math.max(...points.map((point) => point[axis]))) as Vec,
});

const aroundAll = (boxes: Box[]) => around(boxes.flatMap(({ low, high }) => [low, high]));

export const moved = ({ low, high }: Box, by: Vec): Box => ({
  low: low.map((n, axis) => n + by[axis]!) as Vec,
  high: high.map((n, axis) => n + by[axis]!) as Vec,
});

export function aroundPiece({ points }: Piece): Box {
  const low: Vec = [Infinity, Infinity, Infinity];
  const high: Vec = [-Infinity, -Infinity, -Infinity];
  points.forEach((n, index) => {
    const axis = index % 3;
    low[axis] = Math.min(low[axis]!, n);
    high[axis] = Math.max(high[axis]!, n);
  });
  return { low, high };
}

export const aroundThing = ({ copies, size }: Thing) =>
  around(
    copies.flatMap((frame) =>
      [0, 1, 2, 3, 4, 5, 6, 7].map((corner) => {
        const at = inside(frame, axes.map((axis) => ((corner >> axis) & 1) * size[axis]) as Vec);
        return at.map((n, axis) => n + frame.move[axis]!) as Vec;
      }),
    ),
  );

const overlap = (one: Box, other: Box, except: number) =>
  axes.every(
    (axis) =>
      axis === except ||
      (one.low[axis] - clear < other.high[axis] && other.low[axis] - clear < one.high[axis]),
  );

function pullOut(boxes: Box[], out: Vec, gap: number, behind: Box[]) {
  const axis = axisOf(out);
  const front = out[axis]! > 0;
  const near = ({ low, high }: Box) => (front ? low[axis]! : -high[axis]!);
  const far = ({ low, high }: Box) => (front ? high[axis]! : -low[axis]!);
  const passed = [...behind];
  const moves = new Map<Box, Vec>();
  for (const box of [...boxes].sort((a, b) => near(a) - near(b))) {
    const inTheWay = passed.filter((one) => overlap(one, box, axis)).map(far);
    const by = scale(out, Math.max(0, Math.max(...inTheWay) + gap - near(box)));
    moves.set(box, by);
    passed.push(moved(box, by));
  }
  return moves;
}

const lowest = (boxes: Box[]) => Math.min(...boxes.map(({ low }) => low[2]));

export function takeApart(made: Case, things: Thing[]) {
  const boxes = things.map(aroundThing);
  const sitting = (where: Thing["sits"]) =>
    boxes.filter((_, index) => things[index]!.sits === where);
  const moves = new Map<Box, Vec>();
  const pull = (pulled: Box[], out: Vec, gap: number, behind: Box[]) =>
    pullOut(pulled, out, gap, behind).forEach((by, box) => moves.set(box, by));
  const standing = () => [...moves].map(([box, by]) => moved(box, by));

  const [shell, lid] = [aroundPiece(made.shell), aroundPiece(made.lid)];
  const whole = aroundAll([shell, lid]);
  const { out } = facing[made.opens];
  const deep = whole.high[axisOf(out)]! - whole.low[axisOf(out)]!;
  const gap = Math.min(40, Math.max(18, deep / 2));
  moves.set(shell, [0, 0, 0]);
  pull(sitting("in the case"), out, gap, [shell]);
  pull([lid], out, gap, standing());

  const onParts = boxes
    .map((box, index) => ({ box, thing: things[index]! }))
    .filter(({ thing }) => thing.sits === "on a part")
    .sort((a, b) => a.thing.stacked - b.thing.stacked);
  const above = [whole, ...standing()];
  for (const { box, thing } of onParts) {
    pull([box], thing.copies[0]!.z, gap / 2, above);
    above.push(moved(box, moves.get(box)!));
  }

  const floor = lowest([...moves.keys()]);
  const lift = floor - lowest(standing());
  for (const [box, [x, y, z]] of moves) moves.set(box, [x, y, z + lift]);

  const row: Vec = axisOf(out) === 2 ? [1, 0, 0] : scale(out, -1);
  const along = axisOf(row);
  let { low, high } = aroundAll([whole, ...standing()]);
  for (const box of sitting("on the floor")) {
    const by = axes.map(
      (axis) => (whole.low[axis] + whole.high[axis] - box.low[axis] - box.high[axis]) / 2,
    ) as Vec;
    by[2] = floor - box.low[2];
    by[along] =
      row[along]! > 0
        ? high[along]! + besideGap - box.low[along]!
        : low[along]! - besideGap - box.high[along]!;
    moves.set(box, by);
    ({ low, high } = aroundAll([{ low, high }, moved(box, by)]));
  }

  return {
    floor,
    shell: moves.get(shell)!,
    lid: moves.get(lid)!,
    things: boxes.map((box) => moves.get(box)!),
  };
}
