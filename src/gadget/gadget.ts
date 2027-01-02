import { z } from "zod";

export const latestFormat = 1;

const walls = ["front", "back", "left", "right", "top", "bottom"] as const;
const caseColours = ["white", "orange", "sage", "sky", "pink", "mustard", "cream"] as const;
const wireColours = [
  "red",
  "black",
  "white",
  "yellow",
  "orange",
  "green",
  "blue",
  "purple",
  "brown",
  "grey",
] as const;

const words = z.string().trim().min(1);
const size = z.number().positive();

const id = z.string().regex(/^[a-z][a-z0-9-]*$/, {
  error: 'Use small letters, numbers and dashes, like "power-cable".',
});

const end = z.string().regex(/^[a-z][a-z0-9-]*\.\S.*$/, {
  error: 'Write the part, a dot, then the name printed on it, like "brain.A3".',
});

const fileName = "[\\w-]+(\\.[\\w-]+)+";
export const gadgetFile = new RegExp(`^(gadget\\.json|(code|pictures)/${fileName})$`);

const insideFolder = (folder: string, example: string) =>
  z.string().regex(new RegExp(`^${folder}/${fileName}$`), {
    error: `Name a file in this gadget's ${folder} folder, like "${folder}/${example}".`,
  });

const place = z.strictObject({
  wall: z.enum(walls),
  right: z.number(),
  up: z.number(),
  turn: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
});

const part = z.strictObject({
  library: id,
  name: words,
  does: words,
  count: z.int().positive().optional(),
  place: place.optional(),
  shows: insideFolder("pictures", "smile.png").optional(),
});

const connection = z.strictObject({
  from: end,
  to: end,
  cable: id.optional(),
  colour: z.enum(wireColours).optional(),
});

const gadgetCase = z.discriminatedUnion("shape", [
  z.strictObject({
    shape: z.literal("box"),
    colour: z.enum(caseColours),
    millimetres: z.strictObject({ width: size, depth: size, height: size }),
  }),
  z.strictObject({
    shape: z.literal("round"),
    colour: z.enum(caseColours),
    millimetres: z.strictObject({ across: size, height: size }),
  }),
]);

const setting = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("slider"),
    name: words,
    value: z.number(),
    min: z.number(),
    max: z.number(),
    unit: z.string(),
  }),
  z.strictObject({ kind: z.literal("switch"), name: words, value: z.boolean() }),
  z.strictObject({ kind: z.literal("text"), name: words, value: z.string() }),
  z.strictObject({
    kind: z.literal("choice"),
    name: words,
    value: words,
    choices: z.array(words).min(2),
  }),
  z.strictObject({ kind: z.literal("secret"), name: words }),
]);

const explanation = z.strictObject({
  title: words,
  says: words,
  file: insideFolder("code", "code.py"),
  lines: z.tuple([z.int().positive(), z.int().positive()]),
});

const step = z.strictObject({
  title: words,
  do: words,
  worked: words,
  parts: z.array(id),
  connections: z.array(id),
});

export const gadgetSchema = z.strictObject({
  format: z.literal(latestFormat),
  name: words,
  about: words,
  parts: z.record(id, part),
  connections: z.record(id, connection),
  case: gadgetCase,
  settings: z.record(id, setting),
  code: z.array(explanation),
  steps: z.array(step),
});

export type Gadget = z.infer<typeof gadgetSchema>;

type Opened = { gadget: Gadget } | { problems: string[] };

const list = (names: Iterable<string>) => [...names].map((name) => `"${name}"`).join(", ");

const kinds: Record<string, string> = {
  string: "words in quotes",
  number: "a number",
  int: "a whole number",
  boolean: "true or false",
  array: "a list",
  object: "a group in { }",
  record: "a group in { }",
  tuple: "a pair",
};

const plainly: z.core.$ZodErrorMap = (issue) => {
  switch (issue.code) {
    case "unrecognized_keys":
      return `OpenOhm doesn't know ${list(issue.keys)}. Check the spelling or take it out.`;
    case "invalid_type":
      return issue.input === undefined
        ? `This is missing. It should be ${kinds[issue.expected] ?? issue.expected}.`
        : `This should be ${kinds[issue.expected] ?? issue.expected}.`;
    case "invalid_value":
      return `This should be one of ${issue.values.map((value) => JSON.stringify(value)).join(", ")}.`;
    case "invalid_union":
      return issue.discriminator
        ? `OpenOhm doesn't know this ${issue.discriminator}.`
        : "This isn't one of the choices.";
    case "too_small":
      return issue.origin === "number"
        ? "This has to be more than zero."
        : "This is empty. Fill it in.";
    default:
      return undefined;
  }
};

function mismatches(gadget: Gadget, files: Record<string, string>) {
  const problems: string[] = [];
  const parts = new Set(Object.keys(gadget.parts));
  const connections = Object.entries(gadget.connections);
  const connectionNames = new Set(Object.keys(gadget.connections));

  const needPart = (where: string, name: string) => {
    if (!parts.has(name))
      problems.push(`${where}: There is no part called "${name}". The parts are ${list(parts)}.`);
  };
  const needFile = (where: string, file: string) => {
    if (files[file] === undefined)
      problems.push(`${where}: The file "${file}" isn't in this gadget's folder.`);
  };

  const joined = new Set(
    connections.flatMap(([, { from, to, cable }]) => [
      from.slice(0, from.indexOf(".")),
      to.slice(0, to.indexOf(".")),
      cable,
    ]),
  );
  for (const [name, { shows, count, place }] of Object.entries(gadget.parts)) {
    if (shows) needFile(`parts.${name}.shows`, shows);
    if (count && count > 1 && (place || joined.has(name)))
      problems.push(
        `parts.${name}.count: Each part that is wired up or sits on a wall needs its own entry. Only loose things like screws can share one.`,
      );
  }

  for (const [name, { from, to, cable }] of connections) {
    needPart(`connections.${name}.from`, from.slice(0, from.indexOf(".")));
    needPart(`connections.${name}.to`, to.slice(0, to.indexOf(".")));
    if (cable) needPart(`connections.${name}.cable`, cable);
    if (from === to) problems.push(`connections.${name}: Both ends are "${from}".`);
  }

  for (const [name, entry] of Object.entries(gadget.settings)) {
    if (entry.kind === "slider" && !(entry.min <= entry.value && entry.value <= entry.max))
      problems.push(
        `settings.${name}: ${entry.value} isn't between ${entry.min} and ${entry.max}.`,
      );
    if (entry.kind === "choice" && !entry.choices.includes(entry.value))
      problems.push(
        `settings.${name}: "${entry.value}" isn't one of the choices, ${list(entry.choices)}.`,
      );
  }

  gadget.code.forEach(({ file, lines: [first, last] }, index) => {
    needFile(`code.${index}.file`, file);
    const length = files[file]?.trimEnd().split("\n").length;
    if (length !== undefined && (first > last || last > length))
      problems.push(
        `code.${index}.lines: ${first} to ${last} isn't in "${file}", which has ${length} lines.`,
      );
  });

  gadget.steps.forEach((entry, index) => {
    for (const name of entry.parts) needPart(`steps.${index}.parts`, name);
    for (const name of entry.connections)
      if (!connectionNames.has(name))
        problems.push(`steps.${index}.connections: There is no connection called "${name}".`);
  });

  if (gadget.steps.length > 0)
    for (const name of connectionNames) {
      const times = gadget.steps.flatMap((entry) => entry.connections).filter((n) => n === name);
      if (times.length !== 1)
        problems.push(
          `steps: The connection "${name}" is in ${times.length === 0 ? "no step" : `${times.length} steps`}. It should be in exactly one.`,
        );
    }

  return problems;
}

export function openGadget(files: Record<string, string>): Opened {
  const text = files["gadget.json"];
  if (text === undefined) return { problems: ["This folder has no gadget.json."] };

  let written: unknown;
  try {
    written = JSON.parse(text);
  } catch (error) {
    return { problems: [`gadget.json isn't finished or has a typing mistake. ${String(error)}`] };
  }

  const { data: version } = z.object({ format: z.int().positive() }).safeParse(written);
  if (version && version.format > latestFormat)
    return {
      problems: [
        `This gadget was made with a newer OpenOhm (format ${version.format}). Update OpenOhm to open it.`,
      ],
    };

  const { data: gadget, error } = gadgetSchema.safeParse(written, { error: plainly });
  if (error)
    return {
      problems: error.issues.map(({ path, message }) =>
        path.length > 0 ? `${path.join(".")}: ${message}` : message,
      ),
    };

  const problems = mismatches(gadget, files);
  return problems.length > 0 ? { problems } : { gadget };
}
