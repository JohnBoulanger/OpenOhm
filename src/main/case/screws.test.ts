import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { Gadget } from "../../gadget/gadget";
import { library } from "../../gadget/parts";
import { addScrews, withoutScrews } from "./screws";

const sample = (name: string) =>
  JSON.parse(readFileSync(`samples/${name}/gadget.json`, "utf8")) as Gadget;

const screwsIn = (gadget: Gadget) =>
  Object.fromEntries(
    Object.values(gadget.parts)
      .filter(({ library: id }) => library[id]?.screw)
      .map(({ library: id, count = 1 }) => [id, count]),
  );

test.each(["shortcut-pad", "focus-cube", "thirsty-plant-pot"])(
  "%s gets the screws it was designed with",
  (name) => {
    const gadget = sample(name);
    const bare = { ...gadget, parts: withoutScrews(gadget.parts, library) };
    expect(screwsIn(bare)).toEqual({});
    const added = addScrews(bare, library);
    expect("gadget" in added && screwsIn(added.gadget)).toEqual(screwsIn(gadget));
  },
);

test("the screws say what each of them holds", () => {
  expect(addScrews(sample("shortcut-pad"), library)).toMatchObject({
    gadget: {
      parts: {
        "sparkfun-screw-m2-5-8mm": {
          name: "M2.5 screw, 8 mm",
          does: "4 hold “The dial”, 4 close the case.",
          count: 8,
        },
      },
    },
  });
});

test("a part no screw fits is refused", () => {
  const gadget = sample("thirsty-plant-pot");
  gadget.parts.face!.library = "adafruit-stemma-speaker";
  expect(addScrews(gadget, library)).toEqual({
    problems: ["parts.face: No screw in the library fits its 2.2 mm holes."],
  });
});
