import type { Page } from "@playwright/test";
import { expect, setSize, test } from "./app";

test.use({ saved: "none", gadgets: ["focus-cube", "shortcut-pad", "thirsty-plant-pot"] });

async function open(page: Page, name: string) {
  await page.emulateMedia({ colorScheme: null });
  await page.getByRole("button", { name }).click();
  await page.getByRole("button", { name: "Hide the sidebar" }).click();
  const stage = page.getByRole("img", { name: `${name} in 3D` });
  await expect(stage).toHaveAttribute("aria-busy", "false", { timeout: 20_000 });
  return stage;
}

const press = (page: Page, name: string) => page.getByRole("button", { name }).click();

for (const [name, colour] of [
  ["Focus cube", [233, 233, 229]],
  ["Shortcut pad", [127, 169, 207]],
  ["Thirsty plant pot", [246, 239, 223]],
] as const)
  test(`${name} in 3D, taken apart and in the dark`, async ({ page, photo }) => {
    test.setTimeout(90_000);
    const stage = await open(page, name);
    const file = name.toLowerCase().replaceAll(" ", "-");

    async function share() {
      const bytes = [...(await stage.screenshot({ scale: "css" }))];
      return page.evaluate(
        async ([png, near]) => {
          const image = await createImageBitmap(new Blob([new Uint8Array(png)]));
          const pen = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
          pen.drawImage(image, 0, 0);
          const { data } = pen.getImageData(0, 0, image.width, image.height);
          let count = 0;
          for (let at = 0; at < data.length; at += 4)
            if (near.every((n, index) => Math.abs(n - data[at + index]!) < 40)) count++;
          return count / (data.length / 4);
        },
        [bytes, colour] as const,
      );
    }
    await expect.poll(share, { timeout: 15_000 }).toBeGreaterThan(0.08);
    const byDay = await share();
    await photo(`${file}-1`);

    await press(page, "Take apart");
    const labels = page.getByRole("list", { name: "Parts" });
    await expect(labels).toBeVisible({ timeout: 15_000 });
    await expect(labels).toContainText("The brain");
    await expect(page.getByText("Also needed:")).toContainText("Long screws");
    await photo(`${file}-2-apart`);

    await press(page, "Gadget");
    await expect(labels).toBeHidden();
    await press(page, "Lights off");
    await expect(page.getByRole("button", { name: "Lights on" })).toBeVisible();
    expect(await page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches)).toBe(
      true,
    );
    await expect.poll(share, { timeout: 15_000 }).toBeLessThan(byDay / 2);
    await photo(`${file}-3-lights-off`);
  });

test("Turn a gadget with the mouse or the keys", async ({ page }) => {
  test.setTimeout(60_000);
  const stage = await open(page, "Focus cube");
  const picture = () => stage.screenshot({ scale: "css" });
  const settled = async () => {
    let before = await picture();
    await expect
      .poll(
        async () => {
          const after = await picture();
          const same = after.equals(before);
          before = after;
          return same;
        },
        { timeout: 15_000 },
      )
      .toBe(true);
    return before;
  };
  const start = await settled();

  await stage.press("ArrowLeft");
  const turned = await settled();
  expect(turned.equals(start)).toBe(false);

  const { x, y, width, height } = (await stage.boundingBox())!;
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 + 150, y + height / 2, { steps: 3 });
  await page.mouse.up();
  expect((await settled()).equals(turned)).toBe(false);
});

test("The picture comes back after the graphics card restarts", async ({ page, photo }) => {
  test.setTimeout(60_000);
  const stage = await open(page, "Thirsty plant pot");
  await setSize(page, 1100, 760);
  const canvas = stage.locator("canvas");
  const first = await canvas.elementHandle();
  await canvas.evaluate((one: HTMLCanvasElement) => {
    const card = one.getContext("webgl2")!.getExtension("WEBGL_lose_context")!;
    card.loseContext();
    setTimeout(() => card.restoreContext(), 100);
  });
  await expect.poll(() => first.evaluate((one) => one.isConnected)).toBe(false);
  await expect(canvas).toHaveCount(1);
  await expect(stage).toHaveAttribute("aria-busy", "false", { timeout: 20_000 });
  await photo("smallest-window");
});
