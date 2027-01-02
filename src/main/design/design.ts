import { checkGadget } from "../../gadget/check";
import { openGadget, type Gadget } from "../../gadget/gadget";
import type { Part, PlugSizes } from "../../gadget/part";
import { ask, type Question, type Send } from "../ai/ask";
import { addScrews, withoutScrews } from "../case/screws";
import { whyNotInACase } from "./describe";
import { askForCase, askForParts, type CaseAnswer, type PartsAnswer, type Try } from "./questions";

type Library = Partial<Record<string, Part>>;

export type Stage =
  | { stage: "parts"; tries: number }
  | { stage: "case"; tries: number; says: string; gadget: Gadget }
  | { stage: "checks"; tries: number; says: string; gadget: Gadget };

export type Designed =
  | { gadget: Gadget; says: string[] }
  | { cannot: string; instead: string[] }
  | { failed: string[] }
  | { stopped: string };

export type DesignEnd =
  | { id: string; says: string[] }
  | Exclude<Designed, { gadget: unknown }>
  | { broke: string }
  | { cancelled: true };

type Tools = {
  send: Send;
  library: Library;
  plugSizes: PlugSizes;
  everyProblem: (gadget: Gadget) => Promise<string[]>;
  tell: (stage: Stage) => void;
  stop?: AbortSignal;
};

const mostTries = 6;

type Judged<Result> = { result: Result } | { problems: string[] };

async function keepTrying<Answer, Result>(
  askAgain: (tries: Try[]) => Question<Answer>,
  judge: (answer: Answer, tries: number) => Judged<Result> | Promise<Judged<Result>>,
  { send, stop }: Tools,
  started: (tries: number) => void,
): Promise<{ result: Result } | { failed: string[] } | { stopped: string }> {
  const tries: Try[] = [];
  while (tries.length < mostTries) {
    started(tries.length + 1);
    const reply = await ask(send, askAgain(tries), stop);
    if ("stopped" in reply) return reply;
    const judged =
      "answer" in reply
        ? await judge(reply.answer, tries.length + 1)
        : { problems: [reply.problem] };
    stop?.throwIfAborted();
    if ("result" in judged) return judged;
    tries.push({ ...("answer" in reply && { answer: reply.answer }), ...judged });
  }
  return { failed: tries.at(-1)!.problems };
}

const noCaseYet = {
  shape: "box",
  colour: "white",
  millimetres: { width: 100, depth: 100, height: 100 },
} as const;

function reopen(gadget: Gadget): Judged<Gadget> {
  const opened = openGadget({ "gadget.json": JSON.stringify(gadget) });
  return "gadget" in opened ? { result: opened.gadget } : opened;
}

function judgeParts(
  answer: PartsAnswer,
  library: Library,
): Judged<PartsAnswer & { whole?: Gadget }> {
  if (answer.cannot && answer.gadget)
    return { problems: ["Give a gadget, or say why you can't make one. Not both."] };
  if (answer.cannot) return { result: answer };
  if (!answer.gadget) return { problems: ["The answer has no gadget in it."] };

  const { parts, ...rest } = answer.gadget;
  const opened = reopen({
    format: 1,
    ...rest,
    parts: withoutScrews(parts, library),
    case: noCaseYet,
    settings: {},
    code: [],
    steps: [],
  });
  if ("problems" in opened) return opened;
  const whole = opened.result;
  const problems = [
    ...checkGadget(whole, library),
    ...Object.entries(whole.parts).flatMap(([name, { library: id }]) =>
      whyNotInACase(id, library).map((reason) => `parts.${name}: ${reason}`),
    ),
  ];
  return problems.length > 0 ? { problems } : { result: { ...answer, whole } };
}

function putInCase(gadget: Gadget, answer: CaseAnswer, library: Library): Judged<Gadget> {
  const problems = [
    ...Object.entries(gadget.parts)
      .filter(([name, { library: id }]) => library[id]?.inCase !== "loose" && !answer.places[name])
      .map(([name]) => `places: Say where "${name}" goes.`),
    ...Object.keys(answer.places)
      .filter((name) => !gadget.parts[name])
      .map((name) => `places: There is no part called "${name}".`),
  ];
  if (problems.length > 0) return { problems };
  const parts = Object.fromEntries(
    Object.entries(gadget.parts).map(([name, part]) => {
      const place = answer.places[name];
      return [name, place ? { ...part, place } : part];
    }),
  );
  const screwed = addScrews({ ...gadget, parts, case: answer.case }, library);
  return "gadget" in screwed ? reopen(screwed.gadget) : screwed;
}

export async function designGadget(request: string, tools: Tools): Promise<Designed> {
  const { library, plugSizes, everyProblem, tell } = tools;

  const picked = await keepTrying(
    (tries) => askForParts(request, library, tries),
    (answer) => judgeParts(answer, library),
    tools,
    (tries) => tell({ stage: "parts", tries }),
  );
  if (!("result" in picked)) return picked;
  const { cannot, whole, says } = picked.result;
  if (cannot) return { cannot: cannot.because, instead: cannot.instead };
  if (!whole) return { failed: [] };

  const drawn = await keepTrying(
    (tries) => askForCase(request, whole, library, plugSizes, tries),
    async (answer, tries): Promise<Judged<{ gadget: Gadget; says: string[] }>> => {
      const placed = putInCase(whole, answer, library);
      if ("problems" in placed) return placed;
      tell({ stage: "checks", tries, says, gadget: placed.result });
      const problems = await everyProblem(placed.result);
      return problems.length > 0
        ? { problems }
        : { result: { gadget: placed.result, says: [says, answer.says] } };
    },
    tools,
    (tries) => tell({ stage: "case", tries, says, gadget: whole }),
  );
  return "result" in drawn ? drawn.result : drawn;
}
