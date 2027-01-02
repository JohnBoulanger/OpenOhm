import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, setSize, test } from "./app";

test.use({ saved: "none", gadgets: ["shortcut-pad"] });

test.beforeEach(async ({ page }) => {
  await page.getByRole("button", { name: "Shortcut pad" }).click();
  await page.getByRole("button", { name: "Parts" }).click();
});

test("Parts in the drawer come off the total, and a part can be swapped", async ({
  page,
  computer,
  photo,
}) => {
  const basket = page.getByRole("complementary", { name: "What is left to buy" });
  const keys = page.getByRole("listitem").filter({ hasText: "NeoKey 1x4 QT" });
  const cable = page.getByRole("listitem").filter({ hasText: "STEMMA QT cable, 100 mm" });
  await expect(
    page.getByRole("heading", { name: "Ten parts, and you may have some" }),
  ).toBeVisible();
  await expect(basket).toContainText("10 parts to buy, about$52");
  await expect(cable.getByRole("button", { name: "Swap" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Swap" })).toHaveCount(1);
  await expect(
    page.getByRole("list", { name: "Parts" }).locator(".oo-picture img, .oo-picture svg"),
  ).toHaveCount(11);
  await photo("1-parts");

  await keys.getByRole("button", { name: "I have this" }).click();
  await expect(keys.getByRole("button", { name: "In my drawer" })).toBeVisible();
  await expect(basket).toContainText("9 parts to buy, about$42");
  await photo("2-one-in-the-drawer");

  await cable.getByRole("button", { name: "Swap" }).click();
  await photo("3-what-else-fits");
  await page.getByRole("button", { name: "JST SH cable, 10 cm" }).click();
  const swapped = page.getByRole("listitem").filter({ hasText: "JST SH cable, 10 cm" });
  await expect(swapped).toBeVisible({ timeout: 20_000 });
  await expect(cable).toHaveCount(0);
  await expect(basket).toContainText("9 parts to buy, about$45");
  const saved = readFileSync(
    join(computer.folder, "gadgets", "shortcut-pad", "gadget.json"),
    "utf8",
  );
  expect(saved).toContain("pololu-jst-sh-cable-10cm");
  expect(saved).not.toContain("adafruit-stemma-qt-cable");

  await page.reload();
  await page.getByRole("button", { name: "Shortcut pad" }).click();
  await page.getByRole("button", { name: "Parts" }).click();
  await expect(swapped).toBeVisible();
  await expect(keys.getByRole("button", { name: "In my drawer" })).toBeVisible();
});

test("Parts with the lights off, in the smallest window", async ({ page, photo }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.getByRole("button", { name: "Swap" })).toBeVisible({ timeout: 20_000 });
  await photo("4-parts-lights-off");
  await page.getByRole("button", { name: "Hide the sidebar" }).click();
  await setSize(page, 1100, 760);
  await photo("5-parts-smallest-window");
  await page.getByRole("heading", { name: "Printed case" }).scrollIntoViewIfNeeded();
  await photo("6-the-case");
});
