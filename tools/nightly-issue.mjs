// Keeps one open issue listing the scheduled workflows that fail now
// (.github/workflows/nightly-issue.yml). Each workflow has one line: the first
// failure since it last passed, the latest, and how many in a row.
import { pathToFileURL } from "node:url";

export const title = "Scheduled checks are failing";
const marker = "<!-- nightly-issue -->";
const intro = `${marker}
These scheduled workflows failed on their latest run. This list updates itself after every scheduled run, and the issue closes when all of them pass.
`;

/** The failing workflows an issue body lists. */
export function parseBody(body = "") {
  const failing = new Map();
  for (const m of (body ?? "").matchAll(/^- \*\*(.+?)\*\*: (\d+) in a row since (\S+), latest \[(\S+) on `(\w+)`\]\((\S+)\)$/gm))
    failing.set(m[1], { count: Number(m[2]), since: m[3], date: m[4], sha: m[5], url: m[6] });
  return failing;
}

export function formatBody(failing) {
  const lines = [...failing]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, f]) => `- **${name}**: ${f.count} in a row since ${f.since}, latest [${f.date} on \`${f.sha}\`](${f.url})`);
  return `${intro}\n${lines.join("\n")}\n`;
}

/** What to do with the open issue (or none) after one scheduled run. */
export function plan(issue, run) {
  const failing = parseBody(issue?.body);
  if (run.conclusion === "success") {
    if (!failing.delete(run.workflow)) return { action: "none" };
    if (!failing.size) return { action: "close", number: issue.number };
  } else {
    const before = failing.get(run.workflow);
    const date = run.date.slice(0, 10);
    failing.set(run.workflow, {
      count: (before?.count ?? 0) + 1,
      since: before?.since ?? date,
      date,
      sha: run.sha.slice(0, 7),
      url: run.url,
    });
  }
  const body = formatBody(failing);
  return issue ? { action: "update", number: issue.number, body } : { action: "open", body };
}

async function main() {
  const {
    GITHUB_REPOSITORY,
    GITHUB_API_URL = "https://api.github.com",
    GH_TOKEN,
    WORKFLOW,
    CONCLUSION,
    RUN_URL,
    RUN_DATE,
    RUN_SHA,
  } = process.env;
  const api = async (path, method = "GET", data) => {
    const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/${path}`, {
      method,
      headers: { authorization: `Bearer ${GH_TOKEN}`, accept: "application/vnd.github+json" },
      body: data && JSON.stringify(data),
    });
    if (!response.ok) throw Error(`GitHub ${method} ${path}: HTTP ${response.status}`);
    return response.json();
  };
  // Only an issue this workflow opened: anyone can write one with the same words.
  const open = await api("issues?state=open&sort=created&direction=desc&per_page=100");
  const issue = open.find(
    (i) => !i.pull_request && i.user?.login === "github-actions[bot]" && i.title === title && i.body?.startsWith(marker),
  );
  const todo = plan(issue, { workflow: WORKFLOW, conclusion: CONCLUSION, url: RUN_URL, date: RUN_DATE, sha: RUN_SHA });
  if (todo.action === "open") await api("issues", "POST", { title, body: todo.body });
  if (todo.action === "update") await api(`issues/${todo.number}`, "PATCH", { body: todo.body });
  if (todo.action === "close") await api(`issues/${todo.number}`, "PATCH", { state: "closed", state_reason: "completed" });
  console.log(`${WORKFLOW}: ${CONCLUSION}; ${todo.action}${todo.number ? ` #${todo.number}` : ""}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
