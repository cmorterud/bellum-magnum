// The card at the end of a run through the shoot house: the medal, what the
// time is made of, the bots to fight next, splits against the previous best,
// this device's board and the shared leaderboard.
import { difficultyNames } from "./coop/squads";
import type { Difficulty } from "./sim-types";
import { houseRules, type HouseResult } from "./shoot-house";
import { houseEnemies, housePositions } from "./shoot-house-map";
import { formatDelta, formatTrialTime, medalFor, trialBoard, trialMedals, type TrialRecord } from "./training-trial";
import type { BoardReply } from "./training-leaderboard";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export interface SavedRun {
  times: TrialRecord[];
  rank?: number;
  best: boolean;
  previousBest?: number;
}

/** The bots a man this quick should meet next. */
export const recommendedLevel = (ticks: number): Difficulty => {
  const medal = medalFor(ticks)?.id;
  return medal === "gold" ? "veteran" : medal === "silver" ? "regular" : "recruit";
};
const levelWords: Record<Difficulty, string> = {
  veteran: "You're wasted on easy targets. Fight on",
  regular: "You can look after yourself. Fight on",
  recruit: "You'll live, if they're slow. Start on",
};

export function trialResultHTML(result: HouseResult, saved: SavedRun, previousSplits?: number[], online = false, name = "") {
  const medal = medalFor(result.ticks);
  const latest = saved.rank === undefined ? undefined : saved.times[saved.rank];
  const rows = trialBoard(saved.times, latest);
  const verdict =
    saved.best && saved.previousBest !== undefined
      ? `New best, ${formatTrialTime(saved.previousBest - result.ticks)} faster than before.`
      : saved.best || !saved.times.length
        ? "Your first time through."
        : `Your best is ${formatTrialTime(saved.times[0].ticks)}.`;
  const next = medal && medal.id !== "gold" ? trialMedals[trialMedals.indexOf(medal) - 1] : !medal ? trialMedals.at(-1) : undefined;
  const chase = next ? ` ${formatTrialTime(result.ticks - next.ticks)} off ${next.label.toLowerCase()}.` : "";
  const penalty = (n: number, one: string, many: string, each: number) =>
    n ? `<div><dt>${n} ${n === 1 ? one : many}</dt><dd class="behind">+${formatTrialTime(n * each)}</dd></div>` : "";
  const level = recommendedLevel(result.ticks);
  const splits = result.splits
    .map((split, i) => {
      const leg = split - (result.splits[i - 1] ?? 0),
        before = previousSplits?.[i];
      const delta = before === undefined ? "" : `<b class="${split <= before ? "ahead" : "behind"}">${formatDelta(split - before)}</b>`;
      return `<tr><th scope="row">${i + 1}. ${escape(housePositions[i].name)}</th><td>${formatTrialTime(leg)}</td><td>${formatTrialTime(split)}</td><td>${delta}</td></tr>`;
    })
    .join("");
  return `<div class="training-trial-result">
    <div class="training-medal reveal ${medal?.id ?? "none"}" role="img" aria-label="${medal ? medal.label : "No"} medal, ${formatTrialTime(result.ticks)}"><b>${medal ? medal.label.toUpperCase() : "NO MEDAL"}</b><span>${formatTrialTime(result.ticks)}</span></div>
    <p>${verdict}${chase}<br><small>${trialMedals.map((m) => `${m.label} ${formatTrialTime(m.ticks)}`).join(" · ")}</small></p>
    <dl class="house-sum">
      <div><dt>Rope to bell</dt><dd>${formatTrialTime(result.run)}</dd></div>
      ${penalty(result.missed, "figure left standing", "figures left standing", houseRules.missed)}
      ${penalty(result.friends, "stretcher bearer shot", "stretcher bearers shot", houseRules.friend)}
      <div><dt>Figures down</dt><dd>${result.hits} of ${houseEnemies}</dd></div>
    </dl>
    <p class="house-level">“${levelWords[level]} <a href="?map=railhead&difficulty=${level}&play=1">${difficultyNames[level]}</a>.”</p>
    <details class="training-splits"><summary>Splits${previousSplits ? " against your previous best" : ""}</summary>
      <table><thead><tr><th>Position</th><th>Leg</th><th>Course</th><th>${previousSplits ? "vs best" : ""}</th></tr></thead><tbody>${splits}</tbody></table>
    </details>
    <div class="training-boards">
      <section><h2>This device</h2><ol class="training-board">${rows.map((r) => `<li class="${r.latest ? "latest" : ""}${r.dev ? " dev" : ""}"><span>${escape(r.label)}</span><b>${formatTrialTime(r.ticks)}</b></li>`).join("")}</ol></section>
      ${
        online
          ? `<section aria-live="polite"><h2>Leaderboard</h2>
        <form id="leaderboard-form" class="leaderboard-form"><p class="leaderboard-name">Posts as <b>${escape(name)}</b> <small>(change your name on the briefing)</small></p><button class="secondary" id="leaderboard-post">Post this time</button></form>
        <div id="leaderboard-board" class="training-board-online"><small>Loading the leaderboard…</small></div></section>`
          : ""
      }
    </div>
  </div>`;
}

export function onlineBoardHTML(reply: BoardReply, mine?: string) {
  if (!reply.entries.length) return `<small>No times posted yet. Be the first.</small>`;
  const list = reply.entries
    .map(
      (e, i) =>
        `<li class="${mine && e.name === mine && e.ticks === reply.best ? "latest" : ""}"><span>${i + 1}. ${escape(e.name)}</span><b>${formatTrialTime(e.ticks)}</b></li>`,
    )
    .join("");
  const rank =
    reply.rank && reply.best !== undefined ? `<small>Your best: ${formatTrialTime(reply.best)}, #${reply.rank} overall.</small>` : "";
  return `<ol class="training-board">${list}</ol>${rank}`;
}
