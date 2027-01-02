import {
  BoxGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Vector2,
  type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import type { Shape } from "../../gadget/part";

type Vec = [number, number, number];

const softEdge = 0.4;
const sides = 48;

function rod(radius: number, length: number, hole: number) {
  const edge = Math.min(softEdge, length / 4, (radius - hole) / 4);
  const corner = (x: number, y: number, from: number) =>
    [0, 1, 2, 3].map((step) => {
      const angle = from + (step * Math.PI) / 6;
      return new Vector2(x + edge * Math.cos(angle), y + edge * Math.sin(angle));
    });
  const outline = [
    new Vector2(hole, 0),
    ...corner(radius - edge, edge, -Math.PI / 2),
    ...corner(radius - edge, length - edge, 0),
    new Vector2(hole, length),
    ...(hole > 0 ? [new Vector2(hole, 0)] : []),
  ];
  return new LatheGeometry(outline, sides).translate(0, -length / 2, 0);
}

function narrowed(shape: BufferGeometry, [width, depth, height]: Vec, by: number) {
  const at = shape.getAttribute("position");
  for (let index = 0; index < at.count; index++) {
    const up = at.getZ(index) / height + 0.5;
    at.setX(index, at.getX(index) * (1 - (2 * by * up) / width));
    at.setY(index, at.getY(index) * (1 - (2 * by * up) / depth));
  }
  return shape;
}

function solid({ from, to, round, hole = 0, narrows }: Shape): BufferGeometry {
  const size = to.map((n, axis) => n - from[axis]!) as Vec;
  const [width, depth, height] = size;
  const middle = to.map((n, axis) => (n + from[axis]!) / 2) as Vec;
  let shape: BufferGeometry;
  if (round === "x") shape = rod(depth / 2, width, hole / 2).rotateZ(-Math.PI / 2);
  else if (round === "y") shape = rod(width / 2, depth, hole / 2);
  else if (round === "z") shape = rod(width / 2, height, hole / 2).rotateX(Math.PI / 2);
  else {
    const edge = Math.min(softEdge, width / 4, depth / 4, height / 4);
    shape =
      edge < 0.1
        ? new BoxGeometry(width, depth, height)
        : new RoundedBoxGeometry(width, depth, height, 2, edge);
  }
  const plain = shape.index ? shape.toNonIndexed() : shape;
  plain.deleteAttribute("uv");
  if (narrows) narrowed(plain, size, narrows);
  return toCreasedNormals(plain.translate(...middle), 0.6);
}

export function partObject(model: Shape[]) {
  const object = new Group();
  for (const [colour, shapes] of Map.groupBy(model, (shape) => shape.colour)) {
    const mesh = new Mesh(
      mergeGeometries(shapes.map(solid)),
      new MeshStandardMaterial({ color: colour, roughness: 0.5 }),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    object.add(mesh);
  }
  return object;
}
