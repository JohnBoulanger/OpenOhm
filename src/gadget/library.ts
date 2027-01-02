import type { Gadget } from "./gadget";
import type { Part } from "./part";

const list = (names: string[]) => names.map((name) => `"${name}"`).join(", ");

export function missingIn(value: unknown, path: string): string[] {
  if (typeof value !== "object" || value === null) return [];
  if ("missing" in value) return [`${path} is missing. ${String(value.missing)}`];
  return Object.entries(value).flatMap(([key, inside]) => missingIn(inside, `${path}.${key}`));
}

export function checkParts(gadget: Gadget, library: Partial<Record<string, Part>>) {
  const problems = new Set<string>();

  const ends = Object.entries(gadget.connections).flatMap(([name, { from, to }]) =>
    [from, to].map((end) => {
      const dot = end.indexOf(".");
      return { connection: name, part: end.slice(0, dot), pin: end.slice(dot + 1) };
    }),
  );

  for (const [name, { library: id, place }] of Object.entries(gadget.parts)) {
    const part = library[id];
    if (!part) {
      problems.add(`parts.${name}.library: There is no part called "${id}" in the library.`);
      continue;
    }

    const used = new Set<string>();
    for (const end of ends.filter((end) => end.part === name)) {
      const plug = part.plugs[end.pin];
      if (plug) plug.pins.forEach((pin) => used.add(pin));
      else if (part.loosePins.includes(end.pin)) used.add(end.pin);
      else
        problems.add(
          `connections.${end.connection}: The ${part.name} has no "${end.pin}". It has ${list([...Object.keys(part.plugs), ...part.loosePins])}.`,
        );
    }

    const mattering = part.pins.filter(
      (group) =>
        group.does === "power in" ||
        group.does === "carries" ||
        group.names.some((pin) => used.has(pin)),
    );
    for (const group of mattering)
      for (const reason of missingIn(group, list(group.names)))
        problems.add(`parts.${name}: ${reason}`);
    if (place) {
      if (part.inCase === "loose")
        problems.add(
          `parts.${name}.place: The ${part.name} is loose, so it can't sit on a wall. Take out its place.`,
        );
      for (const reason of [
        ...missingIn(part.millimetres, "millimetres"),
        ...missingIn(part.inCase, "inCase"),
      ])
        problems.add(`parts.${name}: ${reason}`);
    }
  }

  return [...problems];
}
