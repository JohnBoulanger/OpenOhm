import { expect, test } from "vitest";
import { openGadget } from "./gadget";
import { library } from "./parts";
import { basket, shoppingList } from "./shoppingList";

const files = import.meta.glob("../../samples/*/**/*", {
  eager: true,
  query: "?raw",
  import: "default",
});

function sample(name: string) {
  const inside = Object.entries(files as Record<string, string>).flatMap(([path, text]) => {
    const [, folder, file] = /samples\/([^/]+)\/(.+)$/.exec(path) ?? [];
    return folder === name ? [[file!, text] as const] : [];
  });
  const opened = openGadget(Object.fromEntries(inside));
  if ("problems" in opened) throw new Error(opened.problems.join("\n"));
  return opened.gadget;
}

test.each(["shortcut-pad", "thirsty-plant-pot", "focus-cube"])(
  "the list for %s matches its file",
  (name) => {
    const gadget = sample(name);
    const inFile: Record<string, number> = {};
    for (const { library: id, count = 1 } of Object.values(gadget.parts))
      inFile[id] = (inFile[id] ?? 0) + count;
    const list = shoppingList(gadget, library, {});
    expect(Object.fromEntries(list.map(({ id, count }) => [id, count]))).toEqual(inFile);
    for (const { id, price, count } of list) {
      const known = library[id]!.price;
      expect(price).toBe("usDollars" in known ? known.usDollars * count : undefined);
    }
  },
);

test("parts in the drawer come off the total, and only as many as there are", () => {
  const gadget = sample("focus-cube");
  const total = (drawer: Record<string, number>) => basket(shoppingList(gadget, library, drawer));
  const all = total({});
  expect(all.kinds).toBe(10);
  expect(all.usDollars).toBeCloseTo(66.78);

  const oneCable = total({ "adafruit-stemma-qt-cable": 1 });
  expect(oneCable.kinds).toBe(10);
  expect(oneCable.usDollars).toBeCloseTo(all.usDollars - 0.95);

  const moreThanEnough = total({ "adafruit-stemma-qt-cable": 9 });
  expect(moreThanEnough.kinds).toBe(9);
  expect(moreThanEnough.usDollars).toBeCloseTo(all.usDollars - 3 * 0.95);
});

test("a part with no price is named instead of counted as free", () => {
  const gadget = sample("shortcut-pad");
  const keycaps = "adafruit-clear-keycaps";
  const unpriced = { ...library[keycaps]!, price: { missing: "No shop sells it." } };
  const parts = { ...library, [keycaps]: unpriced };
  expect(basket(shoppingList(gadget, parts, {})).unpriced).toEqual(["Keycaps"]);
  expect(basket(shoppingList(gadget, parts, { [keycaps]: 1 })).unpriced).toEqual([]);
});

test("parts used once say what they do in this gadget", () => {
  const list = shoppingList(sample("focus-cube"), library, {});
  const does = (id: string) => list.find((item) => item.id === id)?.does;
  expect(does("sparkfun-qwiic-buzzer")).toBe("The beeper. Beeps three times when the time is up.");
  expect(does("adafruit-stemma-qt-cable")).toBe(library["adafruit-stemma-qt-cable"]!.does);
});
