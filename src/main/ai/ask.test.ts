import { expect, test } from "vitest";
import { z } from "zod";
import { ask } from "./ask";
import { recorded } from "./recorded";

const nameIt = {
  instructions:
    "You name gadgets that beginners want to build. Give this one a short, friendly name, and say what it does in one plain sentence.",
  question: "A cloud lamp that rains when it’s going to rain",
  shape: z.strictObject({ name: z.string().min(1).max(40), about: z.string().min(1) }),
};

const says = (reply: unknown) => () => Promise.resolve(JSON.stringify(reply));

test("Claude's answer comes back in the shape that was asked for", async () => {
  expect(await ask(recorded("name-a-gadget"), nameIt)).toEqual({
    answer: { name: expect.any(String) as string, about: expect.any(String) as string },
  });
});

test("An answer in the wrong shape is a problem that says what is wrong", async () => {
  const send = says({ is_error: false, result: "", structured_output: { name: "Rain Cloud" } });
  expect(await ask(send, nameIt)).toEqual({
    problem: "✖ Invalid input: expected string, received undefined\n  → at about",
  });
});

test("Words with no answer in them are a problem", async () => {
  const send = says({ is_error: false, result: "I can't help with that." });
  expect(await ask(send, nameIt)).toHaveProperty("problem");
});

test("When Claude can't answer, its reason comes back", async () => {
  const send = says({ is_error: true, result: "Not logged in · Please run /login" });
  expect(await ask(send, nameIt)).toEqual({ problem: "Not logged in · Please run /login" });
});

test.each(["error: unknown option '--safe-mode'", "{}"])(
  "Output that isn't a reply is a problem: %j",
  async (output) => {
    expect(await ask(() => Promise.resolve(output), nameIt)).toEqual({
      problem: `Claude didn’t answer. ${output}`,
    });
  },
);
