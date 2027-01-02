import { api, listAll, pull, setComment } from "./github.mjs";

if (!pull) process.exit();

const label = "changes checks";

const settings =
  /^(\.github\/|lint\/|eslint\.config\.|\.prettier|\.jscpd\.|knip\.|(playwright|vitest|electron\.vite)\.config\.)|(^|\/)tsconfig[^/]*\.json$/;
const tests = /^e2e\/|\.test\.tsx?$/;

async function checkCommands(ref) {
  try {
    const file = await api("GET", `contents/package.json?ref=${ref}`);
    const { scripts, knip } = JSON.parse(Buffer.from(file.content, "base64").toString());
    return JSON.stringify({ scripts, knip });
  } catch {
    return null;
  }
}

function reason(file) {
  const names = [file.filename, file.previous_filename ?? file.filename];
  if (names.some((name) => settings.test(name))) return "decides what gets checked";
  if (file.status === "added") return null;
  if (names.some((name) => name.startsWith("e2e/approved/"))) return "an approved picture";
  if (names.some((name) => tests.test(name))) return "an existing test";
  return null;
}

const files = await listAll(`pulls/${pull.number}/files`);
const flagged = files
  .map((file) => ({ name: file.filename, reason: reason(file) }))
  .filter((file) => file.reason);

if (files.some((file) => file.filename === "package.json")) {
  const [before, after] = await Promise.all([
    checkCommands(pull.base.sha),
    checkCommands(pull.head.sha),
  ]);
  if (before !== after) flagged.push({ name: "package.json", reason: "the check commands" });
}

const rows = flagged.map((file) => `- \`${file.name}\`: ${file.reason}`);

if (rows.length) {
  await api("POST", `issues/${pull.number}/labels`, { labels: [label] });
  await setComment(
    label,
    `**This pull request changes the checks themselves.** A pass means less until someone has looked at these:\n\n${rows.join("\n")}`,
  );
} else {
  await setComment(label, null);
  if (pull.labels.some(({ name }) => name === label)) {
    await api("DELETE", `issues/${pull.number}/labels/${encodeURIComponent(label)}`);
  }
}
