import type { Gadget } from "./gadget";
import type { Part } from "./part";

type Group = Part["pins"][number];
type Plug = Part["plugs"][string];
export type Library = Partial<Record<string, Part>>;

export type Pin = { id: string; part: string; label: string; group: Group; groupId: string };
export type Wire = { connection: string; from: Pin; to: Pin; through?: Pin };

type End = { name: string; part: string; label: string; plug?: Plug; pins: string[] };
type Cable = { label: string; record: Part };

const fitsInto = (one: Plug, other: Plug) => one.fits === other.fits && one.is !== other.is;

const listed = (names: string[]) => names.map((name) => `"${name}"`).join(" and ");

function joinPins(from: End, to: End, cable?: Cable): [string, string, string?][] | string {
  const both = `${from.label} and ${to.label}`;
  const wire = cable?.record.pins.find(({ does }) => does === "carries");
  if (cable && !wire) return `${cable.label} isn't a wire or a cable.`;

  if (!from.plug && !to.plug) {
    if (!cable) return `Nothing joins ${both}. Add a wire to the parts.`;
    const [inside] = cable.record.loosePins;
    if (inside === undefined) return `${cable.label} has plugs, but ${both} are single pins.`;
    return [[from.pins[0]!, to.pins[0]!, inside]];
  }
  if (!from.plug || !to.plug) return `${both} can't join. One is a whole plug, one a single pin.`;

  if (!cable) {
    if (from.plug.fits !== to.plug.fits)
      return `${both} don't fit each other. One is ${from.plug.fits}, the other ${to.plug.fits}.`;
    if (from.plug.is === to.plug.is)
      return `${both} need a cable between them. Add it to the parts.`;
    if (from.pins.length !== to.pins.length) return `${both} don't have the same number of pins.`;
    return from.pins.map((pin, index) => [pin, to.pins[index]!]);
  }

  const cablePlugs = Object.values(cable.record.plugs);
  for (const near of cablePlugs)
    for (const far of cablePlugs) {
      if (near === far || !fitsInto(near, from.plug) || !fitsInto(far, to.plug)) continue;
      if (near.pins.length !== from.pins.length || far.pins.length !== to.pins.length)
        return `${cable.label} doesn't have the same number of pins as ${both}.`;
      return near.pins.flatMap((inside, index) => {
        const end = to.pins[far.pins.indexOf(inside)];
        return end === undefined ? [] : [[from.pins[index]!, end, inside]];
      });
    }
  return `${cable.label} doesn't fit ${both}.`;
}

export function traceWires(gadget: Gadget, library: Library) {
  const problems: string[] = [];
  const wires: Wire[] = [];
  let unknown = false;

  const recordOf = (part: string) => library[gadget.parts[part]?.library ?? ""];
  const nameOf = (part: string) => `"${gadget.parts[part]!.name}"`;

  const pinOf = (part: string, name: string): Pin => {
    const group = recordOf(part)!.pins.find(({ names }) => names.includes(name))!;
    return {
      id: group.does === "ground" ? `${part} ground` : `${part}.${name}`,
      part,
      label: `"${name}" on ${nameOf(part)}`,
      group,
      groupId: `${part}: ${group.names.join(", ")}`,
    };
  };

  const endOf = (end: string): End | undefined => {
    const part = end.slice(0, end.indexOf("."));
    const name = end.slice(part.length + 1);
    const record = recordOf(part);
    const plug = record?.plugs[name];
    if (!plug && !record?.loosePins.includes(name)) return undefined;
    const label = `"${name}" on ${nameOf(part)}`;
    return { name: end, part, label, pins: plug?.pins ?? [name], ...(plug && { plug }) };
  };

  const used = new Map<string, string[]>();
  const use = (name: string, connection: string) =>
    used.set(name, [...(used.get(name) ?? []), connection]);
  const waysIn = new Map<string, { pin: Pin; ends: Map<string, End> }>();

  for (const [connection, { from, to, cable }] of Object.entries(gadget.connections)) {
    const [start, finish] = [endOf(from), endOf(to)];
    const record = cable === undefined ? undefined : recordOf(cable);
    if (!start || !finish || (cable !== undefined && !record)) {
      unknown = true;
      continue;
    }

    for (const end of [start, finish]) {
      use(end.name, connection);
      for (const name of end.pins) {
        const pin = pinOf(end.part, name);
        const way = waysIn.get(pin.id) ?? { pin, ends: new Map<string, End>() };
        waysIn.set(pin.id, way);
        way.ends.set(end.name, end);
      }
    }
    if (cable !== undefined && Object.keys(record!.plugs).length > 0) use(cable, connection);

    const joined = joinPins(
      start,
      finish,
      cable === undefined ? undefined : { label: nameOf(cable), record: record! },
    );
    if (typeof joined === "string") {
      problems.push(`connections.${connection}: ${joined}`);
      continue;
    }
    for (const [near, far, inside] of joined)
      wires.push({
        connection,
        from: pinOf(start.part, near),
        to: pinOf(finish.part, far),
        ...(cable !== undefined && inside !== undefined && { through: pinOf(cable, inside) }),
      });
  }

  for (const [name, connections] of used) {
    if (connections.length < 2) continue;
    const label = endOf(name)?.label;
    problems.push(
      `connections.${connections.join(", ")}: ${label ?? nameOf(name)} is used ${connections.length} times. ${label ? "Each pin or plug takes one wire or cable." : "Each connection needs its own cable."}`,
    );
  }

  for (const { pin, ends } of waysIn.values())
    if (pin.group.does === "signal" && ends.size > 1 && [...ends.values()].some((end) => !end.plug))
      problems.push(
        `parts.${pin.part}: ${pin.label} is used twice, through ${listed([...ends.values()].map(({ name }) => name))}.`,
      );

  const touched = new Set(
    Object.values(gadget.connections).flatMap(({ from, to, cable }) => [
      from.slice(0, from.indexOf(".")),
      to.slice(0, to.indexOf(".")),
      cable,
    ]),
  );
  for (const part of Object.keys(gadget.parts))
    if (!touched.has(part) && recordOf(part)?.pins.length)
      problems.push(
        `parts.${part}: Nothing connects to ${nameOf(part)}. Wire it up or take it out.`,
      );

  return { problems, wires, unknown };
}
