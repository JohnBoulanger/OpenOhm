import { z } from "zod";

const words = z.string().trim().min(1);

const datasheet = z.url({
  protocol: /^https$/,
  error: "Add the https link to the page of the maker's datasheet that gives this number.",
});

const known = z.strictObject({
  value: z.number(),
  datasheet,
  says: z.string().trim().min(1, "Copy the words from the datasheet that give this number."),
  insteadOf: words.optional(),
});

const unknown = z.strictObject({
  value: z.null(),
  missing: z.string().trim().min(1, "Say what you looked for and couldn't find."),
});

const fact = z.union([known, unknown], {
  error: () =>
    'Write this number as {"value": 5, "datasheet": "https://…", "says": "the datasheet\'s own words"}. If the datasheet doesn\'t say, write {"value": null, "missing": "what you couldn\'t find"}.',
});

export type Fact = z.infer<typeof fact>;

const names = z.array(words).min(1);

export const sides = ["front", "back", "left", "right", "top", "bottom"] as const;

const spot = z.discriminatedUnion("side", [
  z.strictObject({ side: z.enum(["front", "back"]), fromLeft: fact, fromBottom: fact }),
  z.strictObject({ side: z.enum(["left", "right"]), fromFront: fact, fromBottom: fact }),
  z.strictObject({ side: z.enum(["top", "bottom"]), fromLeft: fact, fromFront: fact }),
]);

export type Spot = z.infer<typeof spot>;

const opening = z.union([
  z.strictObject({ at: spot, across: fact }),
  z.strictObject({ at: spot, width: fact, height: fact }),
]);

const inCase = z.union(
  [
    z.literal("loose"),
    z.strictObject({
      outward: z.enum(sides),
      board: z.strictObject({ bottom: fact, top: fact }),
      gap: fact.optional(),
      thickestWall: fact.optional(),
      sticksOut: fact.optional(),
      screwHoles: z.array(z.strictObject({ fromLeft: fact, fromFront: fact, across: fact })),
      openings: z.array(opening),
      sockets: z.record(words, spot),
      loosePins: z.record(words, spot),
    }),
  ],
  {
    error: () =>
      'Say how this part sits in a case, as parts/README.md explains, or write "loose" if nothing holds it, like a cable.',
  },
);

const pins = z.discriminatedUnion("does", [
  z.strictObject({
    does: z.literal("power in"),
    names,
    volts: z.strictObject({ min: fact, max: fact }),
    maxAmps: fact,
  }),
  z.strictObject({
    does: z.literal("power out"),
    names,
    volts: fact,
    maxAmps: fact,
    partUses: z.union([z.literal("nothing"), fact], {
      error: () =>
        'Say how much of this the part uses itself, written like the other numbers. Write "nothing" if it only powers other parts.',
    }),
  }),
  z.strictObject({ does: z.literal("ground"), names }),
  z.strictObject({ does: z.literal("carries"), names, maxAmps: fact }),
  z
    .strictObject({
      does: z.literal("signal"),
      names,
      sends: z.strictObject({ min: fact, max: fact }).optional(),
      reads: z.strictObject({ onFrom: fact, max: fact }).optional(),
    })
    .refine(({ sends, reads }) => sends ?? reads, "Say what this pin sends, reads, or both."),
]);

const howToNameAPicture =
  'Name a picture we made, like "pictures/knob.webp". If there isn\'t one yet, write {"missing": "why"}.';

const picture = z.union(
  [
    z.string().regex(/^pictures\/[\w-]+\.webp$/, howToNameAPicture),
    z.strictObject({ missing: words }),
  ],
  { error: () => howToNameAPicture },
);

const corner = z.tuple([z.number(), z.number(), z.number()]);

const shape = z
  .strictObject({
    from: corner,
    to: corner,
    colour: z.string().regex(/^#[\da-f]{6}$/, 'Write the colour like "#1d2530".'),
    round: z.enum(["x", "y", "z"]).optional(),
    hole: z.number().positive().optional(),
    narrows: z.number().positive().optional(),
  })
  .refine(
    ({ from, to }) => from.every((low, axis) => low < to[axis]!),
    'Every number in "to" has to be bigger than the one in "from".',
  );

const howToDescribeAModel =
  'List the shapes this part is made of, as parts/README.md explains. If its size isn\'t known, write {"missing": "why"}.';

export type Shape = z.infer<typeof shape>;

const model = z.union([z.array(shape).min(1), z.strictObject({ missing: words })], {
  error: () => howToDescribeAModel,
});

const shops = z
  .record(words, z.url({ protocol: /^https$/, error: "Add the https link to the part." }))
  .refine((list) => Object.keys(list).length >= 2, "List at least two shops that sell this part.");

const howToWriteAPrice =
  'Write the price as {"usDollars": 9.95, "shop": "one of the shops above", "read": "2027-01-02"}, for one of it or one pack. If no shop shows one in US dollars, write {"missing": "why"}.';

const price = z.union(
  [
    z.strictObject({ usDollars: z.number().positive(), shop: words, read: z.iso.date() }),
    z.strictObject({ missing: words }),
  ],
  { error: () => howToWriteAPrice },
);

const closeEnough = 0.1;

const repeated = (list: string[]) => list.filter((name, index) => list.indexOf(name) !== index);

export const partSchema = z
  .strictObject({
    name: words,
    maker: words,
    makerNumber: words,
    does: words,
    picture,
    shops,
    price,
    job: words.optional(),
    millimetres: z.strictObject({ width: fact, depth: fact, height: fact }),
    model,
    screw: z.strictObject({ across: fact, long: fact, inPack: fact.optional() }).optional(),
    goesOn: z.record(words, z.number()).optional(),
    inCase,
    pins: z.array(pins),
    loosePins: z.array(words),
    wireEnds: words.optional(),
    plugs: z.record(
      words,
      z.strictObject({ fits: words, is: z.enum(["plug", "socket"]), pins: names }),
    ),
  })
  .superRefine((part, context) => {
    const described = part.pins.flatMap((group) => group.names);
    const reachable = [
      ...part.loosePins,
      ...Object.values(part.plugs).flatMap((plug) => plug.pins),
    ];
    const problem = (path: string, message: string) =>
      context.addIssue({ code: "custom", path: [path], message });

    if ("shop" in part.price && !part.shops[part.price.shop])
      problem("price", `There is no link for the shop "${part.price.shop}".`);
    for (const name of repeated(described)) problem("pins", `"${name}" is described twice.`);
    for (const name of new Set(reachable))
      if (!described.includes(name)) problem("pins", `Nothing here says what "${name}" does.`);
    for (const name of described)
      if (!reachable.includes(name))
        problem("pins", `"${name}" isn't a loose pin or in a plug, so nothing can reach it.`);
    for (const name of Object.keys(part.plugs))
      if (part.loosePins.includes(name))
        problem("plugs", `"${name}" is the name of a plug and a loose pin.`);

    const carries = part.pins.some(({ does }) => does === "carries");
    if (carries && part.loosePins.length > 0 && !part.wireEnds)
      problem(
        "wireEnds",
        'Name what is on the wire\'s ends, from plugs/sizes.json. Write "bare" for a wire you solder.',
      );

    if (Array.isArray(part.model)) {
      const shapes = part.model;
      for (const [axis, side] of (["width", "depth", "height"] as const).entries()) {
        const { value } = part.millimetres[side];
        const low = Math.min(...shapes.map(({ from }) => from[axis]!));
        const high = Math.max(...shapes.map(({ to }) => to[axis]!));
        if (Math.abs(low) > closeEnough || (value !== null && Math.abs(high - value) > closeEnough))
          problem(
            "model",
            `The model's ${side} goes from ${low} to ${high} mm. It has to go from 0 to ${value ?? "its real size"}.`,
          );
      }
    }

    if (part.inCase === "loose") return;
    if (part.goesOn)
      problem("goesOn", "Only a loose part can go on another one. The case holds this one.");
    const { outward, openings, sockets, loosePins, sticksOut } = part.inCase;
    if (sticksOut && outward !== "top")
      problem("inCase", "Only a part whose top faces out can stick out through the wall.");
    for (const name of part.loosePins)
      if (!loosePins[name]) problem("inCase", `Say where the loose pin "${name}" sits.`);
    for (const name of Object.keys(loosePins))
      if (!part.loosePins.includes(name))
        problem("inCase", `There is no loose pin called "${name}".`);
    for (const name of Object.keys(part.plugs))
      if (!sockets[name]) problem("inCase", `Say where the "${name}" socket sits.`);
    for (const name of Object.keys(sockets))
      if (!part.plugs[name]) problem("inCase", `There is no plug called "${name}".`);
    if (openings.some(({ at }) => at.side !== outward))
      problem("inCase", `Openings go on the side that faces out, which is the ${outward}.`);
  });

export const plugSizesSchema = z.record(
  words,
  z.strictObject({ width: fact, height: fact, length: fact.optional() }),
);

export type PlugSizes = z.infer<typeof plugSizesSchema>;

export type Part = z.infer<typeof partSchema>;
