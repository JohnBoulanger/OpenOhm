import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "./app";

test.use({ saved: "none", gadgets: ["focus-cube", "shortcut-pad"] });

test("Saved gadgets wait on the bench, and open", async ({ page, computer, photo }) => {
  const bench = page.getByRole("region", { name: "On the bench" });
  await expect(bench.getByRole("button")).toHaveCount(2);
  await bench.getByRole("button", { name: "Focus cube" }).click();
  await expect(page.getByRole("heading", { name: "Focus cube" })).toBeVisible();
  await expect(page.getByText("Press the knob, get 25 minutes")).toBeVisible();
  await expect(page.getByRole("list", { name: "Parts" })).toContainText("The beeper");
  await photo("1-a-saved-gadget");

  writeFileSync(
    join(computer.folder, "gadgets", "shortcut-pad", "gadget.json"),
    '{ "name": "Shortcut pad", "format": 1 }',
  );
  await bench.getByRole("button", { name: "Shortcut pad" }).click();
  await expect(page.getByRole("alert")).toContainText("OpenOhm can’t open this gadget");

  await page.getByRole("button", { name: "New gadget" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What should we build?");
});
