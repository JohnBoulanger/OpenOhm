import { spawn } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Gadget } from "../../gadget/gadget";
import { readFiles, type Files } from "./files";
import {
  bringBack,
  clearOld,
  createGadget,
  deletedGadgets,
  deleteGadget,
  savedGadgets,
} from "./library";
import { goToVersion, openSaved, redo, save, undo } from "./versions";

const power = vi.hoisted(() => ({ stepsLeft: Infinity, busyFor: 0 }));

vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  const untilStopped =
    <Input extends unknown[], Output>(
      step: (...input: Input) => Output,
      halfway?: (...input: Input) => void,
    ) =>
    (...input: Input) => {
      if (power.stepsLeft-- > 0) return step(...input);
      if (power.stepsLeft === -1) halfway?.(...input);
      throw new Error("The app stopped.");
    };
  return {
    ...fs,
    mkdirSync: untilStopped(fs.mkdirSync),
    mkdtempSync: untilStopped(fs.mkdtempSync),
    renameSync: untilStopped<[string, string], void>((from, to) => {
      if (power.busyFor-- > 0) throw Object.assign(new Error("In use"), { code: "EPERM" });
      fs.renameSync(from, to);
    }),
    rmSync: untilStopped(fs.rmSync),
    writeFileSync: untilStopped(fs.writeFileSync, (path, bytes) =>
      fs.writeFileSync(path, Buffer.from(bytes as Uint8Array).subarray(0, 5)),
    ),
  };
});

const example = readFiles("src/gadget/examples/thirsty-plant-pot");

function changed(change: (gadget: Gadget) => void, files: Files = example): Files {
  const gadget = JSON.parse(Buffer.from(files["gadget.json"]!).toString()) as Gadget;
  change(gadget);
  return { ...files, "gadget.json": Buffer.from(JSON.stringify(gadget)) };
}

const pink = changed((gadget) => (gadget.case.colour = "pink"));
const sky = changed((gadget) => {
  gadget.case.colour = "sky";
  gadget.parts["face"]!.shows = "pictures/wink.png";
});
sky["pictures/wink.png"] = example["pictures/smile.png"]!;
delete sky["pictures/smile.png"];

let library: string;
let folder: string;

beforeEach(() => {
  library = mkdtempSync(join(tmpdir(), "openohm-"));
  folder = createGadget(library, example);
});

afterEach(() => {
  power.stepsLeft = Infinity;
  power.busyFor = 0;
  vi.useRealTimers();
  rmSync(library, { recursive: true });
});

test("a gadget is a normal folder with its name", () => {
  expect(folder).toBe(join(library, "Thirsty plant pot"));
  expect(readFiles(folder)).toEqual(example);
  expect(openSaved(folder)).toMatchObject({
    gadget: { name: "Thirsty plant pot" },
    version: 1,
    canUndo: false,
    canRedo: false,
  });
});

test.each([
  ["Thirsty plant pot", "Thirsty plant pot 2"],
  ["Sign: on/off?", "Sign on off"],
  ["../../escape", "escape"],
  ["CON", "Gadget CON"],
  ["???", "Gadget"],
  ["Deleted gadgets", "Deleted gadgets 2"],
])("a gadget called %s goes in the folder %s", (name, expected) => {
  const files = changed((gadget) => (gadget.name = name));
  expect(createGadget(library, files)).toBe(join(library, expected));
});

test("saved gadgets are listed, newest first, without the deleted ones or other folders", () => {
  const lamp = createGadget(
    library,
    changed((gadget) => (gadget.name = "Lamp: big")),
  );
  deleteGadget(library, createGadget(library, example));
  mkdirSync(join(library, "Holiday photos"));
  utimesSync(join(folder, "gadget.json"), 1, 1);
  expect(savedGadgets(library)).toEqual([
    { id: "Lamp big", name: "Lamp: big" },
    { id: "Thirsty plant pot", name: "Thirsty plant pot" },
  ]);

  writeFileSync(join(lamp, "gadget.json"), "{");
  expect(savedGadgets(library)[0]).toEqual({ id: "Lamp big", name: "Lamp big" });
  expect(savedGadgets(join(library, "missing"))).toEqual([]);
});

test("undo and redo go through every change", () => {
  save(folder, pink, "Pink case");
  save(folder, sky, "Blue case and a wink");

  expect(undo(folder)).toMatchObject({ files: pink, version: 2, canUndo: true, canRedo: true });
  expect(undo(folder)).toMatchObject({ files: example, version: 1, canUndo: false });
  expect(undo(folder)).toMatchObject({ files: example, version: 1 });
  expect(redo(folder)).toMatchObject({ files: pink, version: 2 });
  expect(redo(folder)).toMatchObject({ files: sky, version: 3, canRedo: false });
  expect(redo(folder)).toMatchObject({ files: sky, version: 3 });
  expect(Object.keys(readFiles(folder))).not.toContain("pictures/smile.png");
});

test("an earlier version can be chosen, and choosing it can be undone", () => {
  save(folder, pink, "Pink case");
  save(folder, sky, "Blue case and a wink");

  expect(goToVersion(folder, 1)).toMatchObject({ files: example, version: 1 });
  expect(undo(folder)).toMatchObject({ files: sky, version: 3 });
});

test("a change after undo keeps the version that was undone", () => {
  save(folder, pink, "Pink case");
  undo(folder);

  const saved = save(folder, sky, "Blue case and a wink");
  expect(saved).toMatchObject({ version: 3, canRedo: false });
  expect(saved.versions.map(({ says }) => says)).toEqual([
    "First version",
    "Pink case",
    "Blue case and a wink",
  ]);
  expect(undo(folder).files).toEqual(example);
  expect(goToVersion(folder, 2).files).toEqual(pink);
});

test("saving without a change adds no version", () => {
  expect(save(folder, example, "Nothing").versions).toHaveLength(1);
});

test("a gadget that doesn't work is refused and nothing changes", () => {
  const broken = changed((gadget) => (gadget.parts["face"]!.shows = "pictures/gone.png"));
  expect(() => save(folder, broken, "Broken")).toThrow('"pictures/gone.png" isn\'t in this gadget');
  expect(() => save(folder, { ...example, "../escape.txt": Buffer.from("") }, "Out")).toThrow(
    "These don't belong in a gadget: ../escape.txt",
  );
  expect(openSaved(folder)).toMatchObject({ files: example, version: 1 });
});

test("a file changed in another program becomes a version, even when it breaks the gadget", () => {
  const python = Buffer.concat([example["code/code.py"]!, Buffer.from("print('hello')\n")]);
  writeFileSync(join(folder, "code/code.py"), python);
  const saved = save(folder, pink, "Pink case");
  expect(saved).toMatchObject({ files: pink, version: 3 });
  expect(undo(folder).files["code/code.py"]).toEqual(python);

  writeFileSync(join(folder, "gadget.json"), "{");
  expect(openSaved(folder)).toMatchObject({
    version: 4,
    problems: [expect.stringContaining("gadget.json isn't finished")],
  });
  expect(undo(folder)).toMatchObject({ version: 2, gadget: { name: "Thirsty plant pot" } });
});

test("a save waits for a file that another program is using, and says so if it stays busy", () => {
  power.busyFor = 3;
  expect(save(folder, pink, "Pink case")).toMatchObject({ files: pink, version: 2 });

  power.busyFor = Infinity;
  expect(() => save(folder, sky, "Blue case and a wink")).toThrow("In use");
  power.busyFor = 0;
  expect(openSaved(folder)).toMatchObject({ files: pink, version: 2 });
});

test("other files in the folder are left alone", () => {
  writeFileSync(join(folder, "my notes.txt"), "Ask Sam about the soil");
  expect(save(folder, pink, "Pink case").version).toBe(2);
  expect(existsSync(join(folder, "my notes.txt"))).toBe(true);
});

test("a gadget folder copied in from elsewhere opens", () => {
  const copied = join(library, "From a friend");
  cpSync("src/gadget/examples/weather-lamp", copied, { recursive: true });
  expect(openSaved(copied)).toMatchObject({ version: 1, versions: [{ says: "First version" }] });
  expect(() => openSaved(join(library, "Nothing here"))).toThrow("There is no gadget in");
});

test("a deleted gadget can be brought back for 30 days, with its versions", () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-02T12:00:00Z") });
  save(folder, pink, "Pink case");
  deleteGadget(library, folder);
  expect(existsSync(folder)).toBe(false);

  vi.setSystemTime(new Date("2027-02-01T11:59:59Z"));
  clearOld(library);
  const [deleted] = deletedGadgets(library);
  expect(deleted).toMatchObject({
    name: "Thirsty plant pot",
    keptUntil: new Date("2027-02-01T12:00:00Z"),
  });

  expect(bringBack(library, deleted!.folder)).toBe(folder);
  expect(deletedGadgets(library)).toEqual([]);
  expect(undo(folder)).toMatchObject({ files: example, canRedo: true });
});

test("a deleted gadget is gone after 30 days", () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-02T12:00:00Z") });
  deleteGadget(library, folder);
  const kept = createGadget(library, example);

  vi.setSystemTime(new Date("2027-02-01T12:00:01Z"));
  clearOld(library);
  expect(deletedGadgets(library)).toEqual([]);
  expect(openSaved(kept).files).toEqual(example);
});

test("a gadget brought back never replaces a newer one with the same name", () => {
  const deleted = deleteGadget(library, folder);
  createGadget(library, pink);
  expect(bringBack(library, deleted)).toBe(join(library, "Thirsty plant pot 2"));
  expect(readFiles(folder)).toEqual(pink);
});

function stopAtEveryStep(act: () => unknown, look: () => void) {
  const start = `${library}-start`;
  cpSync(library, start, { recursive: true });
  try {
    for (let steps = 0; ; steps++) {
      power.stepsLeft = steps;
      let isFinished = true;
      try {
        act();
      } catch (error) {
        if ((error as Error).message !== "The app stopped.") throw error;
        isFinished = false;
      }
      power.stepsLeft = Infinity;
      look();
      if (isFinished) return steps;
      rmSync(library, { recursive: true });
      cpSync(start, library, { recursive: true });
    }
  } finally {
    power.stepsLeft = Infinity;
    rmSync(start, { recursive: true });
  }
}

test.each<[string, () => unknown, Files]>([
  ["a save", () => save(folder, sky, "Blue case and a wink"), sky],
  ["an undo", () => undo(folder), example],
  ["a redo", () => redo(folder), sky],
  ["going to a version", () => goToVersion(folder, 3), sky],
])("stopping the app at any step of %s loses nothing", (name, act, after) => {
  save(folder, pink, "Pink case");
  if (name !== "a save") {
    save(folder, sky, "Blue case and a wink");
    undo(folder);
  }

  const steps = stopAtEveryStep(act, () => {
    const opened = openSaved(folder);
    expect(opened).toHaveProperty("gadget");
    expect([pink, after]).toContainEqual(opened.files);
    expect(readFiles(folder)).toEqual(opened.files);
    expect(opened.versions.map(({ says }) => says)).not.toContain("Changed outside OpenOhm");
    expect(goToVersion(folder, 1).files).toEqual(example);
    expect(goToVersion(folder, 2).files).toEqual(pink);
    if (name !== "a save") expect(goToVersion(folder, 3).files).toEqual(sky);
    expect(
      save(
        folder,
        changed((gadget) => (gadget.name = "Next")),
        "Next",
      ),
    ).toHaveProperty("gadget.name", "Next");
  });
  expect(steps).toBeGreaterThan(5);
});

test("stopping the app partway through a save keeps a file changed in another program", () => {
  const notes = Buffer.concat([example["code/code.py"]!, Buffer.from("# mine\n")]);
  stopAtEveryStep(
    () => save(folder, sky, "Blue case and a wink"),
    () => {
      writeFileSync(join(folder, "code/code.py"), notes);
      const { files, versions } = openSaved(folder);
      expect(files["code/code.py"]).toEqual(notes);
      expect(versions.at(-1)).toMatchObject({ says: "Changed outside OpenOhm" });
    },
  );
});

test("stopping the app while it deletes or brings back a gadget keeps the gadget", () => {
  stopAtEveryStep(
    () => bringBack(library, deleteGadget(library, folder)),
    () => {
      const places = [folder, ...deletedGadgets(library).map((deleted) => deleted.folder)];
      const found = places.filter((place) => existsSync(place));
      expect(found.map((place) => openSaved(place).files)).toEqual([example]);
    },
  );
});

test("stopping the app while it makes a gadget leaves no half-made gadget", () => {
  stopAtEveryStep(
    () => createGadget(library, pink),
    () => {
      clearOld(library);
      const names = readdirSync(library);
      expect([["Thirsty plant pot"], ["Thirsty plant pot", "Thirsty plant pot 2"]]).toContainEqual(
        names,
      );
      for (const name of names) expect(openSaved(join(library, name))).toHaveProperty("gadget");
    },
  );
});

test("killing the running program loses no save that finished", async () => {
  const program = join(library, "program");
  await build({
    configFile: false,
    logLevel: "silent",
    build: {
      ssr: "src/main/gadgets/versions.ts",
      outDir: program,
      rollupOptions: { output: { entryFileNames: "versions.mjs" } },
    },
    ssr: { noExternal: true },
  });
  const saveForever = `
    import { openSaved, save } from "./versions.mjs";
    import { writeSync } from "node:fs";
    const folder = process.argv[1];
    const { files } = openSaved(folder);
    for (let count = openSaved(folder).versions.length + 1; ; count++) {
      const gadget = JSON.parse(Buffer.from(files["gadget.json"]).toString());
      gadget.name = "Save " + count;
      save(folder, { ...files, "gadget.json": Buffer.from(JSON.stringify(gadget)) }, gadget.name);
      writeSync(1, gadget.name + "\\n");
    }
  `;

  for (const saves of [1, 4, 7]) {
    const running = spawn(
      process.execPath,
      ["--input-type=module", "--eval", saveForever, folder],
      { cwd: program, stdio: ["ignore", "pipe", "inherit"] },
    );
    let printed = "";
    running.stdout.on("data", (text: Buffer) => {
      printed += text.toString();
      if (printed.split("\n").length > saves) running.kill("SIGKILL");
    });
    await new Promise((stopped) => running.on("close", stopped));

    const finished = printed.trimEnd().split("\n").at(-1)!;
    const { versions, ...opened } = openSaved(folder);
    expect(opened).toHaveProperty("gadget");
    expect(versions.map(({ says }) => says)).toContain(finished);
    expect(versions.map(({ says }) => says)).not.toContain("Changed outside OpenOhm");
  }
});
