#!/usr/bin/env node
// Opens a GitHub issue when players or the server meet an error not seen
// before, or one far more often than usual (.github/workflows/error-alerts.yml).
// GitHub then emails the owner, whom the issue is assigned to.
//
//   CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... node tools/error-alerts.mjs [--dry-run]
//
// One issue is open at a time. New trouble is a comment on it, and it closes
// when nothing it lists has happened for three days. What was already told is
// kept in the issue's body, so no error is told twice.
//
// The repository is public and anyone can send the server a made-up report, so
// report text only appears as code, short, without addresses.
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { rows } from "./analytics-engine.mjs";

export const title = "Players are hitting errors";
const marker = "<!-- error-alerts -->";
const day = 24 * 3600e3;
export const rules = {
  /** Reports in a day before a pattern counts as new. Crashed pages and cut-off rooms can be a power cut or Cloudflare moving a room: one alone says little. */
  newError: 1,
  newCrash: 3,
  /** A known error is told again from this many a day, at this many times its usual. */
  jumpFrom: 5,
  jumpTimes: 3,
  /** The issue closes after this long without any of its errors. */
  quietMs: 3 * day,
  historyDays: 30,
  /** Lines in one comment, and errors remembered. */
  shown: 10,
  remembered: 150,
};

/** The same error in every build: no numbers, build hashes or shortened names. */
export function pattern(kind, message, location) {
  const plain = String(message ?? "")
    .replace(/^\[frame\] /, "")
    .replace(/(?<![\w$.])[\w$]{1,3}(?=[.[(])/g, "_")
    .replace(/\d+/g, "#");
  const file = String(location ?? "")
    .replace(/^.*@/, "")
    .replace(/:\d+(:\d+)?$/, "")
    .replace(/-[\w-]{8}(?=\.\w+$)/, "");
  return createHash("sha256").update(`${kind}|${plain}|${file}`).digest("hex").slice(0, 12);
}

const count = (row) => Math.max(1, Number(row.weight) || 1);
// Cloudflare writes "2026-12-28 19:29:29", in UTC.
const time = (stamp) => Date.parse(`${String(stamp).slice(0, 19).replace(" ", "T")}Z`) || 0;

/** The last day's reports, one entry a pattern, most reported first. */
export function group(recent) {
  const found = new Map();
  for (const row of recent) {
    const id = pattern(row.kind, row.message, row.location);
    const g = found.get(id) ?? {
      ...{ id, kind: row.kind, message: row.message, location: row.location, stack: row.stack, reports: 0, last: 0 },
      ...{ builds: new Set(), browsers: new Set(), maps: new Set() },
    };
    g.reports += count(row);
    g.last = Math.max(g.last, time(row.timestamp));
    if (row.build) g.builds.add(row.build);
    if (row.browser) g.browsers.add(`${row.browser} on ${row.os}`);
    if (row.map) g.maps.add(row.map);
    found.set(id, g);
  }
  return [...found.values()].sort((a, b) => b.reports - a.reports);
}

/** Usual reports a day of each pattern, from the days before the last one. */
export function usual(history) {
  const a = new Map();
  for (const row of history) {
    const id = pattern(row.kind, row.message, row.location);
    a.set(id, (a.get(id) ?? 0) + count(row) / (rules.historyDays - 1));
  }
  return a;
}

const uncertain = (g) => g.kind === "lost" || /stopped in the middle of a battle/.test(g.message);

/** Which patterns to tell of, and why. `told` holds the most reports a day each was told at. */
export function alerts(groups, before, told) {
  return groups.flatMap((g) => {
    const known = told[g.id],
      daily = before.get(g.id);
    if (known === undefined && daily === undefined)
      return g.reports >= (uncertain(g) ? rules.newCrash : rules.newError) ? [{ ...g, why: "new" }] : [];
    const bar = Math.max(rules.jumpFrom, rules.jumpTimes * Math.max(daily ?? 0, known?.reports ?? 0));
    return g.reports >= bar ? [{ ...g, why: "jump" }] : [];
  });
}

/** Report text as code: nothing in it can be a link, a mention or markup. */
export function code(text, max = 160) {
  const plain = String(text ?? "")
    .replace(/\b[a-z][\w+.-]*:\/\/\S*/gi, "(address)")
    .replace(/\S+@\S+\.[a-z]{2,}\b(?!:\d)/gi, "(address)")
    .replace(/[`|<>\r\n\p{Cc}]+/gu, " ")
    .trim()
    .slice(0, max);
  return `\`${plain || "(none)"}\``;
}

const words = { error: "In players' browsers", lost: "Crashed pages", server: "On the server" };
const some = (set) =>
  [...set]
    .slice(0, 4)
    .map((s) => code(s, 40))
    .join(", ") || "unknown";

export function formatAlerts(list) {
  const lines = list.slice(0, rules.shown).flatMap((g) => {
    const stack = String(g.stack ?? "")
      .split("\n")
      .slice(0, 6)
      .filter(Boolean);
    return [
      `### ${g.why === "new" ? "New" : "Much more often than usual"}: ${code(g.message, 120)}`,
      "",
      `${words[g.kind] ?? "Elsewhere"}, ${g.reports} report${g.reports === 1 ? "" : "s"} in the last day. Battlefields: ${some(g.maps)}. Browsers: ${some(g.browsers)}. Builds: ${some(g.builds)}.`,
      "",
      ...(stack.length ? [...stack.map((line) => `- ${code(line)}`), ""] : []),
    ];
  });
  if (list.length > rules.shown) lines.push(`And ${list.length - rules.shown} more, in the Field reports workflow.`, "");
  return lines.join("\n");
}

/** What the last issue had told: pattern → { reports, last, open }. */
export function parseTold(body = "") {
  try {
    const told = JSON.parse((body ?? "").match(/<!-- told (\{.*\}) -->/)?.[1] ?? "{}");
    return Object.fromEntries(
      Object.entries(told).filter(([id, t]) => /^[0-9a-f]{12}$/.test(id) && Number.isFinite(t?.reports) && Number.isFinite(t?.last)),
    );
  } catch {
    return {};
  }
}

const formatBody = (first, told) => `${marker}
Errors that players or the server met for the first time, or far more often than usual. New ones are added as comments. The issue closes by itself when none of them has happened for three days. For everything that was reported, run [Field reports](../actions/workflows/field-reports.yml).

${first}
<!-- told ${JSON.stringify(told)} -->
`;

/** What to do with the newest issue of ours (open, closed or none). */
export function plan(issue, recent, history, now) {
  const open = issue?.state === "open",
    told = parseTold(issue?.body);
  // A new issue remembers what the last one told, but answers only for its own.
  if (!open) for (const t of Object.values(told)) delete t.open;
  const groups = group(recent);
  const list = alerts(groups, usual(history), told);
  let changed = false;
  for (const g of groups)
    if (told[g.id] && g.last > told[g.id].last) {
      told[g.id].last = g.last;
      changed = true;
    }
  for (const g of list) told[g.id] = { reports: g.reports, last: g.last, open: true };
  const kept = Object.fromEntries(
    Object.entries(told)
      .sort((a, b) => b[1].last - a[1].last)
      .slice(0, rules.remembered),
  );
  const text = formatAlerts(list);
  if (!open) return list.length ? { action: "open", body: formatBody(text, kept) } : { action: "none" };
  const first = issue.body.replace(/^[\s\S]*?field-reports\.yml\)\.\n\n/, "").replace(/\n<!-- told [\s\S]*$/, "");
  const body = formatBody(first, kept);
  if (list.length) return { action: "comment", number: issue.number, body, comment: text };
  const mine = Object.values(kept).filter((t) => t.open);
  if (mine.every((t) => now - t.last > rules.quietMs)) return { action: "close", number: issue.number, body };
  return changed ? { action: "update", number: issue.number, body } : { action: "none" };
}

const columns = "blob11 AS message, blob12 AS location";
const mine = "index1 IN ('error', 'lost', 'server')";
export const queries = {
  recent: `SELECT timestamp, index1 AS kind, blob2 AS build, blob4 AS map, blob8 AS browser, blob9 AS os, ${columns}, blob13 AS stack, _sample_interval AS weight
    FROM field_reports WHERE ${mine} AND timestamp > NOW() - INTERVAL '24' HOUR ORDER BY timestamp DESC LIMIT 10000`,
  history: `SELECT index1 AS kind, ${columns}, SUM(_sample_interval) AS weight
    FROM field_reports WHERE ${mine} AND timestamp > NOW() - INTERVAL '${rules.historyDays}' DAY AND timestamp <= NOW() - INTERVAL '24' HOUR
    GROUP BY kind, message, location ORDER BY weight DESC LIMIT 10000`,
};

async function main() {
  const recent = await rows(queries.recent),
    history = await rows(queries.history);
  const { GITHUB_REPOSITORY, GITHUB_API_URL = "https://api.github.com", GH_TOKEN } = process.env;
  const dry = process.argv.includes("--dry-run");
  const api = async (path, method = "GET", data) => {
    const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/${path}`, {
      method,
      headers: { authorization: `Bearer ${GH_TOKEN}`, accept: "application/vnd.github+json" },
      body: data && JSON.stringify(data),
    });
    if (!response.ok) throw Error(`GitHub ${method} ${path}: HTTP ${response.status}`);
    return response.json();
  };
  // Only issues this workflow opened: anyone can write one with the same words.
  const ours = GH_TOKEN ? await api("issues?state=all&creator=github-actions%5Bbot%5D&sort=created&direction=desc&per_page=100") : [];
  const issue = ours.find((i) => !i.pull_request && i.title === title && i.body?.startsWith(marker));
  const todo = plan(issue, recent, history, Date.now());
  console.log(
    `${recent.length} reports in the last day, ${history.length} kinds before that; ${todo.action}${todo.number ? ` #${todo.number}` : ""}`,
  );
  if (dry) return console.log(todo.comment ?? todo.body ?? "");
  // Assigned, so GitHub emails the owner whether or not they watch the repository.
  if (todo.action === "open") await api("issues", "POST", { title, body: todo.body, assignees: [GITHUB_REPOSITORY.split("/")[0]] });
  // The comment first: should the second call fail, the next run says it again rather than never.
  if (todo.action === "comment") await api(`issues/${todo.number}/comments`, "POST", { body: todo.comment });
  if (todo.action === "comment" || todo.action === "update") await api(`issues/${todo.number}`, "PATCH", { body: todo.body });
  if (todo.action === "close") await api(`issues/${todo.number}`, "PATCH", { body: todo.body, state: "closed", state_reason: "completed" });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
