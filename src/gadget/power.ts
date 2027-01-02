import type { Gadget } from "./gadget";
import { at, pinsIn, shown, that, thousandths, touches, wiresBetween, type PinThat } from "./nets";
import type { Library, Wire } from "./wiring";

type Feed = { source: PinThat<"power out">; input: PinThat<"power in">; net: Wire[] };
type Bench = {
  parts: string[];
  nameOf: (part: string) => string;
  groupsOf: (part: string) => NonNullable<Library[string]>["pins"];
  groundNet: (...parts: string[]) => Wire[] | undefined;
  nets: Wire[][];
  feeds: Feed[];
};

export const shareToUse = 0.8;

const spare = (limit: number) =>
  `${shown(limit, "A")}. A fifth of that stays spare, which leaves ${shown(limit * shareToUse, "A")}`;

function checkReach({ parts, nameOf, groupsOf, feeds }: Bench): string[] {
  const powered = new Set<string>();
  const needsPower = parts.filter((part) => {
    const needs = groupsOf(part).some(({ does }) => does === "power in");
    if (!needs) powered.add(part);
    return needs;
  });
  const feedsTo = (part: string) => feeds.filter(({ input }) => input.part === part);
  const ready = (part: string) =>
    !powered.has(part) &&
    feedsTo(part).length > 0 &&
    feedsTo(part).every(({ source }) => powered.has(source.part));
  for (let next = needsPower.find(ready); next; next = needsPower.find(ready)) powered.add(next);

  const unfed = needsPower.filter((part) => feedsTo(part).length === 0);
  if (unfed.length > 0)
    return unfed.map(
      (part) => `parts.${part}: Nothing gives power to ${nameOf(part)}. Add a power supply.`,
    );
  const circling = needsPower.filter((part) => !powered.has(part));
  if (circling.length > 0)
    return [
      `parts.${circling.join(", ")}: The power goes round in a circle through ${circling.map(nameOf).join(" and ")}.`,
    ];
  return [];
}

function checkGrounds({ nameOf, groupsOf, groundNet, nets, feeds }: Bench): string[] {
  const hasGround = (part: string) => groupsOf(part).some(({ does }) => does === "ground");
  const problems: string[] = [];
  const unreturned = new Set<string>();
  for (const { source, input } of feeds)
    if (source.part !== input.part && !groundNet(source.part, input.part)) {
      unreturned.add(input.part);
      problems.push(
        `parts.${input.part}: ${nameOf(input.part)} gets power from ${nameOf(source.part)}, but no ground wire goes back to it.`,
      );
    }
  for (const net of nets) {
    const [one, ...others] = [
      ...new Set(
        pinsIn(net)
          .filter(that("signal"))
          .map(({ part }) => part),
      ),
    ].filter((part) => hasGround(part) && !unreturned.has(part));
    for (const other of others)
      if (!groundNet(one!, other))
        problems.push(
          `${at(net)}: ${nameOf(one!)} and ${nameOf(other)} share a signal, so they need their grounds joined too.`,
        );
  }
  return problems;
}

function checkAmps({ nameOf, groupsOf, groundNet, feeds }: Bench): string[] {
  const routes = new Map(
    feeds.map((feed) => [`${feed.source.groupId} > ${feed.input.groupId}`, feed]),
  );
  const fromSource = (id: string): number =>
    [...routes.values()]
      .filter(({ source }) => source.groupId === id)
      .reduce((sum, { input }) => sum + intoInput(input), 0);
  const passedOn = (part: string) =>
    groupsOf(part)
      .filter(({ does }) => does === "power out")
      .reduce((sum, { names }) => sum + fromSource(`${part}: ${names.join(", ")}`), 0);
  const intoInput = ({ part, group }: PinThat<"power in">) =>
    (thousandths(group.maxAmps) ?? 0) + passedOn(part);

  const problems: string[] = [];
  for (const { source, input } of routes.values())
    for (const group of groupsOf(input.part)) {
      if (group.does !== "power out") continue;
      const [before, after] = [thousandths(source.group.volts), thousandths(group.volts)];
      if (before === undefined || after === undefined || after <= before) continue;
      if (fromSource(`${input.part}: ${group.names.join(", ")}`) > 0)
        problems.push(
          `parts.${input.part}: ${nameOf(input.part)} turns ${shown(before, "V")} into ${shown(after, "V")}. OpenOhm can't add up the power for that yet.`,
        );
    }

  const sources = new Map([...routes.values()].map(({ source }) => [source.groupId, source]));
  for (const source of sources.values()) {
    const { maxAmps, partUses } = source.group;
    const gives = thousandths(maxAmps);
    const kept = partUses === "nothing" ? 0 : thousandths(partUses);
    if (gives === undefined || kept === undefined) continue;
    const wanted = fromSource(source.groupId);
    if (wanted > (gives - kept) * shareToUse)
      problems.push(
        `parts.${source.part}: ${source.label} can give other parts ${spare(gives - kept)}, but they can draw ${shown(wanted, "A")}.`,
      );
  }

  const carried = new Map<string, { carrier: PinThat<"carries">; wire: Wire; draw: number }>();
  for (const [route, { source, input }] of routes) {
    const between = feeds
      .filter((feed) => `${feed.source.groupId} > ${feed.input.groupId}` === route)
      .flatMap((feed) => wiresBetween(feed.net, feed.source.id, feed.input.id));
    const back = groundNet(source.part, input.part);
    if (back) between.push(...wiresBetween(back, `${source.part} ground`, `${input.part} ground`));
    const carriers = new Map<string, { carrier: PinThat<"carries">; wire: Wire }>();
    for (const wire of between) {
      if (wire.through && that("carries")(wire.through))
        carriers.set(`${wire.connection} ${wire.through.id}`, { carrier: wire.through, wire });
      for (const carrier of [wire.from, wire.to].filter(that("carries")))
        carriers.set(carrier.id, { carrier, wire });
    }
    for (const [id, found] of carriers)
      carried.set(id, { ...found, draw: (carried.get(id)?.draw ?? 0) + intoInput(input) });
  }
  for (const { carrier, wire, draw } of carried.values()) {
    const limit = thousandths(carrier.group.maxAmps);
    if (limit !== undefined && draw > limit * shareToUse)
      problems.push(
        `${at([wire])}: ${carrier.label} can carry ${spare(limit)}, but it has to carry ${shown(draw, "A")}.`,
      );
  }

  return problems;
}

export function checkPower(gadget: Gadget, library: Library, nets: Wire[][]): string[] {
  const bench: Bench = {
    parts: Object.keys(gadget.parts),
    nameOf: (part) => `"${gadget.parts[part]!.name}"`,
    groupsOf: (part) => library[gadget.parts[part]!.library]?.pins ?? [],
    groundNet: (...parts) =>
      nets.find((net) =>
        parts.every((part) => net.some((wire) => touches(wire, `${part} ground`))),
      ),
    nets,
    feeds: nets.flatMap((net) => {
      const pins = pinsIn(net);
      const source = pins.find(that("power out"));
      return source ? pins.filter(that("power in")).map((input) => ({ source, input, net })) : [];
    }),
  };
  const unreached = checkReach(bench);
  return unreached.length > 0 ? unreached : [...checkGrounds(bench), ...checkAmps(bench)];
}
