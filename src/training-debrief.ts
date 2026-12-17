// The time-trial half of the Training Grounds debrief: the medal, splits
// against the previous best, this device's board and the shared leaderboard.
import { trainingStations } from "./training-map";
import { formatDelta, formatTrialTime, medalFor, trialBoard, trialMedals, type TrialRecord } from "./training-trial";
import type { BoardReply } from "./training-leaderboard";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export interface SavedRun {
  times: TrialRecord[];
  rank?: number;
  best: boolean;
  previousBest?: number;
}

export function trialResultHTML(
  result: { ticks: number; splits: number[] },
  saved: SavedRun,
  previousSplits?: number[],
  online = false,
  name = "",
) {
  const medal = medalFor(result.ticks);
  const latest = saved.rank === undefined ? undefined : saved.times[saved.rank];
  const rows = trialBoard(saved.times, latest);
  const verdict =
    saved.best && saved.previousBest !== undefined
      ? `New best, ${formatTrialTime(saved.previousBest - result.ticks)} faster than before.`
      : saved.best || !saved.times.length
        ? "Your first timed course."
        : `Your best is ${formatTrialTime(saved.times[0].ticks)}.`;
  const next = medal && medal.id !== "gold" ? trialMedals[trialMedals.indexOf(medal) - 1] : !medal ? trialMedals.at(-1) : undefined;
  const chase = next ? ` ${formatTrialTime(result.ticks - next.ticks)} off ${next.label.toLowerCase()}.` : "";
  const splits = result.splits
    .map((split, i) => {
      const leg = split - (result.splits[i - 1] ?? 0),
        before = previousSplits?.[i];
      const delta = before === undefined ? "" : `<b class="${split <= before ? "ahead" : "behind"}">${formatDelta(split - before)}</b>`;
      return `<tr><th scope="row">${i + 1}. ${escape(trainingStations[i].name)}</th><td>${formatTrialTime(leg)}</td><td>${formatTrialTime(split)}</td><td>${delta}</td></tr>`;
    })
    .join("");
  return `<div class="training-trial-result">
    <div class="training-medal reveal ${medal?.id ?? "none"}" role="img" aria-label="${medal ? medal.label : "No"} medal, ${formatTrialTime(result.ticks)}"><b>${medal ? medal.label.toUpperCase() : "NO MEDAL"}</b><span>${formatTrialTime(result.ticks)}</span></div>
    <p>${verdict}${chase}<br><small>${trialMedals.map((m) => `${m.label} ${formatTrialTime(m.ticks)}`).join(" · ")}</small></p>
    <details class="training-splits"><summary>Splits${previousSplits ? " against your previous best" : ""}</summary>
      <table><thead><tr><th>Station</th><th>Leg</th><th>Course</th><th>${previousSplits ? "vs best" : ""}</th></tr></thead><tbody>${splits}</tbody></table>
    </details>
    <div class="training-boards">
      <section><h2>This device</h2><ol class="training-board">${rows.map((r) => `<li class="${r.latest ? "latest" : ""}${r.dev ? " dev" : ""}"><span>${escape(r.label)}</span><b>${formatTrialTime(r.ticks)}</b></li>`).join("")}</ol></section>
      ${
        online
          ? `<section aria-live="polite"><h2>Leaderboard</h2>
        <form id="leaderboard-form" class="leaderboard-form"><label>Name on the board <input id="leaderboard-name" maxlength="16" minlength="3" required autocomplete="nickname" value="${escape(name)}"></label><button class="secondary" id="leaderboard-post">Post this time</button></form>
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
