import { beforeEach, expect, test, vi } from "vitest";
import { library, plugSizes } from "../../gadget/parts";
import type { Question } from "../ai/ask";
import { everyCheck } from "../case/everyCheck";
import { designGadget, type Stage } from "./design";
import { askForParts } from "./questions";
import { answersFor } from "./testAnswers";

const request = "A little timer that helps me focus";
const [parts, placed] = answersFor("focus-cube");

let asked: Question[];
let stages: Stage["stage"][];

beforeEach(() => {
  asked = [];
  stages = [];
});

function design(answers: unknown[], everyProblem = () => Promise.resolve<string[]>([])) {
  const left = [...answers];
  return designGadget(request, {
    send: (question) => {
      asked.push(question);
      const answer = left.length > 1 ? left.shift() : left[0];
      return Promise.resolve(JSON.stringify({ is_error: false, structured_output: answer }));
    },
    library,
    plugSizes,
    everyProblem,
    tell: ({ stage }) => stages.push(stage),
  });
}

function partsWith(change: (gadget: NonNullable<typeof parts.gadget>) => void) {
  const changed = structuredClone(parts);
  change(changed.gadget!);
  return changed;
}

test(
  "a sentence becomes a gadget that passes every check, one stage at a time",
  { timeout: 30_000 },
  async () => {
    const designed = await design([parts, placed], () => Promise.resolve([]));
    if (!("gadget" in designed)) throw new Error(JSON.stringify(designed));
    expect(stages).toEqual(["parts", "case", "checks"]);
    expect(asked.map(({ question }) => question.includes(request))).toEqual([true, true]);
    expect(designed.says).toEqual([parts.says, placed.says]);
    expect(designed.gadget.parts["sparkfun-screw-m2-5-8mm"]).toMatchObject({ count: 8 });
    expect(await everyCheck(designed.gadget, library, plugSizes)).toEqual([]);
  },
);

test(
  "a case that fails a check goes back to Claude with the reason",
  { timeout: 30_000 },
  async () => {
    const narrow = structuredClone(placed);
    Object.assign(narrow.case.millimetres, { width: 40 });
    const designed = await designGadget(request, {
      send: (question) => {
        asked.push(question);
        const answer = [parts, narrow, placed][asked.length - 1];
        return Promise.resolve(JSON.stringify({ is_error: false, structured_output: answer }));
      },
      library,
      plugSizes,
      everyProblem: (gadget) => everyCheck(gadget, library, plugSizes),
      tell: ({ stage }) => stages.push(stage),
    });
    expect(stages).toEqual(["parts", "case", "checks", "case", "checks"]);
    expect(asked[2]!.question).toContain('"width":40');
    expect(asked[2]!.question).toContain("- parts.face: The 1.3 inch screen");
    expect(designed).toMatchObject({ gadget: { case: placed.case } });
  },
);

test.each<[string, unknown, string]>([
  [
    "a part that isn't in the library",
    partsWith(({ parts }) => (parts.beeper!.library = "loud-siren")),
    'There is no part called "loud-siren" in the library.',
  ],
  [
    "a part the case can't hold",
    partsWith(
      ({ parts }) => (parts.speaker = { ...parts.brain!, library: "adafruit-stemma-speaker" }),
    ),
    "parts.speaker: No screw in the library fits its 2.2 mm holes.",
  ],
  [
    "a board that gives too little power",
    partsWith(({ parts }) => (parts.brain!.library = "adafruit-qt-py-esp32-s3")),
    "leaves 0.08 A, but they can draw 0.29 A",
  ],
  ["an answer with nothing in it", { says: "Sure!" }, "The answer has no gadget in it."],
  ["an answer in the wrong shape", { gadget: parts.gadget }, "expected string, received undefined"],
  [
    "a gadget and a refusal at once",
    { ...parts, cannot: { because: "No.", instead: [] } },
    "Not both.",
  ],
])("%s goes back to Claude with the reason", { timeout: 30_000 }, async (_, wrong, reason) => {
  await design([wrong, parts, placed]);
  expect(stages).toEqual(["parts", "parts", "case", "checks"]);
  expect(asked[1]!.question).toContain(reason);
});

test("places for the wrong parts go back to Claude", async () => {
  const { face, ...others } = placed.places;
  await design([parts, { ...placed, places: { ...others, screen: face } }, placed]);
  expect(stages).toEqual(["parts", "case", "case", "checks"]);
  expect(asked[2]!.question).toContain('- places: Say where "face" goes.');
  expect(asked[2]!.question).toContain('- places: There is no part called "screen".');
});

test("when something is missing from the library, Claude says so and nothing is made", async () => {
  const cannot = { because: "I have no part that can spray water.", instead: ["A thirsty pot"] };
  expect(await design([{ says: "Sorry.", cannot }])).toEqual({
    cannot: cannot.because,
    instead: cannot.instead,
  });
  expect(asked).toHaveLength(1);
});

test("a gadget that never passes is never shown as finished", async () => {
  const designed = await design([parts, placed], () => Promise.resolve(["It doesn't fit."]));
  expect(designed).toEqual({ failed: ["It doesn't fit."] });
  expect(asked).toHaveLength(7);
});

test("when Claude can't answer, the reason comes back and nothing is tried again", async () => {
  const send = vi.fn(() => Promise.resolve('{"is_error":true,"result":"Session limit reached"}'));
  const tell = vi.fn();
  const everyProblem = () => Promise.resolve([]);
  expect(await designGadget(request, { send, library, plugSizes, everyProblem, tell })).toEqual({
    stopped: "Session limit reached",
  });
  expect(send).toHaveBeenCalledOnce();
});

test("stopping during the checks ends it, even when they pass", async () => {
  const stop = new AbortController();
  const answers = [parts, placed];
  const designing = designGadget(request, {
    send: () =>
      Promise.resolve(JSON.stringify({ is_error: false, structured_output: answers.shift() })),
    library,
    plugSizes,
    everyProblem: () => {
      stop.abort();
      return Promise.resolve([]);
    },
    tell: () => undefined,
    stop: stop.signal,
  });
  await expect(designing).rejects.toThrow("aborted");
});

test("Claude hears about every part, and which ones can't be used yet", () => {
  const { background = "" } = askForParts(request, library, []);
  const screws = Object.keys(library).filter((id) => library[id]?.screw);
  for (const id of Object.keys(library))
    expect(background.includes(`\n${id}: `)).toBe(!screws.includes(id));
  const refused = [...background.matchAll(/^(\S+): .*DON'T USE IT/gm)].map(([, id]) => id);
  expect(refused).toEqual([
    "adafruit-fruit-jam",
    "adafruit-matrix-portal-s3",
    "adafruit-neopixel-ring-16",
    "adafruit-rgb-matrix-64x32",
    "adafruit-stemma-speaker",
  ]);
});
