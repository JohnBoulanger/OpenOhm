import { z } from "zod";

const datasheet = z.url({
  protocol: /^https$/,
  error: "Add the https link to the page of the maker's datasheet that gives this number.",
});

const known = z.strictObject({ value: z.number(), datasheet });

const unknown = z.strictObject({
  value: z.null(),
  missing: z.string().min(1, "Say what you looked for and couldn't find."),
});

const fact = z.union([known, unknown], {
  error: () =>
    'Write this number as {"value": 5, "datasheet": "https://…"}. If the datasheet doesn\'t say, write {"value": null, "missing": "what you couldn\'t find"}.',
});

export const partSchema = z.strictObject({
  name: z.string().min(1),
  does: z.string().min(1),
  pins: z.record(z.string(), fact),
  volts: z.strictObject({ min: fact, max: fact }),
  maxAmps: fact,
  millimetres: z.strictObject({ width: fact, depth: fact, height: fact }),
});
