import { spawn } from "node:child_process";
import { once } from "node:events";
import { rmSync } from "node:fs";

export default async function setUp() {
  rmSync("evidence", { recursive: true, force: true });
  if (process.platform !== "linux") return;
  const screen = spawn("Xvfb", ["-displayfd", "1", "-screen", "0", "3200x2000x24"], {
    stdio: ["ignore", "pipe", "ignore"],
  });
  const [display] = (await once(screen.stdout, "data")) as [Buffer];
  process.env.DISPLAY = `:${display.toString().trim()}`;
  return () => void screen.kill();
}
