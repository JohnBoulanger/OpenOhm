import { execFile, spawn } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import { z } from "zod";
import type { Send } from "./ask";

export type Claude = "missing" | "signed-out" | "ready";

const program = process.platform === "win32" ? "claude.exe" : "claude";

// An app opened from the Mac dock or a menu doesn't get the terminal's PATH, so look where each installer puts it too: https://code.claude.com/docs/en/setup
function places() {
  const { PATH = "", LOCALAPPDATA = "", APPDATA = "" } = process.env;
  const installers =
    process.platform === "win32"
      ? [
          join(LOCALAPPDATA, "Microsoft", "WinGet", "Links"),
          join(APPDATA, "npm", "node_modules", "@anthropic-ai", "claude-code", "bin"),
        ]
      : ["/opt/homebrew/bin", "/usr/local/bin"];
  return [join(homedir(), ".local", "bin"), ...PATH.split(delimiter), ...installers];
}

function canRun(path: string) {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

const findClaude = () =>
  places()
    .filter((folder) => isAbsolute(folder))
    .map((folder) => join(folder, program))
    .find(canRun);

export async function lookForClaude(): Promise<Claude> {
  const claude = findClaude();
  if (!claude) return "missing";
  return new Promise((resolve) => {
    spawn(claude, ["auth", "status", "--json"], {
      cwd: homedir(),
      stdio: "ignore",
      timeout: 30_000,
      windowsHide: true,
    })
      .on("error", () => resolve("signed-out"))
      .on("close", (code) => resolve(code === 0 ? "ready" : "signed-out"));
  });
}

export const sendToClaude: Send = async ({ instructions, background, question, shape }, stop) => {
  const claude = findClaude();
  if (!claude) return "Claude Code isn’t on this computer.";
  const given = {
    "--tools": "",
    "--system-prompt": instructions,
    "--output-format": "json",
    "--json-schema": JSON.stringify(z.toJSONSchema(shape, { target: "draft-7" })),
  };
  const output = await new Promise<string>((resolve) => {
    const { stdin } = execFile(
      claude,
      ["--print", "--safe-mode", "--no-session-persistence", ...Object.entries(given).flat()],
      { cwd: homedir(), maxBuffer: Infinity, signal: stop, windowsHide: true },
      (_, output, complaint) => resolve(output || complaint),
    );
    stdin?.on("error", () => undefined).end(background ? `${background}\n\n${question}` : question);
  });
  stop?.throwIfAborted();
  return output;
};
