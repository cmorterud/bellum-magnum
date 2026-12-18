import { test } from "node:test";
import assert from "node:assert/strict";
import { appendHistory, historyRow, summaryTable, trendTable } from "./coop-sim-report.mjs";

const stats = (p95, extra = {}) => ({ count: 100, mean: p95 / 2, p50: p95 / 2, p95, p99: p95 * 1.5, max: p95 * 3, ...extra });
const result = (map, tickP95) => ({
  map,
  teamSize: 32,
  players: 2,
  seconds: 480,
  phase: "ended",
  server: {
    tickMs: stats(tickP95),
    ticksOverBudget: 5,
    load: 0.4,
    publishMs: stats(1),
    snapshotBytes: stats(0, { mean: 22528 }),
    deflatedBytes: stats(0, { mean: 7168 }),
    stages: [{ name: "bots", share: 0.62, maxMs: 40 }],
    slowTickPhases: [{ tick: 120, ms: 80, phases: { explosionDeform: 50 } }],
  },
  pages: [
    {
      rttMs: 40,
      latencyMs: stats(0, { p50: 90 }),
      applyMs: stats(2),
      receiveMs: stats(1),
      frameMs: stats(1.5),
      inputsFolded: 3,
      resyncs: 0,
    },
    {
      rttMs: 220,
      latencyMs: stats(0, { p50: 270 }),
      applyMs: stats(3),
      receiveMs: stats(1),
      frameMs: stats(1.2),
      inputsFolded: 9,
      resyncs: 0,
    },
  ],
});

test("summary lists each map with tick, size and per-player latency", () => {
  const text = summaryTable([result("spring-offensive", 20)]);
  assert.match(text, /\| spring-offensive \| 32 \| 480 s \| 10 \/ 20 \/ 30 \/ 60 \| 5 \(5%\) \| 40% \|/);
  assert.match(text, /22\.0 KB \(7\.0\)/);
  assert.match(text, /90 ms @ 40, 270 ms @ 220/);
  assert.match(text, /bots 62% \(max 40 ms\)/);
  assert.match(text, /spring-offensive tick 120: 80 ms \(explosionDeform 50\)/);
});

test("history rows keep the worst page and sum folds", () => {
  const row = historyRow(result("trenches", 12), { date: "2026-12-09", sha: "abc" });
  assert.equal(row.applyP95, 3);
  assert.equal(row.folded, 12);
  assert.deepEqual(row.latencyP50, [90, 270]);
  assert.equal(row.overBudget, 0.05);
});

test("trend flags a night more than 25% slower than the recent median", () => {
  const rows = [10, 11, 10, 9, 10, 10, 11, 14].map((p95, i) => historyRow(result("verdun", p95), { date: `2026-12-0${i + 1}`, sha: "" }));
  const text = trendTable(rows);
  assert.match(text, /\| verdun \| 14 ms \| \+40% ⚠️ slower \|/);
  assert.match(text, /10 · 11 · 10 · 9 · 10 · 10 · 11 · 14 \|$/m);
  assert.match(trendTable(rows.slice(0, 1)), /first night/);
});

test("history keeps the newest nights per map", () => {
  const rows = [1, 2, 3].map((n) => ({ map: "a", n })).concat([{ map: "b", n: 9 }]);
  assert.deepEqual(
    appendHistory(rows, [{ map: "a", n: 4 }], 2).map((r) => r.n),
    [3, 9, 4],
  );
});

test("summary shows what each player felt when the pages carry motion", () => {
  const r = result("trenches", 12);
  const motion = (pulls, freezes) => ({
    pulledBack: { perMinute: pulls, cm: stats(0, { max: 40 }) },
    predictionMisses: 1,
    handovers: { "predicted->server": 2 },
    playout: { freezesPerMinute: freezes, freezeMs: stats(100) },
  });
  r.pages[0].motion = motion(0.5, 6);
  r.pages[1].motion = motion(1.5, 9);
  const text = summaryTable([r]);
  assert.match(text, /\| trenches \| 0\.5 \(40\) @ 40, 1\.5 \(40\) @ 220 \| 1 \/ 1 \| 2 \/ 2 \| 6 \(100\), 9 \(100\) \|/);
  const row = historyRow(r, { date: "2026-12-12", sha: "" });
  assert.deepEqual(row.freezesPerMinute, [6, 9]);
  assert.equal(row.freezeP95, 100);
});
