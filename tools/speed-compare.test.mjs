import assert from "node:assert/strict";
import test from "node:test";
import { acceptedSlowdown, changedWork, judge } from "./speed-compare.mjs";

const round = (corePercent, raw = 100, counters = {}) => ({ corePercent, kbPerSecondEach: { raw }, counters });
const battle = (map, base, head) => ({ battle: { map, players: 32 }, base, head });

test("each battle's fastest round counts, so one slow round on a busy machine does not", () => {
  const r = judge([battle("verdun", [round(20), round(21)], [round(35), round(21)])]);
  assert.deepEqual(r.slow, []);
  assert.match(r.table, /verdun, 32 players \| 20\.0% \| 21\.0% \| \+5%/);
});

test("a big slowdown in one battle, or a smaller one in all of them, is over the limit", () => {
  const one = judge([battle("verdun", [round(10)], [round(14)]), battle("village", [round(30)], [round(30)])]);
  assert.equal(one.slow.length, 1);
  assert.match(one.slow[0], /verdun: \+40%/);
  const all = judge([battle("verdun", [round(20)], [round(25)]), battle("village", [round(30)], [round(37)])]);
  assert.deepEqual(all.slow, ["all battles: +24% processor time (limit +20%)"]);
});

test("a player's download growing past its limit is named", () => {
  const r = judge([battle("verdun", [round(20, 100)], [round(20, 120)])]);
  assert.deepEqual(r.heavy, ["verdun: +20% download a player (limit +15%)"]);
});

test("the work that grew most is named, small counts left out", () => {
  const m = [
    battle("verdun", [round(20, 100, { routes: 200, sight: 1000, odd: 3 })], [round(20, 100, { routes: 500, sight: 1010, odd: 30 })]),
  ];
  assert.deepEqual(changedWork(m), ["verdun: routes 200 → 500"]);
});

test("a slowdown is accepted only with a reason", () => {
  assert.equal(acceptedSlowdown("Text\nSlower on purpose: soldiers now see through smoke\nmore"), "soldiers now see through smoke");
  assert.equal(acceptedSlowdown("slower on purpose:\n"), undefined);
  assert.equal(acceptedSlowdown(null), undefined);
});
