import type { Gadget } from "./gadget";
import type { Part } from "./part";

type Library = Partial<Record<string, Part>>;
export type Drawer = Partial<Record<string, number>>;

export function shoppingList(gadget: Gadget, library: Library, drawer: Drawer) {
  const ids = [...new Set(Object.values(gadget.parts).map((entry) => entry.library))];
  return ids.map((id) => {
    const part = library[id];
    const entries = Object.values(gadget.parts).filter((entry) => entry.library === id);
    const [only, another] = entries;
    const count = entries.reduce((sum, entry) => sum + (entry.count ?? 1), 0);
    const toBuy = Math.max(0, count - (drawer[id] ?? 0));
    const each = part && "usDollars" in part.price ? part.price : undefined;
    return {
      id,
      name: part?.name ?? only!.name,
      called: only!.name,
      does: part && another ? part.does : `${only!.name}. ${only!.does}`,
      count,
      toBuy,
      ...(each && { price: each.usDollars * count, left: each.usDollars * toBuy, read: each.read }),
    };
  });
}

export type Item = ReturnType<typeof shoppingList>[number];

export function basket(items: Item[]) {
  const buying = items.filter(({ toBuy }) => toBuy > 0);
  return {
    kinds: buying.length,
    usDollars: buying.reduce((sum, { left }) => sum + (left ?? 0), 0),
    unpriced: buying.filter(({ left }) => left === undefined).map(({ called }) => called),
    oldest: buying.flatMap(({ read }) => read ?? []).sort()[0],
  };
}
