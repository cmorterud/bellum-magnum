// A mission on the screen (src/missions/): what to do and how far along it is
// in the strip under the clock, a mark on each job, the prompt while it is
// done, and the page at the end. Strings only.
import { dist } from "../map";
import { bearingTo, edgePoint, offScreen, type Inset } from "../objective-markers";
import { goalInReach, canRise, missionRules } from "../missions/director";
import { clockText, levelNames, missionBriefs, missionRecords, recordMission, starsHTML, type Level } from "../missions/brief";
import type { MissionGoal } from "../missions/types";
import type { Event, Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { shownName } from "../soldier-names";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const bar = (share: number) => `<div class="bar"><i style="width:${Math.round(Math.min(1, share) * 100)}%"></i></div>`;
const left = (g: Game, tick: number) => Math.max(0, Math.ceil((tick - g.tick) / 30));

/** The clock in the middle of the header: what the players race, or how long they have been at it. */
export function missionClock(g: Game) {
  const m = g.mission!;
  if (m.took !== undefined) return clockText(m.took / 30);
  return clockText(m.deadline !== undefined ? left(g, m.deadline) : Math.max(0, g.tick - (m.began || g.tick)) / 30);
}

export function missionStrip(g: Game) {
  const m = g.mission!;
  const jobs = m.goals
    .filter((q) => !q.place && q.id !== "jump")
    .map((q) => {
      const state = q.until !== undefined ? "ticking" : q.done ? "done" : q.open ? "" : "shut";
      const note = q.until !== undefined ? `${left(g, q.until)}s` : q.done ? "✓" : "";
      return `<span class="mission-job ${state}">${escape(q.label)}${note ? ` <b>${note}</b>` : ""}</span>`;
    })
    .join("");
  const orders = m.result ? (m.result === "won" ? "MISSION COMPLETE" : "MISSION FAILED") : m.orders;
  const racing =
    m.deadline !== undefined && m.clock
      ? `<b class="mission-clock${left(g, m.deadline) <= 20 ? " urgent" : ""}">${escape(m.clock)}</b>`
      : "";
  // How near the watch is to finding them, by the surest man's doubt.
  const doubt = Math.max(0, ...(m.wary ?? []).map(([, d]) => d));
  const watch =
    m.wary && !m.result
      ? m.tally.alarm !== undefined
        ? `<b class="mission-clock urgent">ALARM RAISED</b>`
        : `<b class="mission-watch${doubt >= 1 ? " sure" : doubt > 0.12 ? " wary" : ""}">${doubt >= 1 ? "SEEN" : doubt > 0.12 ? "SOMEONE IS LISTENING" : "UNSEEN"}</b>`
      : "";
  const leaks = m.tally.leaks ? `<b class="mission-leaks">${m.tally.leaks} ${m.tally.leaks === 1 ? "LEAK" : "LEAKS"}</b>` : "";
  return `<div class="mission-strip"><p>${escape(orders)}</p>${m.reason ? `<small>${escape(m.reason)}</small>` : ""}<div>${jobs}${racing}${leaks}${watch}</div></div>`;
}

const inset: Inset = { top: 200, right: 70, bottom: 200, left: 70 };
/** A mark on every open job, pinned to the edge of the screen when it is out of view. */
export function missionLabels(
  g: Game,
  p: Soldier,
  project: (v: { x: number; y: number; z: number }) => { x: number; y: number; z: number },
  eye: { x: number; z: number },
  forward: { x: number; z: number },
  width: number,
  height: number,
) {
  const m = g.mission!;
  if (m.result || p.chute !== undefined) return "";
  // A sentry growing doubtful has it over his head, fuller as he grows surer.
  const doubts = (m.wary ?? []).map(([id, doubt]) => {
    const man = g.players[id],
      v = project({ x: man.x, y: man.y + 2.15, z: man.z });
    if (offScreen(v, width, height, { top: 60, right: 20, bottom: 60, left: 20 })) return "";
    return `<div class="wary${doubt >= 1 ? " sure" : ""}" style="left:${v.x.toFixed(0)}px;top:${v.y.toFixed(0)}px;--doubt:${Math.round(doubt * 100)}%"><b>${doubt >= 1 ? "!" : "?"}</b></div>`;
  });
  // Jobs down one passage line up on the screen: only the nearest shows, and the strip names the rest.
  const taken: { x: number; y: number }[] = [];
  const mark = (q: MissionGoal, n: number) => {
    const v = project({ x: q.x, y: q.y + 1.7, z: q.z });
    const edge = offScreen(v, width, height, inset) ? edgePoint(bearingTo(eye, forward, q), width, height, inset) : undefined;
    const at = edge ?? v,
      up = q.y - p.y;
    if (taken.some((o) => Math.abs(o.x - at.x) < 120 && Math.abs(o.y - at.y) < 56)) return "";
    taken.push(at);
    const ticking = q.until !== undefined;
    const verb = ticking ? "GUARD" : (q.mark ?? "GO");
    const level = up > 2 ? " ▲" : up < -2 ? " ▼" : "";
    return `<div class="objective active mission${ticking ? " contested" : ""}${edge ? " edge" : ""}" aria-label="${escape(q.label)}" style="left:${at.x.toFixed(0)}px;top:${at.y.toFixed(0)}px${edge ? `;--bearing:${edge.angle.toFixed(3)}rad` : ""}">${edge ? '<i class="pointer"></i>' : ""}<b class="verb">${q.pull ? "THEY ARE AT IT" : verb}</b><span class="pin">${ticking ? left(g, q.until!) : n}</span><small>${escape(q.label)} · ${Math.round(dist(p, q))}m${level}</small></div>`;
  };
  // One charge ticking takes all their attention; the rest wait.
  const ticking = m.goals.some((q) => q.until !== undefined);
  const marks = m.goals
    .map((q, i) => ({ q, n: i + 1 }))
    .filter(({ q }) => (q.open && !q.done && !ticking) || q.until !== undefined)
    .sort((a, b) => dist(p, a.q) - dist(p, b.q))
    .map(({ q, n }) => mark(q, n));
  return [...marks, ...doubts].join("");
}

/** What Interact would do here, or is doing. */
export function missionPrompt(g: Game, p: Soldier, key: string): string {
  const m = g.mission!;
  if (m.result) return "";
  if (p.chute !== undefined) return "<small>YOU ARE AWAY</small>";
  if (p.hp <= 0)
    return `<h2>YOU ARE OUT OF IT</h2><p>${m.goals.some((q) => q.open && !q.done && q.id !== "jump") ? "Back beside a friend when the next job is done" : "Your friends go on without you"}</p>`;
  if (p.downed && canRise(g, p)) {
    const held = m.rising[p.id] ?? 0;
    return `<h2 class="downed-title">WOUNDED</h2><p>Bleeding out in ${left(g, p.downed.bleedUntil)}s</p><small><b>HOLD ${key} · GET BACK UP</b> · ${m.winds === 1 ? "THE LAST TIME YOU CAN" : `${m.winds} LEFT`}</small>${held ? bar(held / missionRules.riseTicks) : ""}`;
  }
  if (p.downed) return "";
  const goal = goalInReach(g, p);
  if (!goal) return "";
  return `<small><b>HOLD ${key} · ${escape(goal.verb)}</b> · ${escape(goal.label.toUpperCase())}</small>${goal.progress ? bar(goal.progress / goal.ticks) : ""}`;
}

/** A line across the screen when something changes, and whether it is good news. */
export function missionNotice(g: Game, e: Event): { text: string; good: boolean } | undefined {
  if (e.type !== "mission") return undefined;
  const name = (id: number) => (id === g.localPlayerId ? "YOU" : shownName(g, g.players[id]).toUpperCase());
  if (e.phase === "goal") {
    const said = g.mission?.goals.find((q) => q.id === e.goal)?.said;
    return said ? { text: said, good: true } : undefined;
  }
  if (e.phase === "spotted") return { text: "A SENTRY HAS SEEN YOU · STOP HIM", good: false };
  if (e.phase === "alarm") return { text: "THE ALARM IS UP", good: false };
  if (e.phase === "caught") return { text: `CLOCKWORK CAUGHT · ${e.label.toUpperCase()}`, good: true };
  if (e.phase === "lost") return { text: `THEY PULLED THE CHARGE · ${e.label.toUpperCase()}`, good: false };
  if (e.phase === "stage" && e.stage === "burning") return { text: "SHE IS ALIGHT · GET OFF HER", good: false };
  if (e.phase === "away") return { text: `${name(e.actor)} ${e.actor === g.localPlayerId ? "ARE" : "IS"} AWAY`, good: true };
  if (e.phase === "back") return { text: `${name(e.actor)} ${e.actor === g.localPlayerId ? "ARE" : "IS"} BACK`, good: true };
  return undefined;
}

/** The end of it: the time, the star, and what stands in the record. Writes a win down, so call it once. */
export function missionReturn(g: Game) {
  const m = g.mission!,
    brief = missionBriefs[m.id],
    level = g.botSettings.difficulty as Level,
    seconds = (m.took ?? 0) / 30;
  const won = m.result === "won";
  const said = won ? recordMission(m.id, level, seconds) : undefined;
  const news = !won
    ? "Everything starts afresh when you go again."
    : said!.star
      ? `${levelNames[level]} star earned.`
      : said!.best
        ? `Your best time at ${levelNames[level]}, ${Math.max(1, Math.round(said!.before! - seconds))} seconds off the old one.`
        : `Your best at ${levelNames[level]} is still ${clockText(said!.before!)}.`;
  return {
    title: won ? "Mission complete" : "Mission failed",
    subtitle: `${brief.name} · ${levelNames[level]} · ${clockText(seconds)}${m.reason ? ` · ${escape(m.reason)}` : ""}`,
    html: `<section class="mission-return" aria-label="Mission record">${starsHTML(missionRecords()[m.id], won ? level : undefined)}<p>${news}${won ? ` ${brief.won}` : ""}</p></section>`,
  };
}
