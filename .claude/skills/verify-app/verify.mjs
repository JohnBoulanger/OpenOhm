import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const repo = "repos/JohnBoulanger/OpenOhm";
const port = process.env.VERIFY_PORT ?? 4747;
const labels = { pass: "verified", fail: "sent back" };
const [command, ...rest] = process.argv.slice(2);

const run = (program, args, cwd) =>
  execFileSync(program, args, { cwd, encoding: "utf8", maxBuffer: 1e9 });
const github = (...args) => JSON.parse(run("gh", ["api", ...args]));
const later = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

function get(number) {
  const pull = github(`${repo}/pulls/${number}`);
  const folder = `/tmp/verify/${number}`;
  const app = join(folder, "app");
  for (const { name } of pull.labels.filter(({ name }) => Object.values(labels).includes(name)))
    github("-X", "DELETE", `${repo}/issues/${number}/labels/${encodeURIComponent(name)}`);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  run("git", ["worktree", "prune"]);
  run("git", ["fetch", "-q", "origin", "main", `pull/${number}/head`]);
  run("git", ["worktree", "add", "-q", "--detach", app, pull.head.sha]);
  writeFileSync(
    join(folder, "change.diff"),
    run("git", ["diff", "origin/main...HEAD", "--", ".", ":!package-lock.json"], app),
  );

  const tasks = [...pull.body.matchAll(/(?:Closes|Part of) #(\d+)/gi)].map(([, task]) =>
    github(`${repo}/issues/${task}`),
  );
  const about = [pull, ...tasks].map(({ title, body }) => `# ${title}\n\n${body}`);
  writeFileSync(join(folder, "about.md"), about.join("\n\n"));

  const comments = github(`${repo}/issues/${number}/comments?per_page=100`);
  const photos = comments.find(({ body }) => body.startsWith("<!-- app photos -->"))?.body;
  const taken = photos?.match(/OpenOhm\/(\w{40})\/video\.gif/)?.[1];
  if (taken && photos.includes(`The app at ${pull.head.sha.slice(0, 7)}`)) {
    run("git", ["fetch", "-q", "origin", `refs/app-photos/${taken}`]);
    mkdirSync(join(folder, "photos"));
    run("git", [`--work-tree=${join(folder, "photos")}`, "restore", `--source=${taken}`, "."]);
    run("ffmpeg", [
      ...["-loglevel", "error", "-i", join(folder, "photos", "video.gif")],
      ...["-vf", "fps=1,scale=640:-1,tile=3x4", join(folder, "photos", "video-%02d.png")],
    ]);
  } else {
    console.log("GitHub has no photos of this commit yet. Wait for its checks, then start again.");
    process.exitCode = 1;
    return;
  }

  run("npm", ["ci"], app);
  run("npm", ["run", "build"], app);
  console.log(`${folder} is ready, at ${pull.head.sha}`);
}

async function open(folder, state = "{}", fixtures = "") {
  const names = ["page", "app", "computer", ...fixtures.split(",").filter(Boolean)].join(", ");
  const photo = join(folder, "now.png");
  writeFileSync(
    join(folder, "app", "e2e", "verify.spec.ts"),
    `import { createServer } from "node:http";
import { text } from "node:stream/consumers";
import { expect, setSize, test } from "./app";
test.use(${state});
test("verify", async ({ ${names} }) => {
  test.setTimeout(0);
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  await new Promise((close) => {
    createServer(async (request, response) => {
      const code = await text(request);
      if (code === "close") return response.end("Closed", close);
      let said;
      try {
        said = await eval("(async () => {" + code + "})()");
      } catch (error) {
        said = String(error);
      }
      await page.waitForTimeout(400);
      await page.screenshot({ path: ${JSON.stringify(photo)} });
      const screen = await page.locator("body").ariaSnapshot();
      response.end(JSON.stringify({ said, errors: errors.splice(0), screen }));
    }).listen(${port}, "127.0.0.1");
  });
});
`,
  );
  const log = join(folder, "app.log");
  spawn("npx", ["playwright", "test", "e2e/verify.spec.ts"], {
    cwd: join(folder, "app"),
    detached: true,
    stdio: ["ignore", openSync(log, "w"), openSync(log, "a")],
  }).unref();
  for (let tries = 0; tries < 30; tries++) {
    await later(1);
    try {
      return await act("");
    } catch {
      continue;
    }
  }
  console.log(`The app didn't open:\n${readFileSync(log, "utf8")}`);
  process.exitCode = 1;
}

async function act(code) {
  const response = await fetch(`http://127.0.0.1:${port}`, { method: "POST", body: code });
  const { said, errors, screen } = await response.json();
  if (said !== undefined) console.log("Result:", said);
  if (errors.length) console.log("Errors in the app:", errors);
  console.log(screen);
}

function say(number, sha, verdict) {
  const head = github(`${repo}/pulls/${number}`).head.sha;
  if (head !== sha) throw new Error(`The pull request has moved on to ${head}. Check that one.`);
  github("-X", "POST", `${repo}/issues/${number}/labels`, "-f", `labels[]=${labels[verdict]}`);
  console.log(`Recorded ${verdict} on pull request ${number}`);
}

const commands = {
  get: () => get(...rest),
  open: () => open(...rest),
  do: () => act(...rest),
  close: () => fetch(`http://127.0.0.1:${port}`, { method: "POST", body: "close" }),
  say: () => say(...rest),
};
await commands[command]();
