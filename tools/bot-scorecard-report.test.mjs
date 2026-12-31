import assert from "node:assert/strict";
import test from "node:test";
import { markdown, summarize } from "./bot-scorecard-report.mjs";

const side = (over = {}) => ({
  shots: 100,
  aimedShots: 60,
  bulletHits: 5,
  aimedHits: 3,
  hitsPerShot: 0.05,
  hitsPerAimedShot: 0.05,
  kills: 10,
  deaths: 12,
  killKinds: {},
  killRangeMedian: 20,
  flankOrRearKillShare: 0.3,
  squadSpread: 25,
  stalledShare: 0.05,
  ...over,
});
const match = (blue, red, winner, over = {}) => ({
  map: "trenches",
  mode: "default",
  seed: 1,
  levels: { blue, red },
  standIn: null,
  winner,
  seconds: 600,
  mixedFlagShare: 0.02,
  botsMsPerTick: 2,
  sides: { blue: side(), red: side() },
  tracked: [],
  ...over,
});

test("a higher level's wins are pooled whichever side it took", () => {
  const s = summarize([
    match("veteran", "regular", "blue"),
    match("regular", "veteran", "red"),
    match("regular", "veteran", "blue"),
    match("veteran", "regular", null),
  ]);
  const row = s.ladder.find((r) => r.pair === "veteran v regular");
  assert.equal(row.matches, 4);
  assert.equal(row.higherAsBlue, 2);
  assert.equal(row.finished, 3);
  assert.equal(row.higherWins, 2);
  assert.equal(row.lowerWins, 1);
  assert.equal(row.higherWinShare, 0.67);
  assert.equal(row.winsInBand, true);
});

test("marksmanship, not all fire, is compared between the two levels of a pair", () => {
  // The veterans fire far more rounds at remembered positions, so fewer of all
  // their shots hit; of their aimed shots, more do.
  const sharp = {
    sides: { blue: side({ hitsPerShot: 0.03, hitsPerAimedShot: 0.09 }), red: side({ hitsPerShot: 0.05, hitsPerAimedShot: 0.05 }) },
  };
  const s = summarize([match("veteran", "regular", "blue", sharp)]);
  assert.equal(s.ladder[0].hitsRatio, 1.8);
  assert.equal(s.ladder[0].hitsWithinMark, false);
  assert.deepEqual([s.ladder[0].hitsPerShotHigher, s.ladder[0].hitsPerShotLower], [0.03, 0.05]);
  assert.equal(s.ladder[0].winsInBand, false);
});

test("matches with both sides at one level describe that level and the map's lean", () => {
  const s = summarize([
    match("regular", "regular", "blue"),
    match("regular", "regular", "red"),
    match("regular", "regular", "blue"),
    match("veteran", "regular", "blue"),
  ]);
  assert.equal(s.mirrors.length, 1);
  assert.deepEqual([s.mirrors[0].level, s.mirrors[0].matches, s.mirrors[0].blueWins, s.mirrors[0].redWins], ["regular", 3, 2, 1]);
  assert.equal(s.mirrors[0].hitsPerShot, 0.05);
  assert.equal(s.mirrors[0].aimedShare, 0.6);
  assert.equal(s.mirrors[0].deathsPerMinute, 2.4);
});

test("stand-in runs are summed by habit and bot level", () => {
  const run = (level, kills, deaths, lives) =>
    match(level, level, null, {
      standIn: { kind: "rusher", team: "blue" },
      seconds: 300,
      tracked: [
        {
          id: 0,
          label: "rusher",
          team: "blue",
          lives,
          meanLifeSeconds: 300 / lives,
          kills,
          deaths,
          deathCauses: deaths ? { "bullet front": deaths } : {},
          diedSuppressed: 0,
          objectiveSeconds: 60,
        },
      ],
    });
  const s = summarize([run("recruit", 12, 1, 2), run("recruit", 8, 3, 4), run("veteran", 2, 4, 5)]);
  assert.equal(s.ladder.length, 0);
  const recruit = s.standIns.find((r) => r.level === "recruit");
  assert.deepEqual([recruit.runs, recruit.kills, recruit.deaths, recruit.killsPerDeath, recruit.meanLifeSeconds], [2, 20, 4, 5, 100]);
  assert.equal(recruit.objectiveShare, 0.2);
  assert.deepEqual(recruit.deathCauses, { "bullet front": 4 });
  assert.equal(s.standIns.find((r) => r.level === "veteran").killsPerDeath, 0.5);
  assert.match(markdown(s), /rusher \| recruit \| 2 /);
});

test("each level against itself shows its bot work and stall ticks for each ten minutes", () => {
  const s = summarize([
    match("regular", "regular", "blue", { botWork: { peak: 5000, average: 400, ticks: 18000, stalls: 2, busy: 10 } }),
    match("regular", "regular", "red", { botWork: { peak: 7000, average: 500, ticks: 9000, stalls: 0, busy: 5 } }),
  ]);
  const [row] = s.mirrors;
  assert.deepEqual([row.workPeak, row.stallsPer10Min, row.busyPer10Min], [6000, 1, 10]);
  assert.match(markdown(s), /Stall ticks\/10 min/);
});

test("a map's table says how many battles were cut short before anybody won", () => {
  const cut = markdown(summarize([match("regular", "regular", "red"), match("regular", "regular", null)]));
  assert.match(cut, /cut short before anybody won/);
  assert.match(cut, /\| trenches \| default \| regular \| 2 \| 0 \| 1 \| 1 \|/);
  assert.doesNotMatch(markdown(summarize([match("regular", "regular", "red")])), /before anybody won/);
});
