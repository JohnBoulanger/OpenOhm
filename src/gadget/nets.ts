import type { Part } from "./part";
import type { Pin, Wire } from "./wiring";

type Group = Part["pins"][number];
export type PinThat<D extends Group["does"]> = Pin & { group: Extract<Group, { does: D }> };
export type Fact = { value: number | null };

export const thousandths = (fact?: Fact) =>
  fact?.value == null ? undefined : Math.round(fact.value * 1000);
export const shown = (amount: number, unit: string) => `${Math.round(amount) / 1000} ${unit}`;

export const that =
  <D extends Group["does"]>(does: D) =>
  (pin: Pin): pin is PinThat<D> =>
    pin.group.does === does;

export const pinsIn = (wires: Wire[]) => [
  ...new Map(wires.flatMap(({ from, to }) => [from, to]).map((pin) => [pin.id, pin])).values(),
];

export const touches = (wire: Wire, id: string) => wire.from.id === id || wire.to.id === id;

export function netsOf(wires: Wire[]) {
  let nets: Wire[][] = [];
  for (const wire of wires) {
    const joins = (net: Wire[]) =>
      net.some((other) => touches(other, wire.from.id) || touches(other, wire.to.id));
    nets = [...nets.filter((net) => !joins(net)), [...nets.filter(joins).flat(), wire]];
  }
  return nets;
}

export function wiresBetween(net: Wire[], one: string, other: string): Wire[] {
  const leadsOn = (id: string) =>
    id === one || id === other || net.filter((wire) => touches(wire, id)).length > 1;
  const kept = net.filter((wire) => leadsOn(wire.from.id) && leadsOn(wire.to.id));
  return kept.length === net.length ? net : wiresBetween(kept, one, other);
}

export const at = (wires: Wire[]) =>
  `connections.${[...new Set(wires.map(({ connection }) => connection))].join(", ")}`;
