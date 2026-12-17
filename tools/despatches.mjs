// "Despatches from the front" on the landing page: the latest release stamps
// (vYYYY.MM.DD.N, made by the production pipeline after each live check),
// each with its date and what changed, read once at build time from the
// repository's releases and baked into the page. No request leaves a
// player's browser for it. Offline, or with GitHub out of reach, the build
// carries no despatches and the section stays hidden.
import { execFileSync } from "node:child_process";

const repository = process.env.GITHUB_REPOSITORY || "cmorterud/sector-control";
const bots = /\[bot\]$|^dependabot/i;

/** One release line: `* Title by @someone in https://github.com/o/r/pull/12`. */
export function releaseChanges(body = "") {
  const changes = [];
  for (const line of body.split(/\r?\n/)) {
    const m = /^\*\s+(.+?)\s+by\s+@(\S+)\s+in\s+(https:\/\/\S+\/pull\/(\d+))\s*$/.exec(line.trim());
    if (!m || bots.test(m[2])) continue;
    // A measurement in brackets is for the reviewer, not the soldier.
    const title = m[1].replace(/\s*\([^()]*(->|→|\bp\d\d\b)[^()]*\)\s*$/, "").trim();
    changes.push({ title, pr: Number(m[4]), url: m[3] });
  }
  return changes;
}

/** The newest `count` releases that carry a change a person made. */
export function despatchesFrom(releases, count = 3) {
  return [...(Array.isArray(releases) ? releases : [])]
    .filter((r) => r && !r.draft && !r.prerelease && /^v\d{4}\.\d{2}\.\d{2}\.\d+$/.test(r.tag_name ?? ""))
    .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))
    .map((r) => ({
      tag: r.tag_name,
      date: String(r.published_at).slice(0, 10),
      url: r.html_url,
      changes: releaseChanges(r.body).slice(0, 4),
    }))
    .filter((d) => d.changes.length && /^https:\/\/github\.com\//.test(d.url ?? ""))
    .slice(0, count);
}

async function fetchReleases() {
  const url = `https://api.github.com/repos/${repository}/releases?per_page=30`;
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  try {
    const response = await fetch(url, {
      headers: {
        accept: "application/vnd.github+json",
        "user-agent": "bellum-magnum-build",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) return await response.json();
  } catch {
    /* try the gh command next */
  }
  try {
    return JSON.parse(
      execFileSync("gh", ["api", `repos/${repository}/releases?per_page=30`], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 8000,
      }),
    );
  } catch {
    return [];
  }
}

/** DESPATCHES=off skips the lookup (the section stays hidden). */
export async function readDespatches(env = process.env) {
  if (env.DESPATCHES === "off") return [];
  return despatchesFrom(await fetchReleases());
}
