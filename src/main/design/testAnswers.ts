import { readFileSync } from "node:fs";
import type { Gadget } from "../../gadget/gadget";
import type { CaseAnswer, PartsAnswer } from "./questions";

export function answersFor(sample: string): [PartsAnswer, CaseAnswer] {
  const text = readFileSync(`samples/${sample}/gadget.json`, "utf8");
  const gadget = JSON.parse(text) as Gadget;
  const parts = Object.entries(gadget.parts).filter(([, one]) => !one.library.includes("-screw-"));
  return [
    {
      says: "Good one. I’m drawing it now.",
      gadget: {
        name: gadget.name,
        about: gadget.about,
        connections: gadget.connections,
        parts: Object.fromEntries(
          parts.map(([id, { library, name, does, count }]) => [id, { library, name, does, count }]),
        ),
      },
    },
    {
      says: `Here it is. ${gadget.about}`,
      case: gadget.case,
      places: Object.fromEntries(parts.flatMap(([id, { place }]) => (place ? [[id, place]] : []))),
    },
  ];
}
