import { expect, test } from "vitest";
import { checkGadget } from "./check";
import padFile from "./examples/shortcut-pad/gadget.json";
import potFile from "./examples/thirsty-plant-pot/gadget.json";
import lampFile from "./examples/weather-lamp/gadget.json";
import type { Gadget } from "./gadget";
import { known, testLibrary } from "./testLibrary";

const lamp = lampFile as unknown as Gadget;
const pot = potFile as unknown as Gadget;
const pad = padFile as unknown as Gadget;

type Change = (gadget: Gadget, library: typeof testLibrary) => void;

function problemsAfter(gadget: Gadget, change: Change) {
  const [changed, library] = [structuredClone(gadget), structuredClone(testLibrary)];
  change(changed, library);
  return checkGadget(changed, library);
}

const addPart = (gadget: Gadget, id: string, library: string, name: string) =>
  (gadget.parts[id] = { library, name, does: "A test." });

test.each([
  ["light", lamp],
  ["sensor", pot],
  ["button", pad],
])("finds nothing wrong with a sound %s gadget", (_, gadget) => {
  expect(checkGadget(gadget, testLibrary)).toEqual([]);
});

test.each<[string, Gadget, Change, string]>([
  [
    "two wires on one pin",
    lamp,
    (gadget) => (gadget.connections["ring-ground"]!.to = "ring.IN"),
    'connections.ring-ground, ring-data: "IN" on "Light ring" is used 2 times. Each pin or plug takes one wire or cable.',
  ],
  [
    "one cable in two places",
    pot,
    (gadget, library) => {
      library["adafruit-stemma-soil-sensor"].plugs["STEMMA"]!.fits = "JST SH 4-pin";
      gadget.connections["face-to-probe"]!.cable = "face-cable";
      delete gadget.parts["probe-cable"];
    },
    'connections.brain-to-face, face-to-probe: "Short cable" is used 2 times. Each connection needs its own cable.',
  ],
  [
    "a signal pin used by a wire and a plug",
    pot,
    (gadget, library) => {
      library["adafruit-rgb-matrix-13x9"].loosePins.push("SDA");
      addPart(gadget, "wires", "adafruit-silicone-wire-26awg", "Soft wire");
      gadget.connections["extra"] = { from: "brain.A3", to: "face.SDA", cable: "wires" };
    },
    'parts.face: "SDA" on "The face" is used twice, through "face.STEMMA QT left" and "face.STEMMA QT right" and "face.SDA".',
  ],
  [
    "a part nothing connects to",
    lamp,
    (gadget) => addPart(gadget, "spare", "adafruit-neokey-1x4", "Spare keys"),
    'parts.spare: Nothing connects to "Spare keys". Wire it up or take it out.',
  ],
  [
    "a wire that isn't in the parts",
    lamp,
    (gadget) => delete gadget.connections["ring-data"]!.cable,
    'connections.ring-data: Nothing joins "A3" on "The brain" and "IN" on "Light ring". Add a wire to the parts.',
  ],
  [
    "a cable that isn't in the parts",
    pad,
    (gadget) => {
      delete gadget.connections["keys-to-brain"]!.cable;
      delete gadget.parts["cable"];
    },
    'connections.keys-to-brain: "STEMMA QT" on "The brain" and "STEMMA QT left" on "The keys" need a cable between them. Add it to the parts.',
  ],
  [
    "a cable that is something else",
    lamp,
    (gadget) => (gadget.connections["ring-data"]!.cable = "power"),
    'connections.ring-data: "Power supply" isn\'t a wire or a cable.',
  ],
  [
    "a cable with the wrong ends",
    pot,
    (gadget) => (gadget.parts["probe-cable"]!.library = "adafruit-stemma-qt-cable"),
    'connections.face-to-probe: "Probe cable" doesn\'t fit "STEMMA QT right" on "The face" and "STEMMA" on "The soil probe".',
  ],
  [
    "a cable between single pins",
    lamp,
    (gadget) => {
      addPart(gadget, "cable", "adafruit-stemma-qt-cable", "Short cable");
      gadget.connections["ring-data"]!.cable = "cable";
    },
    'connections.ring-data: "Short cable" has plugs, but "A3" on "The brain" and "IN" on "Light ring" are single pins.',
  ],
  [
    "a cable with a wire missing",
    pad,
    (_, library) => library["adafruit-stemma-qt-cable"].plugs["one end"]!.pins.pop(),
    'connections.keys-to-brain: "Short cable" doesn\'t have the same number of pins as "STEMMA QT" on "The brain" and "STEMMA QT left" on "The keys".',
  ],
  [
    "plugs that don't fit each other",
    lamp,
    (gadget) => (gadget.connections["power-to-brain"]!.to = "brain.STEMMA QT"),
    'connections.power-to-brain: "USB-C" on "Power supply" and "STEMMA QT" on "The brain" don\'t fit each other. One is USB-C, the other JST SH 4-pin.',
  ],
  [
    "plugs with different numbers of pins",
    lamp,
    (_, library) => library["raspberry-pi-15w-usb-c-supply"].plugs["USB-C"]!.pins.push("GND"),
    'connections.power-to-brain: "USB-C" on "Power supply" and "USB-C" on "The brain" don\'t have the same number of pins.',
  ],
  [
    "a plug on a single pin",
    lamp,
    (gadget) => (gadget.connections["ring-data"]!.from = "brain.STEMMA QT"),
    'connections.ring-data: "STEMMA QT" on "The brain" and "IN" on "Light ring" can\'t join. One is a whole plug, one a single pin.',
  ],
  [
    "a short circuit",
    lamp,
    (gadget) => {
      gadget.connections["ring-ground"]!.to = "ring.V+";
      delete gadget.connections["ring-power"];
    },
    'connections.ring-ground: "V+" on "Light ring" is joined to "GND" on "The brain". Power wired straight to ground is a short circuit.',
  ],
  [
    "two things giving power to one wire",
    lamp,
    (gadget, library) => {
      library["raspberry-pi-15w-usb-c-supply"].loosePins.push("VBUS");
      addPart(gadget, "second", "raspberry-pi-15w-usb-c-supply", "Second supply");
      gadget.connections["second-power"] = { from: "second.VBUS", to: "brain.3V", cable: "wires" };
    },
    'connections.second-power: "VBUS" on "Second supply" is joined to "3V" on "The brain". Both give power, so they would push against each other.',
  ],
  [
    "a sending pin wired to power",
    lamp,
    (gadget) => (gadget.connections["ring-data"]!.to = "brain.3V"),
    'connections.ring-data: "A3" on "The brain" is joined to "3V" on "The brain". A pin that sends a signal can\'t be wired straight to power.',
  ],
  [
    "a sending pin wired to ground",
    lamp,
    (gadget, library) => {
      library["adafruit-neopixel-ring-16"].pins.push({ does: "ground", names: ["GND2"] });
      library["adafruit-neopixel-ring-16"].loosePins.push("GND2");
      gadget.connections["ring-data"]!.to = "ring.GND2";
    },
    'connections.ring-ground, ring-data: "A3" on "The brain" is joined to "GND" on "The brain". A pin that sends a signal can\'t be wired straight to ground.',
  ],
  [
    "a supply with too many volts",
    lamp,
    (_, library) =>
      Object.assign(library["raspberry-pi-15w-usb-c-supply"].pins[0]!, { volts: known(12) }),
    'connections.power-to-brain: "VBUS" on "Power supply" can reach 12 V, but "VBUS" on "The brain" takes at most 5.5 V. More could break it.',
  ],
  [
    "a supply with too few volts",
    lamp,
    (_, library) =>
      Object.assign(library["raspberry-pi-15w-usb-c-supply"].pins[0]!, { volts: known(3.3) }),
    'connections.power-to-brain: "VBUS" on "Power supply" can be as low as 3.3 V, but "VBUS" on "The brain" needs at least 4.75 V.',
  ],
  [
    "a reading pin wired to too many volts",
    lamp,
    (gadget, library) => {
      Object.assign(library["adafruit-neopixel-ring-16"].pins[2]!, {
        reads: { onFrom: known(2), max: known(3.6) },
      });
      library["raspberry-pi-15w-usb-c-supply"].loosePins.push("VBUS");
      gadget.connections["ring-data"]!.from = "power.VBUS";
    },
    'connections.ring-data: "VBUS" on "Power supply" can reach 5 V, but "IN" on "Light ring" takes at most 3.6 V. More could break it.',
  ],
  [
    "a signal too weak to notice",
    lamp,
    (_, library) =>
      Object.assign(library["adafruit-neopixel-ring-16"].pins[2]!, {
        reads: { onFrom: known(3.5), max: known(5) },
      }),
    'connections.ring-data: "A3" on "The brain" can be as low as 2.64 V, but "IN" on "Light ring" needs at least 3.5 V.',
  ],
  [
    "a signal too strong for the pin",
    lamp,
    (_, library) =>
      Object.assign(library["adafruit-neopixel-ring-16"].pins[2]!, {
        reads: { onFrom: known(1), max: known(1.8) },
      }),
    'connections.ring-data: "A3" on "The brain" can reach 3.3 V, but "IN" on "Light ring" takes at most 1.8 V. More could break it.',
  ],
  [
    "a signal nobody reads",
    lamp,
    (gadget) => (gadget.connections["ring-data"]!.to = "brain.A2"),
    'connections.ring-data: "A3" on "The brain" is joined to "A2" on "The brain". A signal needs a pin that sends it and a pin on another part that reads it.',
  ],
  [
    "a part with no power",
    lamp,
    (gadget) => delete gadget.connections["ring-power"],
    'parts.ring: Nothing gives power to "Light ring". Add a power supply.',
  ],
  [
    "parts that only power each other",
    lamp,
    (gadget, library) => {
      const ring = library["adafruit-neopixel-ring-16"];
      ring.pins.push({
        does: "power out",
        names: ["OUT"],
        volts: known(5),
        maxAmps: known(3),
        partUses: "nothing",
      });
      ring.plugs["USB-C"] = { fits: "USB-C", is: "plug", pins: ["OUT", "G"] };
      gadget.connections["power-to-brain"]!.from = "ring.USB-C";
      delete gadget.parts["power"];
    },
    'parts.brain, ring: The power goes round in a circle through "The brain" and "Light ring".',
  ],
  [
    "power with no way back",
    lamp,
    (gadget) => delete gadget.connections["ring-ground"],
    'parts.ring: "Light ring" gets power from "The brain", but no ground wire goes back to it.',
  ],
  [
    "a signal between parts that share no ground",
    lamp,
    (gadget, library) => {
      library["raspberry-pi-15w-usb-c-supply"].loosePins.push("VBUS", "GND");
      addPart(gadget, "second", "raspberry-pi-15w-usb-c-supply", "Second supply");
      gadget.connections["ring-power"]!.from = "second.VBUS";
      gadget.connections["ring-ground"]!.from = "second.GND";
    },
    'connections.ring-data: "The brain" and "Light ring" share a signal, so they need their grounds joined too.',
  ],
  [
    "a part that raises the voltage",
    lamp,
    (_, library) => {
      Object.assign(library["adafruit-qt-py-esp32-s3"].pins[1]!, { volts: known(5.4) });
    },
    'parts.brain: "The brain" turns 5 V into 5.4 V. OpenOhm can\'t add up the power for that yet.',
  ],
  [
    "a supply that is too weak",
    lamp,
    (gadget) => (gadget.parts["power"]!.library = "usb-c-cable-from-computer"),
    'parts.power: "VBUS" on "Power supply" can give other parts 0.9 A. A fifth of that stays spare, which leaves 0.72 A, but they can draw 1.1 A.',
  ],
  [
    "a board pin that can't spare enough",
    lamp,
    (gadget) => (gadget.connections["ring-power"]!.from = "brain.3V"),
    'parts.brain: "3V" on "The brain" can give other parts 0.1 A. A fifth of that stays spare, which leaves 0.08 A, but they can draw 0.5 A.',
  ],
  [
    "a wire too thin for what it carries",
    lamp,
    (gadget, library) => {
      const pins = [{ does: "carries", names: ["wire"], maxAmps: known(0.5) }];
      Object.assign(library, { thin: { ...library["adafruit-silicone-wire-26awg"], pins } });
      addPart(gadget, "thin", "thin", "Thin wire");
      gadget.connections["ring-power"]!.cable = "thin";
    },
    'connections.ring-power: "wire" on "Thin wire" can carry 0.5 A. A fifth of that stays spare, which leaves 0.4 A, but it has to carry 0.5 A.',
  ],
  [
    "a joiner too thin for what it carries",
    lamp,
    (gadget, library) => {
      const pins = [{ does: "carries", names: ["+"], maxAmps: known(0.5) }];
      const plugs = { tail: { fits: "tail", is: "socket", pins: ["+"] } };
      Object.assign(library, {
        joiner: { ...library["adafruit-silicone-wire-26awg"], pins, plugs, loosePins: ["+"] },
      });
      library["adafruit-neopixel-ring-16"].plugs["tail"] = {
        fits: "tail",
        is: "plug",
        pins: ["V+"],
      };
      addPart(gadget, "joiner", "joiner", "Joiner");
      gadget.connections["ring-power"]!.to = "joiner.+";
      gadget.connections["joiner-to-ring"] = { from: "joiner.tail", to: "ring.tail" };
    },
    'connections.joiner-to-ring: "+" on "Joiner" can carry 0.5 A. A fifth of that stays spare, which leaves 0.4 A, but it has to carry 0.5 A.',
  ],
  [
    "a part with no signal",
    lamp,
    (gadget) => delete gadget.connections["ring-data"],
    'parts.brain, ring: No signal wire reaches "The brain" or "Light ring".',
  ],
])("says what is wrong with %s", (_, gadget, change, reason) => {
  expect(problemsAfter(gadget, change)).toEqual([reason]);
});

test("every wire in the sound gadgets matters", () => {
  for (const gadget of [lamp, pot, pad])
    for (const wire of Object.keys(gadget.connections))
      expect(problemsAfter(gadget, (changed) => delete changed.connections[wire])).not.toEqual([]);
});

test("adds up everything behind a board and along a chain", () => {
  const weakSupply = (milliamps: number) =>
    problemsAfter(pot, (_, library) =>
      Object.assign(library["raspberry-pi-15w-usb-c-supply"].pins[0]!, {
        maxAmps: known(milliamps / 1000),
      }),
    );
  expect(weakSupply(825)).toEqual([]);
  expect(weakSupply(824)).toEqual([
    'parts.power: "VBUS" on "Power supply" can give other parts 0.824 A. A fifth of that stays spare, which leaves 0.659 A, but they can draw 0.66 A.',
  ]);
});

test("a missing number is named, and the wiring is still checked", () => {
  const problems = problemsAfter(lamp, (gadget, library) => {
    const missing = { value: null, missing: "Not published." };
    Object.assign(library["adafruit-qt-py-esp32-s3"].pins[0]!, { maxAmps: missing });
    delete gadget.connections["ring-ground"];
  });
  expect(problems).toEqual([
    'parts.brain: "VBUS".maxAmps is missing. Not published.',
    'parts.ring: "Light ring" gets power from "The brain", but no ground wire goes back to it.',
  ]);
});
