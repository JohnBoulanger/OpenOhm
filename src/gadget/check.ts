import type { Gadget } from "./gadget";
import { checkParts } from "./library";
import { at, netsOf, pinsIn, shown, that, thousandths, wiresBetween, type Fact } from "./nets";
import { checkPower } from "./power";
import { traceWires, type Library, type Pin, type Wire } from "./wiring";

type Limits = { min?: Fact; max?: Fact };

function checkVolts(net: Wire[], giver: Pin, gives: Limits, taker: Pin, takes: Limits) {
  const problems: string[] = [];
  const where = at(wiresBetween(net, giver.id, taker.id));
  const [low, high] = [thousandths(gives.min), thousandths(gives.max)];
  const [min, max] = [thousandths(takes.min), thousandths(takes.max)];
  if (low !== undefined && min !== undefined && low < min)
    problems.push(
      `${where}: ${giver.label} can be as low as ${shown(low, "V")}, but ${taker.label} needs at least ${shown(min, "V")}.`,
    );
  if (high !== undefined && max !== undefined && high > max)
    problems.push(
      `${where}: ${giver.label} can reach ${shown(high, "V")}, but ${taker.label} takes at most ${shown(max, "V")}. More could break it.`,
    );
  return problems;
}

function checkNet(net: Wire[]): string[] {
  const pins = pinsIn(net);
  const signals = pins.filter(that("signal"));
  const senders = signals.filter(({ group }) => group.sends);
  const inputs = pins.filter(that("power in"));
  const [source, secondSource] = pins.filter(that("power out"));
  const ground = pins.find(that("ground"));
  const power = source ?? inputs[0];
  const fixed = source ?? ground;

  const joined = (one: Pin, other: Pin, reason: string) => [
    `${at(wiresBetween(net, one.id, other.id))}: ${one.label} is joined to ${other.label}. ${reason}`,
  ];
  if (power && ground)
    return joined(power, ground, "Power wired straight to ground is a short circuit.");
  if (source && secondSource)
    return joined(source, secondSource, "Both give power, so they would push against each other.");
  if (fixed && senders[0])
    return joined(
      senders[0],
      fixed,
      `A pin that sends a signal can't be wired straight to ${source ? "power" : "ground"}.`,
    );

  const given = source && { min: source.group.volts, max: source.group.volts };
  const powered = given
    ? [
        ...inputs.flatMap((input) => checkVolts(net, source, given, input, input.group.volts)),
        ...signals.flatMap((reader) =>
          checkVolts(net, source, given, reader, { max: reader.group.reads!.max }),
        ),
      ]
    : [];

  const pairs = senders.flatMap((sender) =>
    signals
      .filter(({ part, group }) => part !== sender.part && group.reads)
      .map((reader) => ({ sender, reader })),
  );
  if (signals.length > 1 && !fixed && pairs.length === 0)
    return joined(
      signals[0]!,
      signals[1]!,
      "A signal needs a pin that sends it and a pin on another part that reads it.",
    );
  return [
    ...powered,
    ...pairs.flatMap(({ sender, reader }) =>
      checkVolts(net, sender, sender.group.sends!, reader, {
        min: reader.group.reads!.onFrom,
        max: reader.group.reads!.max,
      }),
    ),
  ];
}

function checkSignals(gadget: Gadget, library: Library, nets: Wire[][]) {
  const talks = Object.keys(gadget.parts).filter((part) =>
    library[gadget.parts[part]!.library]?.pins.some(({ does }) => does === "signal"),
  );
  const silent = talks.filter(
    (part) =>
      !nets.some((net) => pinsIn(net).some((pin) => pin.part === part && that("signal")(pin))),
  );
  return talks.length > 1 && silent.length > 0
    ? [
        `parts.${silent.join(", ")}: No signal wire reaches ${silent.map((part) => `"${gadget.parts[part]!.name}"`).join(" or ")}.`,
      ]
    : [];
}

export function checkGadget(gadget: Gadget, library: Library): string[] {
  const parts = checkParts(gadget, library);
  const { problems, wires, unknown } = traceWires(gadget, library);
  if (problems.length > 0 || unknown) return [...parts, ...problems];
  const nets = netsOf(wires);
  const wiring = nets.flatMap(checkNet);
  if (wiring.length > 0) return [...parts, ...wiring];
  return [...parts, ...checkSignals(gadget, library, nets), ...checkPower(gadget, library, nets)];
}
