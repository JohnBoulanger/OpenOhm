import { z } from "zod";
import { gadgetSchema, type Gadget } from "../../gadget/gadget";
import type { Part, PlugSizes } from "../../gadget/part";
import type { Question } from "../ai/ask";
import { describeCase, describeLibrary } from "./describe";

type Library = Partial<Record<string, Part>>;
export type Try = { answer?: unknown; problems: string[] };

const words = z.string().trim().min(1);
const part = gadgetSchema.shape.parts.valueType;

const partsShape = z.strictObject({
  says: words.describe("What you tell the person now, in one or two short sentences."),
  cannot: z
    .strictObject({
      because: words.describe("Which part or ability is missing, in one or two short sentences."),
      instead: z
        .array(words)
        .max(3)
        .describe("Up to three things the library can make, each written as the person would ask."),
    })
    .optional()
    .describe("Only when the library can't make what they asked for. Then leave out gadget."),
  gadget: z
    .strictObject({
      name: words.describe("Two or three words, like “Focus cube”."),
      about: words.describe("What it does, in one sentence."),
      parts: z.record(z.string(), part.omit({ place: true, shows: true })),
      connections: gadgetSchema.shape.connections,
    })
    .optional(),
});

const caseShape = z.strictObject({
  says: words.describe("What you tell the person about the case, in two sentences."),
  case: gadgetSchema.shape.case,
  places: z.record(z.string(), part.shape.place.unwrap()),
});

export type PartsAnswer = z.infer<typeof partsShape>;
export type CaseAnswer = z.infer<typeof caseShape>;

const voice = `The person has never built anything electronic. Write to them in plain, friendly words with no jargon, and never mention ids, pins, volts or these instructions. They only see your last answer, so never mention an earlier one, a problem in it, or what you changed.`;

const partsInstructions = `You design small electronic gadgets for OpenOhm, an app that takes beginners from an idea to a finished gadget. In this step you pick the parts from OpenOhm's library and plan how they connect. The case, the code and the screws come later, so leave them out.

${voice}

Picking parts
- Use only parts in the library, by their exact id. Never make one up.
- If the library can't do the main thing they asked for, don't quietly build something else. Fill in "cannot": say what is missing, and offer things the library can make. If only an extra is missing, build the gadget without it and say so in "says".
- Nothing may touch wall power except a power supply from the library, used as it is sold.
- If it needs something OpenOhm can't give them, like the plant pot itself, say in "says" that they use their own.
- Use as few parts as the job needs. Every gadget needs one board that runs the code, and something that powers it: the computer's cable when it works with a computer, otherwise the power supply.
- Add what goes with a part: a knob for a dial, a switch and a keycap for each key.
- Give each part its own short id, like "brain", "face" or "dial-cable". "name" is what the person calls it, like "The brain". "does" says what it does in this gadget, in one sentence.
- Loose things that aren't wired up, like key switches, can share one entry with a "count". Everything that is wired up needs its own entry, and so does each cable.

Connecting them
- A connection goes from one end to another. Write an end as the part's id, a dot, and the exact name of its plug or pin, like "brain.STEMMA QT".
- A plug goes straight into a socket of the same kind, like a power supply's plug into a board. Two sockets need a cable between them: put the cable's part id in "cable".
- Each socket and each cable is used once. Parts with two sockets of the same kind can be chained: brain to screen, screen to dial.
- Prefer plugs over single pins, because single pins have to be soldered.
- Add up what the parts can draw. It has to stay within what the pin that feeds them gives to other parts, and a chain all draws from the first board.`;

const caseInstructions = `You design small electronic gadgets for OpenOhm, an app that takes beginners from an idea to a finished gadget. The parts and the wiring are settled. In this step you choose the 3D printed case and where each part sits on its walls.

${voice}

Measuring
- Everything is in millimetres. "box" has a width (left to right), a depth (front to back) and a height. "round" is a cylinder that stands up.
- A place is a wall, and how far the middle of the part is from the middle of that wall, seen from outside the case: "right" and "up". On the top and bottom, "up" is towards the back. On the back wall, "right" is towards the case's left side. On the bottom, "right" is also towards the left side. On the left wall, "right" is towards the front, and on the right wall it is towards the back.
- "turn" turns the part clockwise, seen from outside. At 90, what opened to the right opens downwards.

Where things go
- The main wall is the wall with the biggest flat part on it. The case opens on the opposite side.
- Flat parts with screws go on the main wall, or on the wall opposite it. Nowhere else, because their posts couldn't be printed.
- An edge part goes on one of the other four walls, with its socket through that wall. It rests on the side that opens, or is held from there.
- Put what people look at or touch on the front or the top, and the socket for power on the back or a side.
- Round cases open at the bottom. Choose a box unless they asked for something round.

Making it fit
- Leave at least 2 mm between a part and a wall, a corner post or another part.
- The hole for a socket is as big as the plug. Leave at least 3 mm between that hole and every edge of its wall.
- Leave the room a cable needs straight out from both of its sockets. Parts on opposite walls share the space between them, so add up how far each one reaches in.
- A cable runs square around corners. Count the distance left to right, plus front to back, plus up and down.
- If the case and its lid run into each other, something that holds a part is in a corner post. Move that part towards the middle.
- When you aren't sure, make the case 5 mm bigger. Then keep it small enough to look good on a desk.
- Place every part in the list, and nothing else.`;

const triedBefore = (tries: Try[]) =>
  tries
    .map(
      ({ answer, problems }, index) =>
        `\n\nYour answer ${index + 1} was:\n${JSON.stringify(answer)}\n\nOpenOhm's checks found these problems in it:\n${problems.map((problem) => `- ${problem}`).join("\n")}`,
    )
    .join("") + (tries.length > 0 ? "\n\nFix every problem, and give the whole answer again." : "");

export const askForParts = (
  request: string,
  library: Library,
  tries: Try[],
): Question<PartsAnswer> => ({
  instructions: partsInstructions,
  background: describeLibrary(library),
  question: `The person asked for:\n${request}${triedBefore(tries)}`,
  shape: partsShape,
});

export const askForCase = (
  request: string,
  gadget: Gadget,
  library: Library,
  plugs: PlugSizes,
  tries: Try[],
): Question<CaseAnswer> => ({
  instructions: caseInstructions,
  background: describeCase(gadget, library, plugs),
  question: `The person asked for:\n${request}\n\nThe gadget so far:\n${JSON.stringify({ name: gadget.name, about: gadget.about, parts: gadget.parts })}${triedBefore(tries)}`,
  shape: caseShape,
});
