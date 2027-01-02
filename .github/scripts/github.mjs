import { readFileSync } from "node:fs";

const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
export const repo = process.env.GITHUB_REPOSITORY;
export const pull = event.pull_request ?? (await pullOfRun(event.workflow_run));

async function pullOfRun({ head_repository, head_branch, head_sha }) {
  const head = encodeURIComponent(`${head_repository.owner.login}:${head_branch}`);
  const pulls = await api("GET", `pulls?state=open&head=${head}`);
  return pulls.find((candidate) => candidate.head.sha === head_sha);
}

export async function api(method, path, body) {
  const response = await fetch(`https://api.github.com/repos/${repo}/${path}`, {
    method,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
  }
  return response.status === 204 ? null : response.json();
}

export async function listAll(path) {
  const items = [];
  for (let page = 1; ; page++) {
    const batch = await api("GET", `${path}?per_page=100&page=${page}`);
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}

export async function setComment(name, text) {
  const marker = `<!-- ${name} -->`;
  const comments = await listAll(`issues/${pull.number}/comments`);
  const old = comments.find(
    (comment) => comment.user.login === "github-actions[bot]" && comment.body.startsWith(marker),
  );
  const body = `${marker}\n${text}`;
  if (!text) return old && api("DELETE", `issues/comments/${old.id}`);
  if (old) return api("PATCH", `issues/comments/${old.id}`, { body });
  return api("POST", `issues/${pull.number}/comments`, { body });
}
