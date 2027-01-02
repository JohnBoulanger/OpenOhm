import { strToU8, zipSync } from "fflate";
import type { Case } from "./case";
import { dot, facing, type Vec } from "./place";
import type { Piece } from "./shapes";

const between = 10;

function layFlat({ points, triangles }: Piece, right: Vec, up: Vec, out: Vec) {
  const laid: Vec[] = [];
  for (let at = 0; at < points.length; at += 3) {
    const point = [points[at], points[at + 1], points[at + 2]] as Vec;
    laid.push([dot(point, right), dot(point, up), dot(point, out)]);
  }
  const least = ([0, 1, 2] as const).map((axis) =>
    laid.reduce((low, point) => Math.min(low, point[axis]), Infinity),
  ) as Vec;
  const moved = laid.map((point) => point.map((n, axis) => n - (least[axis] ?? 0)) as Vec);
  return {
    points: moved,
    triangles,
    width: moved.reduce((most, [x]) => Math.max(most, x), 0),
  };
}

const escape = (text: string) => text.replace(/[&<>"]/g, (letter) => `&#${letter.charCodeAt(0)};`);

const xml = (body: string) => strToU8(`<?xml version="1.0" encoding="UTF-8"?>\n${body}`);

// How a 3MF file is laid out: https://github.com/3MFConsortium/spec_core/blob/master/3MF%20Core%20Specification.md
export function printFile(name: string, { opens, shell, lid }: Case): Uint8Array {
  const { right, up, out } = facing[opens];
  const back = (v: Vec): Vec => [-v[0], -v[1], -v[2]];
  const pieces = [
    { name: `${name}, case`, ...layFlat(shell, right, up, out) },
    { name: `${name}, ${opens}`, ...layFlat(lid, right, back(up), back(out)) },
  ];

  const objects = pieces.map(({ name, points, triangles }, index) => {
    const vertices = points.map(
      ([x, y, z]) => `<vertex x="${x.toFixed(4)}" y="${y.toFixed(4)}" z="${z.toFixed(4)}"/>`,
    );
    const faces: string[] = [];
    for (let at = 0; at < triangles.length; at += 3)
      faces.push(
        `<triangle v1="${triangles[at]}" v2="${triangles[at + 1]}" v3="${triangles[at + 2]}"/>`,
      );
    return `<object id="${index + 1}" name="${escape(name)}" type="model"><mesh><vertices>${vertices.join("")}</vertices><triangles>${faces.join("")}</triangles></mesh></object>`;
  });
  const beside = (pieces[0]?.width ?? 0) + between;

  return zipSync({
    "[Content_Types].xml": xml(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>',
    ),
    "_rels/.rels": xml(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
    ),
    "3D/3dmodel.model": xml(
      `<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">${escape(name)}</metadata><resources>${objects.join("")}</resources><build><item objectid="1"/><item objectid="2" transform="1 0 0 0 1 0 0 0 1 ${beside.toFixed(4)} 0 0"/></build></model>`,
    ),
  });
}
