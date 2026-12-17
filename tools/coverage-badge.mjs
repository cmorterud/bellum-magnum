// Turns Vitest's merged json-summary into a shields.io endpoint badge and a
// job summary. CI merges the coverage of every test shard first.
// Usage: node tools/coverage-badge.mjs <coverage-summary.json> <badge.json>
import { readFile, writeFile, mkdir, appendFile } from "node:fs/promises";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";

export const badgeColors = ["red", "orange", "yellow", "yellowgreen", "green", "brightgreen"];

export function badgeColor(pct) {
  return pct >= 90 ? "brightgreen" : pct >= 80 ? "green" : pct >= 70 ? "yellowgreen" : pct >= 60 ? "yellow" : pct >= 50 ? "orange" : "red";
}

// The badge reports line coverage, rounded down to one decimal so it never overstates.
export function coverageBadgeFor(summary) {
  const pct = summary?.total?.lines?.pct;
  if (typeof pct !== "number" || !Number.isFinite(pct) || pct < 0 || pct > 100) throw Error("Coverage summary has no line percentage");
  const shown = Math.floor(pct * 10) / 10;
  return { schemaVersion: 1, label: "coverage", message: `${shown}%`, color: badgeColor(shown) };
}

export function coverageTable(summary) {
  const rows = ["lines", "statements", "functions", "branches"].map((kind) => {
    const { covered, total, pct } = summary.total[kind];
    return `| ${kind[0].toUpperCase()}${kind.slice(1)} | ${pct}% | ${covered.toLocaleString("en-US")} / ${total.toLocaleString("en-US")} |`;
  });
  return ["### Test coverage (all shards)", "", "| | Covered | |", "|---|---:|---:|", ...rows, ""].join("\n") + "\n";
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [summaryPath, badgePath] = process.argv.slice(2);
  if (!summaryPath || !badgePath) throw Error("Usage: coverage-badge.mjs <coverage-summary.json> <badge.json>");
  const summary = JSON.parse(await readFile(summaryPath, "utf8"));
  const badge = coverageBadgeFor(summary);
  await mkdir(dirname(badgePath), { recursive: true });
  await writeFile(badgePath, JSON.stringify(badge) + "\n");
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, coverageTable(summary));
  console.log(`Line coverage ${badge.message} (${badge.color})`);
}
