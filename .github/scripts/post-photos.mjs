import { execFileSync } from "node:child_process";
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { api, listAll, pull, repo, setComment } from "./github.mjs";

const files = await listAll(`pulls/${pull.number}/files`);
if (!files.some((file) => /^(src|e2e)\/|^package(-lock)?\.json$/.test(file.filename))) {
  console.log("Nothing in this pull request changes the app.");
  process.exit();
}

const photos = globSync("evidence/*.png").sort();
const videos = globSync("evidence/video/**/*.webm").sort();

writeFileSync("videos.txt", videos.map((video) => `file '${video}'`).join("\n"));
execFileSync("ffmpeg", [
  ...["-loglevel", "error", "-f", "concat", "-safe", "0", "-i", "videos.txt"],
  ...["-vf", "setpts=2*PTS,fps=8,scale=960:-1,split[a][b];[a]palettegen[p];[b][p]paletteuse"],
  "video.gif",
]);

async function upload(path) {
  const content = readFileSync(path).toString("base64");
  const { sha } = await api("POST", "git/blobs", { content, encoding: "base64" });
  return { path: basename(path), mode: "100644", type: "blob", sha };
}

const tree = await api("POST", "git/trees", {
  tree: await Promise.all([...photos, "video.gif"].map(upload)),
});
const commit = await api("POST", "git/commits", {
  message: `App photos for pull request ${pull.number}`,
  tree: tree.sha,
  parents: [],
});
await api("POST", "git/refs", { ref: `refs/app-photos/${commit.sha}`, sha: commit.sha });

const raw = `https://raw.githubusercontent.com/${repo}`;
const picture = (url, alt) => `<img src="${url}" alt="${alt}" width="420">`;

const changed = files
  .filter((file) => file.filename.startsWith("e2e/approved/") && file.status === "modified")
  .map(
    ({ filename }) =>
      `| ${picture(`${raw}/${pull.base.sha}/${filename}`, "Before")} | ${picture(`${raw}/${pull.head.sha}/${filename}`, "After")} |`,
  );

const shots = photos.map((photo) => {
  const name = basename(photo, ".png").replace(/^\d+-/, "").replaceAll("-", " ");
  return `<td>${name[0].toUpperCase()}${name.slice(1)}<br>${picture(`${raw}/${commit.sha}/${basename(photo)}`, name)}</td>`;
});
const rows = [];
while (shots.length) rows.push(`<tr>${shots.splice(0, 2).join("")}</tr>`);

const run = `https://github.com/${repo}/actions/runs/${process.env.GITHUB_RUN_ID}`;

await setComment(
  "app photos",
  [
    `### The app at ${pull.head.sha.slice(0, 7)}`,
    `<img src="${raw}/${commit.sha}/video.gif" alt="The tests using the app, at half speed" width="840">`,
    `<table>${rows.join("")}</table>`,
    changed.length &&
      `### Changed pictures\n\n| Before | After |\n| --- | --- |\n${changed.join("\n")}`,
    `Recorded by GitHub while it tested the real app. [Full videos and photos](${run}#artifacts)`,
  ]
    .filter(Boolean)
    .join("\n\n"),
);
