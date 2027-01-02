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

const names = z.array(words).min(1);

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

const shops = z
  .record(words, z.url({ protocol: /^https$/, error: "Add the https link to the part." }))
  .refine((list) => Object.keys(list).length >= 2, "List at least two shops that sell this part.");

const repeated = (list: string[]) => list.filter((name, index) => list.indexOf(name) !== index);

export const partSchema = z
  .strictObject({
    name: words,
    maker: words,
    makerNumber: words,
    does: words,
    picture,
    shops,
    millimetres: z.strictObject({ width: fact, depth: fact, height: fact }),
    pins: z.array(pins),
    loosePins: z.array(words),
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

    for (const name of repeated(described)) problem("pins", `"${name}" is described twice.`);
    for (const name of new Set(reachable))
      if (!described.includes(name)) problem("pins", `Nothing here says what "${name}" does.`);
    for (const name of described)
      if (!reachable.includes(name))
        problem("pins", `"${name}" isn't a loose pin or in a plug, so nothing can reach it.`);
    for (const name of Object.keys(part.plugs))
      if (part.loosePins.includes(name))
        problem("plugs", `"${name}" is the name of a plug and a loose pin.`);
  });

export type Part = z.infer<typeof partSchema>;
