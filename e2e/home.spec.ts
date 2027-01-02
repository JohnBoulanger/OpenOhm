import { expect, test } from "./app";

test("Home opens, takes an idea and fills the window", async ({ page, photo }) => {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What should we build?");
  await photo("1-home");
  await expect(page).toHaveScreenshot("home.png");

  await page.getByRole("button", { name: "A plant pot that gets thirsty" }).click();
  const request = page.getByRole("textbox", { name: "Describe your gadget" });
  await expect(request).toHaveValue("A plant pot with a face that smiles until it needs water");
  await expect(request).toBeFocused();
  await expect(page.getByRole("button", { name: "Start" })).toBeDisabled();
  await photo("2-idea-picked");

  await page.getByRole("button", { name: "Hide the sidebar" }).click();
  await expect(page.getByRole("complementary")).toBeHidden();
  await expect(request).toHaveValue("A plant pot with a face that smiles until it needs water");
  await photo("3-sidebar-hidden");

  await page.getByRole("button", { name: "Show the sidebar" }).click();
  await expect(page.getByRole("complementary")).toBeVisible();
});

test("Home with the lights off", async ({ page, photo }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await photo("4-home-lights-off");
  await expect(page).toHaveScreenshot("home-lights-off.png");
});

test("Home in the smallest window", async ({ app, page, photo }) => {
  await app.evaluate(({ BrowserWindow }) => {
    const [window] = BrowserWindow.getAllWindows();
    window?.setContentSize(1, 1);
  });
  await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([1100, 760]);
  await page.reload();
  await expect(page.getByRole("button", { name: "Show the sidebar" })).toBeVisible();
  await photo("5-home-smallest-window");
  await expect(page).toHaveScreenshot("home-smallest-window.png");
});
