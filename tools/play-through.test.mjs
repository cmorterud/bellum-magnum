import assert from "node:assert/strict";
import test from "node:test";
import { battlesOf, deal, nameOf, pick } from "./play-list.mjs";
import { apart, excused, groupSeconds, growth, summary } from "./play-through-report.mjs";

const cards = [
  { id: "ypres", modes: ["attack", "hold", "ctf"] },
  { id: "saw", modes: ["ctf"] },
  { id: "sky", modes: ["mission"] },
];
const battles = battlesOf(cards, (modes) => modes.filter((m) => m !== "hold"));

test("plays each battlefield's own mode and the others on offer", () => {
  assert.deepEqual(battles.map(nameOf), ["ypres:default", "ypres:ctf", "saw:default", "sky:mission"]);
});

test("picks by battle or by battlefield, and refuses a name it doesn't know", () => {
  assert.deepEqual(pick(battles, "ypres,sky:mission").map(nameOf), ["ypres:default", "ypres:ctf", "sky:mission"]);
  assert.throws(() => pick(battles, "mars"), /No battle called mars/);
});

test("deals every battle once, and no empty hands", () => {
  const hands = deal(battles, 9);
  assert.equal(hands.length, 4);
  assert.deepEqual(hands.flat().map(nameOf).sort(), battles.map(nameOf).sort());
});

test("memory that stays after a battle is a problem, a little more is not", () => {
  const at = (heap) => ({ start: { heap, buffers: 100, vram: 200 } });
  assert.deepEqual(growth([at(80), at(90)]), []);
  assert.match(growth([at(80), at(180)])[0], /heap memory grew from 80 to 180 MB/);
  assert.deepEqual(growth([at(80)]), []);
});

test("screens are compared by where they put the living", () => {
  const view = (x, hp = 100) => ({ players: [{ x, z: 0, hp }] });
  assert.equal(apart([view(0), view(3)], [0]), 3);
  assert.equal(apart([view(0), view(30, 0)], [0]), 0);
});

test("the summary names what failed", () => {
  const text = summary([{ label: "saw:default", browser: "chrome", problems: ["the clock stopped"], rounds: [] }]);
  assert.match(text, /1 with problems/);
  assert.match(text, /the clock stopped/);
});

test("adds up the processor time of one group, as a Mac and as Linux print it", () => {
  assert.equal(groupSeconds("  42   0:01.50\n   7   9:00.00\n  42   1:02.25\n", 42), 63.75);
  assert.equal(groupSeconds("   42 00:01:05\n   42 1-00:00:01\n", 42), 86466);
});

test("a connection lost is the machine's doing only while the Worker stood still without working", () => {
  const silence = { at: 10_000, seconds: 6, used: 0.4 };
  assert.equal(excused({ at: 15_500 }, [silence]), true);
  assert.equal(excused({ at: 15_500 }, [{ ...silence, used: 5.8 }]), false);
  assert.equal(excused({ at: 40_000 }, [silence]), false);
  assert.equal(excused({ at: 15_500 }, []), false);
});
