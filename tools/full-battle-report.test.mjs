import assert from "node:assert/strict";
import { test } from "node:test";
import { battleSummary, heapLimitMB, summarize } from "./full-battle-report.mjs";

const battle = (over = {}) => ({
  round: 1,
  map: "trenches",
  seconds: 600,
  players: 32,
  finished: 31,
  windows: Array.from({ length: 100 }, () => 30),
  sent: [60, 60],
  snapshotsPerSecond: [58, 60, 60],
  heapMB: [50, 61],
  events: { left: 3 },
  server: { totals: { errors: {} } },
  ...over,
});
const report = (battles, problems = [], wanted = 1) =>
  summarize({ battles, problems, wanted, count: 32, players: [{ gaps: { over1000: 2, worstMs: 1400 } }] });

test("passes a battle that kept its time", () => {
  const r = report([battle()]);
  assert.deepEqual(r.problems, []);
  assert.match(battleSummary(r), /1 of 1 battles played, no faults/);
});

test("finds a slow clock, too much memory, server errors and battles that never ended", () => {
  const slow = battle({ windows: [...Array(90).fill(30), ...Array(10).fill(20)], heapMB: [heapLimitMB + 1] });
  const failed = battle({ round: 2, seconds: undefined, server: { totals: { errors: { "tick: broken": 3 } } } });
  const { problems } = report([slow, failed], ["player 4 is stuck", "player 4 is stuck"], 3);
  assert.deepEqual(problems, [
    "player 4 is stuck",
    "battle 1: the server's clock ran slow in 10 of 100 seconds",
    "battle 1: the server used 129 MB, more than the 128 Cloudflare allows",
    "server error, 3 times: tick: broken",
    "1 of 3 battles were played to the end",
  ]);
});
