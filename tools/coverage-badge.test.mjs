import { test } from "node:test";
import assert from "node:assert/strict";
import { coverageBadgeFor, coverageTable, badgeColors } from "./coverage-badge.mjs";
import { coverageBadge } from "./pages-preview.mjs";

const summary = (pct) => ({
  total: Object.fromEntries(["lines", "statements", "functions", "branches"].map((k) => [k, { covered: 1234, total: 2000, pct }])),
});

test("the badge shows line coverage rounded down, coloured by threshold", () => {
  assert.deepEqual(coverageBadgeFor(summary(73.49)), { schemaVersion: 1, label: "coverage", message: "73.4%", color: "yellowgreen" });
  assert.equal(coverageBadgeFor(summary(100)).message, "100%");
  assert.equal(coverageBadgeFor(summary(89.99)).color, "green");
  assert.equal(coverageBadgeFor(summary(12)).color, "red");
  for (const bad of [{}, summary("73"), summary(101), summary(NaN)]) assert.throws(() => coverageBadgeFor(bad));
});

test("every badge the script can write passes the publisher check", () => {
  const colors = new Set();
  for (let pct = 0; pct <= 100; pct += 0.37) {
    const badge = coverageBadgeFor(summary(pct));
    colors.add(badge.color);
    assert.deepEqual(JSON.parse(coverageBadge(Buffer.from(JSON.stringify(badge)))), badge);
  }
  assert.deepEqual([...colors].sort(), [...badgeColors].sort());
});

test("the job summary lists all four coverage kinds", () => {
  const table = coverageTable(summary(61.5));
  for (const kind of ["Lines", "Statements", "Functions", "Branches"])
    assert.match(table, new RegExp(`\\| ${kind} \\| 61.5% \\| 1,234 / 2,000 \\|`));
});
