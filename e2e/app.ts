import { basename } from "node:path";
import {
  _electron,
  expect,
  test as base,
  type ElectronApplication,
  type Page,
} from "@playwright/test";

type Fixtures = {
  app: ElectronApplication;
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
  app: async ({}, use, testInfo) => {
    const order = String(testInfo.line).padStart(4, "0");
    const app = await _electron.launch({
      executablePath: process.env.PACKAGED_APP,
      args: [...(process.env.PACKAGED_APP ? [] : ["."]), "--force-device-scale-factor=2"],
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
