import type { CrossSection, Manifold } from "manifold-3d";
import { dot, facing, type Side, type Vec } from "./place";
import type { Kit } from "./shapes";

// Walls of at least 0.8 mm and slopes of up to 45 degrees print without help: https://storytelling.robotics.umich.edu/assets/images/designrulesfor3dprinting.pdf
const thinnest = 0.8;
// Plastic can cross a gap of up to 10 mm: https://ultimaker.com/learn/design-for-fff-3d-printing-maximize-your-success/
const longestBridge = 10;
// An edge with nothing under it can reach out less than 0.9 mm: https://louisville.edu/amist/amist-print-farm/design-rules-for-fff-3d-printing-cheat-sheet
const longestLedge = 0.9;

const layer = 0.2;
const tiny = 0.02;
const spacing = 2;

const back = (v: Vec): Vec => [-v[0], -v[1], -v[2]];
const shown = (millimetres: number) => `${Math.round(millimetres * 100) / 100} mm`;

function near(at: Vec, shape: Manifold) {
  const { min, max } = shape.boundingBox();
  const middle = min.map((n, axis) => (n + max[axis]!) / 2) as Vec;
  const half = max.map((n, axis) => (n - min[axis]!) / 2) as Vec;
  const towards = at.map((n, axis) => (n - middle[axis]!) / half[axis]!) as Vec;
  const sides = Object.keys(facing) as Side[];
  return sides.reduce((best, side) =>
    dot(facing[side].out, towards) > dot(facing[best].out, towards) ? side : best,
  );
}

const move = (from: Vec, along: Vec, by: number) =>
  from.map((n, axis) => n + along[axis]! * by) as Vec;

function wayOut(shape: Manifold, from: Vec, along: Vec) {
  const [hit] = shape.rayCast(from, move(from, along, thinnest));
  return hit && dot(hit.normal, along) > 0.9
    ? dot(hit.position, along) - dot(from, along)
    : Infinity;
}

function thinWalls(name: string, shape: Manifold, upright: Vec) {
  const { vertProperties: points, triVerts, numProp } = shape.refineToLength(spacing).getMesh();
  let thin = { across: thinnest - tiny, at: undefined as Vec | undefined };
  for (let first = 0; first < triVerts.length; first += 3) {
    const [a, b, c] = [0, 1, 2].map((corner) => {
      const from = triVerts[first + corner]! * numProp;
      return [points[from], points[from + 1], points[from + 2]] as Vec;
    }) as [Vec, Vec, Vec];
    const [u, v] = [b, c].map((point) => point.map((n, axis) => n - a[axis]!)) as [Vec, Vec];
    const normal: Vec = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ];
    const long = Math.hypot(...normal);
    if (long < 1e-6) continue;
    const inward = normal.map((n) => -n / long) as Vec;
    const on = a.map((n, axis) => (n + b[axis]! + c[axis]!) / 3) as Vec;
    const across = wayOut(shape, move(on, inward, 1e-3), inward) + 1e-3;
    if (across >= thin.across) continue;
    const inside = move(on, inward, across / 2);
    const tall = [layer, -layer].some((up) => {
      const from = move(inside, upright, up);
      return wayOut(shape, from, inward) + wayOut(shape, from, back(inward)) < thinnest;
    });
    if (tall || Math.abs(dot(inward, upright)) > 0.5) thin = { across, at: on };
  }
  return thin.at
    ? [
        `case: ${name} has a wall ${shown(thin.across)} thick, near the ${near(thin.at, shape)}. It needs at least ${thinnest} mm.`,
      ]
    : [];
}

function bridgedIn(area: CrossSection, held: CrossSection, k: Kit) {
  const strip = 0.5;
  return [0, 45, 90, 135].flatMap((turn) => {
    const [turned, ends] = [area.rotate(turn), held.rotate(turn)];
    const { min, max } = turned.bounds();
    const rows = Array.from({ length: Math.ceil((max[1] - min[1]) / strip) }, (_, row) => {
      const from = min[1] + row * strip;
      const between = (left: number, right: number) =>
        k.CrossSection.square([right - left, strip]).translate([left, from]);
      return turned
        .intersect(between(min[0], max[0]))
        .decompose()
        .filter((piece) => {
          const [left, right] = [piece.bounds().min[0], piece.bounds().max[0]];
          const beside = [between(left - strip, left), between(right, right + strip)];
          return (
            right - left + 2 * layer <= longestBridge + tiny &&
            beside.every((end) => !ends.intersect(end).isEmpty())
          );
        });
    });
    return rows.flat().map((piece) => piece.rotate(-turn));
  });
}

function overhangs(name: string, shape: Manifold, opens: Side, upsideDown: boolean, k: Kit) {
  const { right, up, out } = facing[opens];
  const [x, y, z] = upsideDown ? [right, back(up), back(out)] : [right, up, out];
  const inverse = [0, 1, 2].map((axis) => [x[axis]!, y[axis]!, z[axis]!] as Vec);
  const lying = k.place(shape, {
    x: inverse[0]!,
    y: inverse[1]!,
    z: inverse[2]!,
    move: [0, 0, 0],
  });
  const { min, max } = lying.boundingBox();

  const places = new Set<Side>();
  let held = lying.slice(min[2] + layer / 2);
  for (let height = min[2] + 1.5 * layer; height < max[2]; height += layer) {
    const here = lying.slice(height);
    if (here.subtract(held).area() < tiny) {
      held = here;
      continue;
    }
    const sloped = held.offset(layer + tiny, "Round");
    const loose = here.subtract(sloped).decompose();
    const reaching = here.subtract(held.offset(longestLedge + tiny, "Round"));
    const bridges = loose
      .filter((area) => !area.intersect(reaching).isEmpty())
      .flatMap((area) => bridgedIn(area, held, k));
    const gaps = k.CrossSection.difference([reaching, ...bridges]).offset(-layer / 2);
    for (const gap of gaps.decompose()) {
      const { min: low, max: high } = gap.bounds();
      const at: Vec = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, height];
      places.add(near([0, 1, 2].map((axis) => dot(at, inverse[axis]!)) as Vec, shape));
    }
    held = gaps.isEmpty() ? k.CrossSection.union([here.intersect(sloped), ...bridges]) : here;
  }
  return [...places].map(
    (side) =>
      `case: ${name} has an edge near the ${side} that would print in mid-air. Plastic can cross a gap of ${longestBridge} mm, or reach out ${longestLedge} mm.`,
  );
}

export function checkPrint(
  name: string,
  shape: Manifold,
  opens: Side,
  upsideDown: boolean,
  k: Kit,
) {
  const pieces = shape.decompose().length;
  return [
    ...(pieces > 1 ? [`case: ${name} is in ${pieces} pieces that don't touch.`] : []),
    ...thinWalls(name, shape, facing[opens].out),
    ...overhangs(name, shape, opens, upsideDown, k),
  ];
}
