import { z } from "zod";

export type Question<Answer = unknown> = {
  instructions: string;
  background?: string;
  question: string;
  shape: z.ZodType<Answer>;
};

export type Send = (question: Question, stop?: AbortSignal) => Promise<string>;

export const replySchema = z.object({
  is_error: z.boolean(),
  result: z.string().optional(),
  structured_output: z.unknown().optional(),
});

export function readReply(output: string): z.infer<typeof replySchema> {
  try {
    return replySchema.parse(JSON.parse(output));
  } catch {
    return { is_error: true, result: `Claude didn’t answer. ${output}`.trim() };
  }
}

export async function ask<Answer>(
  send: Send,
  question: Question<Answer>,
  stop?: AbortSignal,
): Promise<{ answer: Answer } | { problem: string } | { stopped: string }> {
  const { is_error, result = "", structured_output } = readReply(await send(question, stop));
  if (is_error) return { stopped: result };
  const { data, error } = question.shape.safeParse(structured_output);
  return error ? { problem: z.prettifyError(error) } : { answer: data };
}
