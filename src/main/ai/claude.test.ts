import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { sendToClaude } from "./claude";

const lamp = {
  instructions: "Name this gadget.",
  background: "The parts are a bulb and a shade.",
  question: "A lamp that’s “warm”",
  shape: z.strictObject({ name: z.string() }),
};

describe.skipIf(process.platform === "win32")("With a stand-in for Claude Code", () => {
  let home: string;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "openohm-"));
    vi.stubEnv("HOME", home);
    mkdirSync(join(home, ".local", "bin"), { recursive: true });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(home, { recursive: true });
  });

  function install(script: string) {
    const program = join(home, ".local", "bin", "claude");
    writeFileSync(program, `#!${process.execPath}\n${script}`);
    chmodSync(program, 0o755);
  }

  test("Claude gets the question, the instructions and the shape, and no tools", async () => {
    install(`
      const question = require("node:fs").readFileSync(0, "utf8");
      console.log(JSON.stringify({ question, given: process.argv.slice(2) }));
      process.exitCode = 1;
    `);
    const { question, given } = JSON.parse(await sendToClaude(lamp)) as {
      question: string;
      given: string[];
    };
    const after = (name: string) => given[given.indexOf(name) + 1];
    expect(question).toBe(`${lamp.background}\n\n${lamp.question}`);
    expect(after("--system-prompt")).toBe(lamp.instructions);
    expect(after("--tools")).toBe("");
    expect(JSON.parse(after("--json-schema") ?? "")).toMatchObject({
      $schema: "http://json-schema.org/draft-07/schema#",
      required: ["name"],
    });
    expect(given).toContain("--safe-mode");
  });

  test("When Claude Code refuses to start, its complaint comes back", async () => {
    install("console.error('error: unknown option'); process.exitCode = 1;");
    expect(await sendToClaude(lamp)).toBe("error: unknown option\n");
  });

  test("Stopping ends Claude straight away", async () => {
    install("setTimeout(() => {}, 60_000);");
    const stop = new AbortController();
    const answer = sendToClaude(lamp, stop.signal);
    stop.abort();
    await expect(answer).rejects.toThrow("aborted");
  });

  test("A Claude that closes before reading a long question does no harm", async () => {
    install("process.stdin.destroy();");
    const question = "A lamp. ".repeat(200_000);
    expect(await sendToClaude({ ...lamp, question })).toBe("");
  });
});
