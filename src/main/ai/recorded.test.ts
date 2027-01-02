import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { z } from "zod";
import { recorded } from "./recorded";

let folder: string;
let file: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "openohm-"));
  file = join(folder, "lamp.json");
});
afterEach(() => rmSync(folder, { recursive: true }));

const asking = (question: string) => ({ instructions: "", question, shape: z.unknown() });
const says = (reply: object) => () =>
  Promise.resolve(JSON.stringify({ is_error: false, ...reply }));

test("Replies are kept in order, and only the parts the app reads", async () => {
  const session = { session_id: "59f36949", total_cost_usd: 0.02, modelUsage: {} };
  const live = says({ ...session, result: "ok", structured_output: { name: "Lamp" } });
  const record = recorded("lamp", { file, live });
  await record(asking("A lamp"));
  await record(asking("A red lamp"));

  const reply = { is_error: false, result: "ok", structured_output: { name: "Lamp" } };
  expect(JSON.parse(readFileSync(file, "utf8"))).toEqual([
    { question: "A lamp", reply },
    { question: "A red lamp", reply },
  ]);
  const replay = recorded("lamp", { file, live: false });
  expect(JSON.parse(await replay(asking("A red lamp")))).toEqual(reply);
});

test("A question with no recorded reply says how to record one", async () => {
  await recorded("lamp", { file, live: says({}) })(asking("A lamp"));
  const replay = recorded("lamp", { file, live: false });
  await expect(replay(asking("A radio"))).rejects.toThrow('Run "npm run record"');
});

test("A failed reply leaves the old recording alone", async () => {
  writeFileSync(file, "the old recording");
  const live = says({ is_error: true, result: "You've hit your session limit" });
  await expect(recorded("lamp", { file, live })(asking("A lamp"))).rejects.toThrow("session limit");
  expect(readFileSync(file, "utf8")).toBe("the old recording");
});

test.each(["Write to sam@example.com", "C:\\Users\\sam\\lamp", "/home/sam/lamp"])(
  "Nothing personal is recorded or replayed: %s",
  async (result) => {
    writeFileSync(file, "the old recording");
    const record = recorded("lamp", { file, live: says({ result }) });
    await expect(record(asking("A lamp"))).rejects.toThrow("email address");
    expect(readFileSync(file, "utf8")).toBe("the old recording");

    writeFileSync(
      file,
      JSON.stringify([{ question: "A lamp", reply: { is_error: false, result } }]),
    );
    const replay = recorded("lamp", { file, live: false });
    await expect(replay(asking("A lamp"))).rejects.toThrow("email address");
  },
);

test("A recording with anything extra in it is refused", async () => {
  const reply = { is_error: false, result: "ok", session_id: "59f36949" };
  writeFileSync(file, JSON.stringify([{ question: "A lamp", reply }]));
  const replay = recorded("lamp", { file, live: false });
  await expect(replay(asking("A lamp"))).rejects.toThrow("session_id");
});
