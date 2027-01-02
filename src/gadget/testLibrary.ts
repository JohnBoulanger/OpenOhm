import board from "../../parts/adafruit-qt-py-esp32-s3.json";
import { partSchema, type Part } from "./part";

export const known = (value: number) => ({
  value,
  datasheet: "https://example.com",
  says: "a test",
});

const brain = partSchema.parse(board);

const powerIn = (name: string, maxAmps: number): Part["pins"][number] => ({
  does: "power in",
  names: [name],
  volts: { min: known(3), max: known(5.5) },
  maxAmps: known(maxAmps),
});
const ground: Part["pins"][number] = { does: "ground", names: ["GND"] };
const talks = (...names: string[]): Part["pins"][number] => ({
  does: "signal",
  names,
  sends: { min: known(3), max: known(3.3) },
  reads: { onFrom: known(2.3), max: known(3.6) },
});
const socket = (fits: string, ...pins: string[]) => ({ fits, is: "socket" as const, pins });
const plug = (fits: string, ...pins: string[]) => ({ fits, is: "plug" as const, pins });

const part = (name: string, pins: Part["pins"], ways: Partial<Part>): Part => ({
  ...brain,
  name,
  pins,
  loosePins: [],
  plugs: {},
  ...ways,
});

const supply = (name: string, maxAmps: number) =>
  part(
    name,
    [
      {
        does: "power out",
        names: ["VBUS"],
        volts: known(5),
        maxAmps: known(maxAmps),
        partUses: "nothing",
      },
      ground,
    ],
    { plugs: { "USB-C": plug("USB-C", "VBUS", "GND") } },
  );

const cable = (name: string, one: string, other: string) => {
  const inside = ["black", "red", "blue", "yellow"];
  return part(name, [{ does: "carries", names: inside, maxAmps: known(1) }], {
    plugs: { "one end": plug(one, ...inside), "other end": plug(other, ...inside) },
  });
};

const small = "JST SH 4-pin";
const big = "JST PH 4-pin";
const chained = (name: string, maxAmps: number, plugs: Record<string, string>) =>
  part(name, [powerIn("V", maxAmps), ground, talks("SDA", "SCL")], {
    plugs: Object.fromEntries(
      Object.entries(plugs).map(([plugName, fits]) => [
        plugName,
        socket(fits, "GND", "V", "SDA", "SCL"),
      ]),
    ),
  });

export const testLibrary = {
  "adafruit-qt-py-esp32-s3": {
    ...brain,
    pins: brain.pins.map((group) =>
      group.does === "power in"
        ? { ...group, maxAmps: known(0.6) }
        : group.names.includes("5V") && group.does === "power out"
          ? { ...group, maxAmps: known(1), partUses: "nothing" as const }
          : group,
    ),
  },
  "adafruit-neopixel-ring-16": part(
    "Test ring",
    [
      powerIn("V+", 0.5),
      { does: "ground", names: ["G"] },
      { does: "signal", names: ["IN"], reads: { onFrom: known(2), max: known(6) } },
    ],
    { loosePins: ["V+", "G", "IN"] },
  ),
  "adafruit-silicone-wire-26awg": part(
    "Test wires",
    [{ does: "carries", names: ["wire"], maxAmps: known(1) }],
    {
      loosePins: ["wire"],
    },
  ),
  "raspberry-pi-15w-usb-c-supply": supply("Test supply", 3),
  "usb-c-cable-from-computer": supply("Test computer cable", 0.9),
  "adafruit-stemma-qt-cable": cable("Test cable", small, small),
  "adafruit-stemma-to-qt-cable": cable("Test probe cable", small, big),
  "adafruit-rgb-matrix-13x9": chained("Test face", 0.05, {
    "STEMMA QT left": small,
    "STEMMA QT right": small,
  }),
  "adafruit-stemma-soil-sensor": chained("Test probe", 0.01, { STEMMA: big }),
  "adafruit-neokey-1x4": chained("Test keys", 0.05, {
    "STEMMA QT left": small,
    "STEMMA QT right": small,
  }),
} satisfies Record<string, Part>;
