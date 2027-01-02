import { answersFor } from "../src/main/design/testAnswers";
import { expect, setSize, test } from "./app";

test.use({ saved: "claude", claudeCode: "signed in" });

const request = "A little timer that helps me focus";
const [parts, placed] = answersFor("focus-cube");
const gives = (structured_output: unknown) => ({ is_error: false, structured_output });

test("A sentence becomes a gadget, one stage at a time", async ({ page, claude, photo }) => {
  const box = page.getByRole("textbox", { name: "Describe your gadget" });
  await expect(page.getByRole("button", { name: "Start" })).toBeDisabled();
  await box.fill(request);
  await expect(page.getByRole("button", { name: "Start" })).toBeEnabled();
  await box.press("Enter");

  const now = page.getByRole("list", { name: "Progress" }).locator("[aria-current]");
  await expect(now).toHaveText("Picking the parts");
  await expect(page.getByText(request)).toBeVisible();
  await photo("1-picking-the-parts");
  await expect(page).toHaveScreenshot("picking-the-parts.png");

  await claude.answers(gives(parts));
  await expect(now).toHaveText("Drawing the case");
  await expect(page.getByText("Good one. I’m drawing it now.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Focus cube" })).toBeVisible();
  await photo("2-drawing-the-case");

  const narrow = {
    ...placed,
    case: { ...placed.case, millimetres: { width: 40, depth: 60, height: 72 } },
  };
  await claude.answers(gives(narrow));
  await expect(page.getByText("This is try 2.")).toBeVisible();
  await photo("3-trying-again");

  await page.getByRole("button", { name: "Show the sidebar" }).click();
  await page.getByRole("button", { name: "New gadget", exact: true }).click();
  await box.fill("A second idea");
  await expect(page.getByRole("button", { name: "Start" })).toBeDisabled();
  await page.getByRole("button", { name: "Your new gadget" }).click();

  await claude.answers(gives(placed));
  await expect(page.getByText(placed.says)).toBeVisible();
  await expect(page.getByText(parts.says)).toBeVisible();
  await expect(page.getByRole("list", { name: "Progress" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Focus cube" })).toBeVisible();
  await photo("4-made");

  await page.reload();
  await page.getByRole("button", { name: "Focus cube" }).click();
  const stage = page.getByRole("img", { name: "Focus cube in 3D" });
  await expect(stage).toHaveAttribute("aria-busy", "false", { timeout: 20_000 });
  await page.getByRole("button", { name: "Take apart" }).click();
  await expect(page.getByText("Also needed:")).toContainText("M2.5 screw, 8 mm");
});

test("Stop ends it straight away and keeps the sentence", async ({ page, claude }) => {
  const box = page.getByRole("textbox", { name: "Describe your gadget" });
  await box.fill(request);
  await page.getByRole("button", { name: "Start" }).click();
  await expect.poll(claude.isAsked).toBe(true);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(box).toHaveValue(request);
  await expect.poll(claude.isAsked).toBe(false);
});

test("Something the library can't make gets a reason and other ideas", async ({
  page,
  claude,
  photo,
}) => {
  const box = page.getByRole("textbox", { name: "Describe your gadget" });
  await box.fill("A robot that waters my plants");
  await box.press("Enter");
  const because = "I don’t have a pump or a motor yet, so I can’t move water.";
  const instead = ["A plant pot with a face that smiles until it needs water"];
  await claude.answers(gives({ says: "Sorry.", cannot: { because, instead } }));
  await expect(page.getByText(because)).toBeVisible();
  await photo("5-not-in-the-library");

  await page.getByRole("button", { name: instead[0] }).click();
  await claude.answers({ is_error: true, result: "You’ve hit your session limit · resets 3pm" });
  await expect(page.getByRole("alert")).toContainText("Claude stopped answering");
  await expect(page.getByRole("alert")).toContainText("resets 3pm");
  await photo("6-claude-stopped");

  await page.getByRole("button", { name: "Try again" }).click();
  await expect.poll(claude.isAsked).toBe(true);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(box).toHaveValue(instead[0]!);
});

test("A gadget that never passes says so, in the smallest window with the lights off", async ({
  page,
  claude,
  photo,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await setSize(page, 1100, 760);
  const box = page.getByRole("textbox", { name: "Describe your gadget" });
  await box.fill(request);
  await box.press("Enter");
  await claude.answers(gives(parts));
  await photo("7-drawing-lights-off");
  for (let tries = 0; tries < 6; tries++) await claude.answers(gives({ ...placed, places: {} }));
  await expect(page.getByRole("alert")).toContainText("I couldn’t get this one to work");
  await photo("8-never-passed");
  await page.getByRole("button", { name: "Try another idea" }).click();
  await expect(box).toHaveValue(request);
  await expect(page.getByText("Your new gadget")).toBeHidden();
});
