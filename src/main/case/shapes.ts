import load, { type Manifold } from "manifold-3d";
import type { Spot } from "../../gadget/part";
import { axisOf, facing, readSpot, type Frame, type Vec } from "./place";

export type Piece = { points: Float32Array; triangles: Uint32Array };

export const smooth = { minAngle: 4, minEdgeLength: 0.3 };

export const kit = async () => {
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
  const inFrontOf = (spot: Spot, width: number, height: number, from: number, to: number) => {
    const low: Vec = [0, 0, 0];
    const high: Vec = [0, 0, 0];
    readSpot(spot).forEach(({ axis, at }, index) => {
      const half = (index === 0 ? width : height) / 2;
      low[axis] = at - half;
      high[axis] = at + half;
    });
    const out = axisOf(facing[spot.side].out);
    low[out] = from;
    high[out] = to;
    return box(low, high);
  };
  const solid = ({ points, triangles }: Piece) =>
    new Manifold(new shapes.Mesh({ numProp: 3, vertProperties: points, triVerts: triangles }));
  const place = (shape: Manifold, { x, y, z, move }: Frame) =>
    shape.transform([...x, 0, ...y, 0, ...z, 0, ...move, 1]);
  return { Manifold, CrossSection, box, rod, inFrontOf, solid, place };
};
export type Kit = Awaited<ReturnType<typeof kit>>;
