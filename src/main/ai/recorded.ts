import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import { readReply, replySchema, type Send } from "./ask";
import { sendToClaude } from "./claude";

const personal = /[\w.+-]+@[\w-]+\.\w|[\\/](users|home)[\\/]/i;

const recordingSchema = z
  .array(z.strictObject({ question: z.string(), reply: replySchema.strict() }))
  .refine((replies) => !personal.test(JSON.stringify(replies)), {
    error: "This recording holds an email address or someone's folder name.",
  });

const folder = join(import.meta.dirname, "recordings");

export function recorded(
  name: string,
  {
    file = join(folder, `${name}.json`),
    live = process.env.MODE === "record" && sendToClaude,
  } = {},
): Send {
  const replies: z.infer<typeof recordingSchema> = [];

  return async (asked, stop) => {
    const { question } = asked;
    if (live) {
      const reply = readReply(await live(asked, stop));
      if (reply.is_error) throw new Error(`Nothing was recorded. ${reply.result}`);
      replies.push({ question, reply });
      const checked = recordingSchema.parse(replies);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, `${JSON.stringify(checked, null, 2)}\n`);
      return JSON.stringify(reply);
    }
    const saved = existsSync(file) ? readFileSync(file, "utf8") : "[]";
    const found = recordingSchema
      .parse(JSON.parse(saved))
      .find((recording) => recording.question === question);
    if (!found)
      throw new Error(
        `"${name}" has no reply to this question. Run "npm run record" on a computer where Claude Code is signed in.`,
      );
    return JSON.stringify(found.reply);
  };
}
