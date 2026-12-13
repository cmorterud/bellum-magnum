// Sums up the match files of tools/difficulty-ladder.mjs: does a higher bot
// difficulty beat a lower one, does it shoot straighter to do so, how each
// level fights, and how each level deals with the scripted stand-in players.
//   node tools/bot-scorecard-report.mjs [dir]   (default playtest-artifacts/bot-scorecard)
// Writes summary.json and summary.md into the directory and prints the latter.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const levels = ["recruit", "regular", "veteran"];
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const fix = (n, places = 2) => (n === null || n === undefined || Number.isNaN(n) ? null : +n.toFixed(places));
const present = (xs) => xs.filter((x) => x !== null && x !== undefined);

// The marks of docs/BOT_SCORECARD.md: a higher level should win this share of
// finished matches against the one below, with its marksmanship (hits on the
// man aimed at, per aimed round) within this ratio of the lower level's.
export const ladderMarks = { winLow: 0.65, winHigh: 0.8, hitsRatioMax: 1.2 };

export function summarize(matches) {
  const ladder = matches.filter((m) => !m.standIn && m.bracket !== "brains");
  // Higher against lower, whichever side each took.
  const pairs = {};
  for (const m of ladder) {
    const b = levels.indexOf(m.levels.blue), r = levels.indexOf(m.levels.red);
    if (b === r) continue;
    const high = b > r ? "blue" : "red", low = high === "blue" ? "red" : "blue";
    const key = `${m.levels[high]} v ${m.levels[low]}`;
    const p = (pairs[key] ??= { higher: m.levels[high], lower: m.levels[low], matches: 0, unfinished: 0, higherWins: 0, lowerWins: 0, draws: 0, higherAsBlue: 0, hitsHigh: [], hitsLow: [], aimHigh: [], aimLow: [], killsHigh: [], killsLow: [] });
    p.matches++;
    if (high === "blue") p.higherAsBlue++;
    if (!m.winner) p.unfinished++;
    else if (m.winner === high) p.higherWins++;
    else if (m.winner === low) p.lowerWins++;
    else p.draws++;
    p.hitsHigh.push(m.sides[high].hitsPerShot);
    p.hitsLow.push(m.sides[low].hitsPerShot);
    p.aimHigh.push(m.sides[high].hitsPerAimedShot);
    p.aimLow.push(m.sides[low].hitsPerAimedShot);
    p.killsHigh.push(m.sides[high].kills);
    p.killsLow.push(m.sides[low].kills);
  }
  const ladderRows = Object.entries(pairs).map(([pair, p]) => {
    const finished = p.matches - p.unfinished;
    const hitsHigh = mean(p.hitsHigh), hitsLow = mean(p.hitsLow), aimHigh = mean(p.aimHigh), aimLow = mean(p.aimLow);
    const winShare = finished ? p.higherWins / finished : null;
    const hitsRatio = aimLow ? aimHigh / aimLow : null;
    return {
      pair, matches: p.matches, higherAsBlue: p.higherAsBlue, finished, higherWins: p.higherWins, lowerWins: p.lowerWins, draws: p.draws,
      higherWinShare: fix(winShare), aimedHitsHigher: fix(aimHigh, 3), aimedHitsLower: fix(aimLow, 3), hitsRatio: fix(hitsRatio),
      hitsPerShotHigher: fix(hitsHigh, 3), hitsPerShotLower: fix(hitsLow, 3),
      killsHigher: fix(mean(p.killsHigh), 1), killsLower: fix(mean(p.killsLow), 1),
      winsInBand: winShare === null ? null : winShare >= ladderMarks.winLow && winShare <= ladderMarks.winHigh,
      hitsWithinMark: hitsRatio === null ? null : hitsRatio <= ladderMarks.hitsRatioMax,
    };
  });

  // Both sides at one level: how that level fights, and which side the map favours.
  const mirrors = {};
  for (const m of ladder) {
    if (m.levels.blue !== m.levels.red) continue;
    const key = `${m.map} ${m.mode} ${m.levels.blue}`;
    const g = (mirrors[key] ??= { map: m.map, mode: m.mode, level: m.levels.blue, rows: [] });
    g.rows.push(m);
  }
  const both = (rows, pick) => present(rows.flatMap((m) => [pick(m.sides.blue), pick(m.sides.red)]));
  const mirrorRows = Object.values(mirrors).map((g) => {
    const finished = g.rows.filter((m) => m.winner);
    return {
      map: g.map, mode: g.mode, level: g.level, matches: g.rows.length, finished: finished.length,
      blueWins: finished.filter((m) => m.winner === "blue").length, redWins: finished.filter((m) => m.winner === "red").length,
      minutes: fix(mean(g.rows.map((m) => m.seconds / 60)), 1),
      deathsPerMinute: fix(mean(g.rows.map((m) => (m.sides.blue.deaths + m.sides.red.deaths) / Math.max(1, m.seconds / 60))), 1),
      hitsPerShot: fix(mean(both(g.rows, (s) => s.hitsPerShot)), 3),
      hitsPerAimedShot: fix(mean(both(g.rows, (s) => s.hitsPerAimedShot)), 3),
      aimedShare: fix(mean(both(g.rows, (s) => (s.shots ? s.aimedShots / s.shots : null)))),
      killRangeMedian: fix(mean(both(g.rows, (s) => s.killRangeMedian)), 1),
      flankOrRearKillShare: fix(mean(both(g.rows, (s) => s.flankOrRearKillShare))),
      squadSpread: fix(mean(both(g.rows, (s) => s.squadSpread)), 1),
      stalledShare: fix(mean(both(g.rows, (s) => s.stalledShare)), 3),
      mixedFlagShare: fix(mean(g.rows.map((m) => m.mixedFlagShare)), 3),
      botsMsPerTick: fix(mean(g.rows.map((m) => m.botsMsPerTick))),
    };
  }).sort((a, b) => a.map.localeCompare(b.map) || a.mode.localeCompare(b.mode) || levels.indexOf(a.level) - levels.indexOf(b.level));

  // Each scripted player against each level (both sides' bots at that level).
  const standIns = {};
  for (const m of matches) {
    if (!m.standIn || m.bracket === "brains") continue;
    const t = m.tracked[0];
    const key = `${m.standIn.kind} ${m.levels.blue}`;
    const g = (standIns[key] ??= { kind: m.standIn.kind, level: m.levels.blue, runs: 0, lives: 0, lifeSeconds: 0, kills: 0, deaths: 0, diedSuppressed: 0, objectiveSeconds: 0, seconds: 0, causes: {} });
    g.runs++;
    g.lives += t.lives;
    g.lifeSeconds += t.meanLifeSeconds * t.lives;
    g.kills += t.kills;
    g.deaths += t.deaths;
    g.diedSuppressed += t.diedSuppressed;
    g.objectiveSeconds += t.objectiveSeconds;
    g.seconds += m.seconds;
    for (const [cause, n] of Object.entries(t.deathCauses)) g.causes[cause] = (g.causes[cause] ?? 0) + n;
  }
  const standInRows = Object.values(standIns).map((g) => ({
    kind: g.kind, level: g.level, runs: g.runs,
    meanLifeSeconds: fix(g.lifeSeconds / Math.max(1, g.lives), 1),
    killsPerLife: fix(g.kills / Math.max(1, g.lives)),
    killsPerDeath: g.deaths ? fix(g.kills / g.deaths) : null,
    kills: g.kills, deaths: g.deaths,
    diedSuppressedShare: g.deaths ? fix(g.diedSuppressed / g.deaths) : null,
    objectiveShare: fix(g.objectiveSeconds / Math.max(1, g.seconds)),
    deathCauses: g.causes,
  })).sort((a, b) => a.kind.localeCompare(b.kind) || levels.indexOf(a.level) - levels.indexOf(b.level));

  return { matches: matches.length, ladder: ladderRows, mirrors: mirrorRows, standIns: standInRows, brains: brainRows(matches.filter((m) => m.bracket === "brains")) };
}

// The hive brain against the legacy one. Each seed of a field is played
// three ways: legacy on both sides (the control), hive as blue, hive as red.
// A row is one side of one field: how that side does with the hive brain
// against how the same side does with the legacy brain in the control, on
// the same seeds. "Better" and "worse" count seeds, by result first (a win
// over unfinished over a loss) and by score margin when the result is the same.
const per10Min = (count, ticks) => (count === undefined || !ticks ? undefined : (count / ticks) * 18000);
const stallRate = (m) => per10Min(m.botWork?.stalls, m.botWork?.ticks);
const busyRate = (m) => per10Min(m.botWork?.busy, m.botWork?.ticks);
export function brainRows(matches) {
  const fields = {};
  for (const m of matches) {
    const f = (fields[`${m.map} ${m.mode}`] ??= { map: m.map, mode: m.mode, seeds: {} });
    (f.seeds[m.seed] ??= {})[`${m.brains.blue}-${m.brains.red}`] = m;
  }
  const result = (m, side) => (!m.winner ? 0 : m.winner === side ? 1 : -1);
  const margin = (m, side) => m.scores[side] - m.scores[side === "blue" ? "red" : "blue"];
  const rows = [];
  for (const f of Object.values(fields).sort((a, b) => a.map.localeCompare(b.map) || a.mode.localeCompare(b.mode)))
    for (const side of ["blue", "red"]) {
      const key = side === "blue" ? "hive-legacy" : "legacy-hive";
      const pairs = Object.values(f.seeds).filter((s) => s[key] && s["legacy-legacy"]).map((s) => ({ hive: s[key], control: s["legacy-legacy"] }));
      if (!pairs.length) continue;
      const count = (which, value) => pairs.filter((p) => result(p[which], side) === value).length;
      let better = 0, worse = 0;
      for (const p of pairs) {
        const d = result(p.hive, side) - result(p.control, side) || Math.sign(margin(p.hive, side) - margin(p.control, side));
        if (d > 0) better++;
        else if (d < 0) worse++;
      }
      const of = (which, pick) => mean(present(pairs.map((p) => pick(p[which]))));
      rows.push({
        map: f.map, mode: f.mode, side, seeds: pairs.length,
        hiveWins: count("hive", 1), hiveLosses: count("hive", -1), hiveUnfinished: count("hive", 0),
        legacyWins: count("control", 1), legacyLosses: count("control", -1), legacyUnfinished: count("control", 0),
        better, worse, same: pairs.length - better - worse,
        marginHive: fix(of("hive", (m) => margin(m, side)), 1), marginLegacy: fix(of("control", (m) => margin(m, side)), 1),
        killsPerDeathHive: fix(of("hive", (m) => m.sides[side].kills / Math.max(1, m.sides[side].deaths))),
        killsPerDeathLegacy: fix(of("control", (m) => m.sides[side].kills / Math.max(1, m.sides[side].deaths))),
        squadSpreadHive: fix(of("hive", (m) => m.sides[side].squadSpread), 1), squadSpreadLegacy: fix(of("control", (m) => m.sides[side].squadSpread), 1),
        stalledHive: fix(of("hive", (m) => m.sides[side].stalledShare), 3), stalledLegacy: fix(of("control", (m) => m.sides[side].stalledShare), 3),
        workPeakHive: fix(of("hive", (m) => m.botWork?.peak), 0), workPeakLegacy: fix(of("control", (m) => m.botWork?.peak), 0),
        workAverageHive: fix(of("hive", (m) => m.botWork?.average), 0), workAverageLegacy: fix(of("control", (m) => m.botWork?.average), 0),
        // Ticks with two ticks' worth of bot work, for each ten minutes of battle.
        stallsHive: fix(of("hive", stallRate), 1), stallsLegacy: fix(of("control", stallRate), 1),
        busyHive: fix(of("hive", busyRate), 1), busyLegacy: fix(of("control", busyRate), 1),
        // Soldier scoring: how well the side trades while it has an enemy in
        // its sights, and how often it is shot by someone else meanwhile.
        engagedKillsHive: fix(of("hive", (m) => m.sides[side].killsPerEngagedMinute), 3), engagedKillsLegacy: fix(of("control", (m) => m.sides[side].killsPerEngagedMinute), 3),
        engagedDeathsHive: fix(of("hive", (m) => m.sides[side].deathsPerEngagedMinute), 3), engagedDeathsLegacy: fix(of("control", (m) => m.sides[side].deathsPerEngagedMinute), 3),
        lockKillHive: fix(of("hive", (m) => m.sides[side].lockKillShare), 3), lockKillLegacy: fix(of("control", (m) => m.sides[side].lockKillShare), 3),
        shotByOtherHive: fix(of("hive", (m) => m.sides[side].diedEngagingOtherShare), 3), shotByOtherLegacy: fix(of("control", (m) => m.sides[side].diedEngagingOtherShare), 3),
        switchesHive: fix(of("hive", (m) => m.sides[side].switchesPerEngagedMinute), 3), switchesLegacy: fix(of("control", (m) => m.sides[side].switchesPerEngagedMinute), 3),
      });
    }
  return rows;
}

const cell = (v) => (v === null || v === undefined ? "n/a" : typeof v === "boolean" ? (v ? "yes" : "no") : String(v));
const table = (head, rows) => [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`)].join("\n");

export function markdown(summary) {
  const causes = (c) => Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ") || "none";
  return [
    `# Bot scorecard`,
    `${summary.matches} matches.`,
    `## Ladder: higher level against lower`,
    `Marks: the higher level wins ${ladderMarks.winLow * 100} to ${ladderMarks.winHigh * 100}% of finished matches, with aimed hits per aimed shot at most ${ladderMarks.hitsRatioMax} times the lower level's.`,
    table(["Pair", "Matches", "Higher as blue", "Finished", "Higher wins", "Lower wins", "Draws", "Higher win share", "Aimed hits/aimed shot higher", "Lower", "Ratio", "All hits/shot higher", "Lower", "Wins in band", "Aim within mark"],
      summary.ladder.map((r) => [r.pair, r.matches, r.higherAsBlue, r.finished, r.higherWins, r.lowerWins, r.draws, r.higherWinShare, r.aimedHitsHigher, r.aimedHitsLower, r.hitsRatio, r.hitsPerShotHigher, r.hitsPerShotLower, r.winsInBand, r.hitsWithinMark])),
    `## Each level against itself`,
    table(["Map", "Mode", "Level", "Matches", "Blue wins", "Red wins", "Minutes", "Deaths/min", "Aimed hits/aimed shot", "Aimed share of shots", "All hits/shot", "Kill range (m)", "Flank or rear kills", "Squad spread (m)", "Stalled", "Mixed on flag", "Bots ms/tick"],
      summary.mirrors.map((r) => [r.map, r.mode, r.level, r.matches, r.blueWins, r.redWins, r.minutes, r.deathsPerMinute, r.hitsPerAimedShot, r.aimedShare, r.hitsPerShot, r.killRangeMedian, r.flankOrRearKillShare, r.squadSpread, r.stalledShare, r.mixedFlagShare, r.botsMsPerTick])),
    `## Stand-in players`,
    `Scripted yardsticks, not people: compare rows, don't read them as a real player's score.`,
    table(["Stand-in", "Bots", "Runs", "Mean life (s)", "Kills per life", "Kills per death", "Died pinned", "Time on objective", "Deaths by cause"],
      summary.standIns.map((r) => [r.kind, r.level, r.runs, r.meanLifeSeconds, r.killsPerLife, r.killsPerDeath, r.diedSuppressedShare, r.objectiveShare, causes(r.deathCauses)])),
    ...(summary.brains?.length ? [
      `## Hive brain against legacy`,
      `Each row is one side of one field over the same seeds: that side on the hive brain against legacy bots, beside the same side on the legacy brain against legacy bots. Better and worse count seeds (result first, score margin when the result is the same). Work is bot work units a tick for the whole match, both sides. A stall tick has two ticks' worth of bot work (6,600 units, some 66 ms) and a busy tick one; both are given for each ten minutes of battle.`,
      table(["Map", "Mode", "Side", "Seeds", "Hive W-L-unfinished", "Legacy W-L-unfinished", "Seeds better", "Worse", "Same", "Score margin hive", "Legacy", "Kills/death hive", "Legacy", "Squad spread hive (m)", "Legacy", "Stalled hive", "Legacy", "Work peak hive", "Legacy", "Work average hive", "Legacy", "Stall ticks per 10 min hive", "Legacy", "Busy ticks per 10 min hive", "Legacy"],
        summary.brains.map((r) => [r.map, r.mode, r.side, r.seeds, `${r.hiveWins}-${r.hiveLosses}-${r.hiveUnfinished}`, `${r.legacyWins}-${r.legacyLosses}-${r.legacyUnfinished}`, r.better, r.worse, r.same, r.marginHive, r.marginLegacy, r.killsPerDeathHive, r.killsPerDeathLegacy, r.squadSpreadHive, r.squadSpreadLegacy, r.stalledHive, r.stalledLegacy, r.workPeakHive, r.workPeakLegacy, r.workAverageHive, r.workAverageLegacy, r.stallsHive, r.stallsLegacy, r.busyHive, r.busyLegacy])),
      `Fighting: kills and deaths for each minute a soldier had an enemy as his target, the share of targets taken that he killed, the share of bullet deaths from an enemy other than the one he was fighting, and target switches a fighting minute.`,
      table(["Map", "Mode", "Side", "Kills/fighting min hive", "Legacy", "Deaths/fighting min hive", "Legacy", "Targets killed hive", "Legacy", "Shot by another hive", "Legacy", "Switches hive", "Legacy"],
        summary.brains.map((r) => [r.map, r.mode, r.side, r.engagedKillsHive, r.engagedKillsLegacy, r.engagedDeathsHive, r.engagedDeathsLegacy, r.lockKillHive, r.lockKillLegacy, r.shotByOtherHive, r.shotByOtherLegacy, r.switchesHive, r.switchesLegacy])),
    ] : []),
  ].join("\n\n") + "\n";
}

export function readMatches(dir) {
  return readdirSync(dir).filter((f) => /^(ladder|standin|brains)\..*\.json$/.test(f)).sort()
    .map((f) => ({ ...JSON.parse(readFileSync(join(dir, f), "utf8")), bracket: f.split(".")[0] }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? "playtest-artifacts/bot-scorecard";
  const summary = summarize(readMatches(dir));
  writeFileSync(join(dir, "summary.json"), JSON.stringify(summary, null, 1));
  const text = markdown(summary);
  writeFileSync(join(dir, "summary.md"), text);
  console.log(text);
}
