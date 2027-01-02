import type { Gadget } from "../../gadget/gadget";
import type { Part } from "../../gadget/part";

type Library = Partial<Record<string, Part>>;
type Check = (gadget: Gadget) => Promise<string[]>;
export type Swaps = Partial<Record<string, string[]>>;

const isCheckable = (part: Part) => part.inCase !== "loose" || part.pins.length > 0;

export async function swap(
  gadget: Gadget,
  from: string,
  to: string,
  library: Library,
  check: Check,
): Promise<Gadget | undefined> {
  const [old, other] = [library[from], library[to]];
  if (from === to || !old?.job || old.job !== other?.job || !isCheckable(other)) return undefined;
  const parts = Object.entries(gadget.parts).map(([name, part]) => [
    name,
    part.library === from ? { ...part, library: to } : part,
  ]);
  const swapped = { ...gadget, parts: Object.fromEntries(parts) as Gadget["parts"] };
  return (await check(swapped)).length === 0 ? swapped : undefined;
}

export async function swapsFor(gadget: Gadget, library: Library, check: Check) {
  const used = [...new Set(Object.values(gadget.parts).map((part) => part.library))];
  const found: Swaps = {};
  for (const from of used)
    for (const to of Object.keys(library))
      if (await swap(gadget, from, to, library, check)) (found[from] ??= []).push(to);
  return found;
}
