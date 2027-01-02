import { expect, setSize, test } from "./app";

const plugIn = { name: "Plug in your AI" };

test.describe("With Claude Code signed in", () => {
  test.use({ claudeCode: "signed in" });

  test("A first launch ends with the bulb lit, and stays that way", async ({ page, photo }) => {
    await expect(page.getByRole("heading", plugIn)).toBeVisible();
    await expect(page.getByText("Ready", { exact: true })).toBeVisible();
    await photo("1-plug-in-your-ai");
    await expect(page).toHaveScreenshot("plug-in.png");

    await page.getByRole("button", { name: "Claude" }).click();
    await expect(page.getByRole("heading", { name: "And we’re on." })).toBeVisible();
    await expect(page.getByAltText("The OpenOhm bulb, lit and awake")).toBeVisible();
    await photo("2-plugged-in");
    await expect(page).toHaveScreenshot("plugged-in.png");

    await page.getByRole("button", { name: "Make my first gadget" }).click();
    await expect(page.getByAltText("The OpenOhm bulb, lit and awake")).toBeVisible();
    await photo("3-home-lit");
    await expect(page).toHaveScreenshot("home-lit.png");

    await page.getByRole("button", { name: "Say something else" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("What does your desk need?");

    await page.reload();
    await expect(page.getByAltText("The OpenOhm bulb, lit and awake")).toBeVisible();
  });
});

test("Claude Code is spotted as it arrives and is signed in", async ({
  app,
  page,
  computer,
  photo,
}) => {
  await page.getByRole("button", { name: "Claude" }).click();
  await expect(page.getByText("Nothing found yet")).toBeVisible();
  await photo("4-get-claude-code");
  await expect(page).toHaveScreenshot("get-claude-code.png");

  await app.evaluate(({ shell }) => {
    shell.openExternal = (address) => {
      process.env.OPENED = address;
      return Promise.resolve();
    };
  });
  await page.getByRole("button", { name: "Get Claude Code" }).click();
  await expect
    .poll(() => app.evaluate(() => process.env.OPENED))
    .toBe("https://code.claude.com/docs/en/terminal-guide");

  computer.installClaudeCode();
  await expect(page.getByText("Found it. Now sign in to it.")).toBeVisible();
  await photo("5-now-sign-in");

  computer.signIn();
  await expect(page.getByRole("heading", { name: "And we’re on." })).toBeVisible();
});

test("You can look around with no AI, and plug one in later", async ({ page }) => {
  await page.getByRole("button", { name: "Look around first" }).click();
  await expect(page.getByText("No AI plugged in")).toBeVisible();

  await page.reload();
  await expect(page.getByText("No AI plugged in")).toBeVisible();

  await page.getByRole("button", plugIn).click();
  await expect(page.getByRole("heading", plugIn)).toBeVisible();
});

test.describe("When Claude Code was signed out since last time", () => {
  test.use({ saved: "claude", claudeCode: "signed out" });

  test("Home still opens, with the bulb asleep", async ({ page }) => {
    await expect(page.getByText("No AI plugged in")).toBeVisible();
    await expect(page.getByRole("button", plugIn)).toBeVisible();
  });
});

test("Plugging in with the lights off, in the smallest window", async ({ page, photo }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await setSize(page, 1100, 760);
  await page.getByRole("button", { name: "Claude" }).click();
  await expect(page.getByText("Nothing found yet")).toBeVisible();
  await photo("6-get-claude-code-lights-off");
  await expect(page).toHaveScreenshot("get-claude-code-lights-off.png");
});
