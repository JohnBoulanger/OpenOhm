import { copyFileSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import {
  _electron,
  expect,
  test as base,
  type ElectronApplication,
  type Page,
} from "@playwright/test";

type Fixtures = {
  saved: "claude" | "none" | undefined;
  claudeCode: "missing" | "signed out" | "signed in";
  gadgets: string[];
  computer: { installClaudeCode: () => void; signIn: () => void; folder: string };
  app: ElectronApplication;
  claude: { answers: (answer: unknown) => Promise<void>; isAsked: () => Promise<boolean> };
  page: Page;
  photo: (name: string) => Promise<void>;
};

export async function setSize(page: Page, width: number, height: number) {
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 0,
    mobile: false,
  });
}

export const test = base.extend<Fixtures>({
  saved: [undefined, { option: true }],
  claudeCode: ["missing", { option: true }],
  gadgets: [[], { option: true }],
  computer: async ({ saved, claudeCode, gadgets }, use) => {
    const folder = mkdtempSync(join(tmpdir(), "openohm-"));
    const programs = join(folder, ".local", "bin");
    const computer = {
      folder,
      installClaudeCode() {
        mkdirSync(programs, { recursive: true });
        writeFileSync(
          join(folder, "auth.js"),
          'process.exit(require("node:fs").existsSync("signed-in") ? 0 : 1);',
        );
        const program = process.platform === "win32" ? "claude.exe" : "claude";
        copyFileSync(process.execPath, join(programs, program));
      },
      signIn: () => writeFileSync(join(folder, "signed-in"), ""),
    };
    mkdirSync(join(folder, "openohm"));
    if (saved) writeFileSync(join(folder, "openohm", "ai.json"), JSON.stringify({ ai: saved }));
    for (const sample of gadgets)
      cpSync(join("samples", sample), join(folder, "gadgets", sample), { recursive: true });
    if (claudeCode !== "missing") computer.installClaudeCode();
    if (claudeCode === "signed in") computer.signIn();
    await use(computer);
    rmSync(folder, { recursive: true, force: true, maxRetries: 10 });
  },
  app: async ({ computer }, use, testInfo) => {
    const order = String(testInfo.line).padStart(4, "0");
    const app = await _electron.launch({
      executablePath: process.env.PACKAGED_APP,
      args: [
        ...(process.env.PACKAGED_APP ? [] : ["."]),
        "--force-device-scale-factor=2",
        "--disable-gpu",
        "--enable-unsafe-swiftshader",
        `--user-data-dir=${join(computer.folder, "openohm")}`,
      ],
      env: {
        ...Object.fromEntries(
          Object.entries(process.env).filter(([name]) => name.toUpperCase() !== "PATH"),
        ),
        PATH: process.platform === "win32" ? "" : "/usr/bin:/bin",
        HOME: computer.folder,
        USERPROFILE: computer.folder,
        APPDATA: computer.folder,
        LOCALAPPDATA: computer.folder,
        OPENOHM_GADGETS: join(computer.folder, "gadgets"),
      },
      recordVideo: process.env.CI
        ? {
            dir: `evidence/video/${basename(testInfo.file)}-${order}`,
            size: { width: 1440, height: 900 },
          }
        : undefined,
    });
    await use(app);
    await app.close();
  },
  claude: async ({ app }, use) => {
    await app.evaluate(() => {
      const children = process.getBuiltinModule("node:child_process");
      type Answer = (error: Error | null, output: string, complaint: string) => void;
      const waiting: Answer[] = [];
      Object.assign(globalThis, { waiting });
      const execFile = (
        _: string,
        __: string[],
        options: { signal: AbortSignal },
        done: Answer,
      ) => {
        waiting.push(done);
        options.signal.addEventListener("abort", () => {
          waiting.splice(waiting.indexOf(done), 1);
          done(new Error("Stopped"), "", "");
        });
        return {};
      };
      Object.assign(children, { execFile });
      process.getBuiltinModule("node:module").syncBuiltinESMExports();
    });
    const isAsked = () =>
      app.evaluate(() => (globalThis as unknown as { waiting: unknown[] }).waiting.length > 0);
    await use({
      isAsked,
      async answers(answer) {
        await expect.poll(isAsked).toBe(true);
        await app.evaluate((_, output) => {
          const { waiting } = globalThis as unknown as {
            waiting: ((error: null, output: string, complaint: string) => void)[];
          };
          waiting.shift()?.(null, output, "");
        }, JSON.stringify(answer));
      },
    });
  },
  page: async ({ app }, use) => {
    const problems: string[] = [];
    const page = await app.firstWindow();
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text());
    });
    await page.addInitScript(() => {
      Math.random = () => 0;
    });
    await page.waitForLoadState();
    await setSize(page, 1440, 900);
    await page.reload();
    await use(page);
    expect(problems).toEqual([]);
  },
  photo: async ({ page }, use) => {
    await use(async (name) => {
      await page.screenshot({ path: `evidence/${name}.png`, animations: "disabled" });
    });
  },
});

export { expect };
