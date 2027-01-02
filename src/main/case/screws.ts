import type { Gadget } from "../../gadget/gadget";
import type { Part } from "../../gadget/part";
import { closing, skin } from "./case";
import {
  gripped,
  mm,
  placedParts,
  sizeOf,
  standsOnEdge,
  wallBehind,
  wallThickness,
  type Placed,
} from "./place";

type Library = Partial<Record<string, Part>>;
type Need = { across: number; through: number; deep: number; count: number; holds: string };

const closes: Need = {
  across: closing.across,
  through: wallThickness + closing.pad - closing.headDeep,
  deep: closing.deep,
  count: 4,
  holds: "close the case",
};

function needOf(one: Placed, gadget: Gadget): Need {
  const { part, held, name } = one;
  const { bottom, top } = held.board;
  const toWall = held.outward === "top" ? sizeOf(part)[2] - mm(top) : mm(bottom);
  const gap = held.gap ? mm(held.gap) : 0;
  return {
    across: Math.min(...held.screwHoles.map((hole) => mm(hole.across))),
    through: mm(top) - mm(bottom),
    deep: toWall + gap + wallBehind(one) - skin,
    count: held.screwHoles.length,
    holds: `hold “${gadget.parts[name]!.name}”`,
  };
}

const holdsIn = (screw: number, hole: number) => screw <= hole && screw > 0.8 * hole;

export const withoutScrews = (parts: Gadget["parts"], library: Library): Gadget["parts"] =>
  Object.fromEntries(Object.entries(parts).filter(([, { library: id }]) => !library[id]?.screw));

export function addScrews(
  gadget: Gadget,
  library: Library,
): { gadget: Gadget } | { problems: string[] } {
  const { placed, problems } = placedParts(gadget, library);
  const screws = Object.entries(library)
    .flatMap(([id, part]) => (part?.screw ? [{ id, part, ...part.screw }] : []))
    .sort((one, other) => mm(other.long) - mm(one.long));

  const chosen = new Map<string, Need[]>();
  const choose = (need: Need, label: string) => {
    const fits = screws.find(
      ({ across, long }) =>
        holdsIn(mm(across), need.across) && mm(long) - need.through <= need.deep,
    );
    if (fits) chosen.set(fits.id, [...(chosen.get(fits.id) ?? []), need]);
    else problems.push(`${label}: No screw in the library fits its ${need.across} mm holes.`);
  };

  for (const one of placed) {
    const label = `parts.${one.name}`;
    if (standsOnEdge(one) && one.held.screwHoles.length > 0)
      problems.push(`${label}: OpenOhm can't choose screws for a part that stands on its edge.`);
    else if (!gripped(one)) choose(needOf(one, gadget), label);
  }
  choose(closes, "case");
  if (problems.length > 0) return { problems };

  const added = screws.flatMap(({ id, part, inPack }): [string, Gadget["parts"][string]][] => {
    const needs = chosen.get(id);
    if (!needs) return [];
    const total = needs.reduce((sum, { count }) => sum + count, 0);
    const count = Math.ceil(total / (inPack ? mm(inPack) : 1));
    const jobs = needs.map(({ count, holds }) => `${count} ${holds}`).join(", ");
    return [[id, { library: id, name: part.name, does: `${jobs}.`, ...(count > 1 && { count }) }]];
  });
  const parts = withoutScrews(gadget.parts, library);
  return { gadget: { ...gadget, parts: { ...parts, ...Object.fromEntries(added) } } };
}
