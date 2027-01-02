// Last Trench on the screen: the strip under the time, the calls as a rush
// begins and a line falls, and how the run is told when it is over. Strings
// only, so that it reads the battle without touching the page.
import { hordeRules, hordeTicks, saidTime, type HordeState } from "./plan";
import type { Event } from "../sim-types";
import type { Game } from "../simulation";

const clock = (ticks: number) => {
  const s = Math.max(0, Math.floor(ticks / 30));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/** His own dead on the left, the time held, and how many are coming on the right. */
export function hordeFigures(g: Game) {
  const h = g.horde!;
  return { ours: g.localPlayer.kills, theirs: h.up, clock: clock(hordeTicks(h, g.tick)) };
}

const lineOf = (g: Game, i: number) => (g.map.horde!.lines[i]?.name ?? "").toUpperCase();

/** Which rush it is, and how the line stands. */
export function hordeStrip(g: Game): string {
  const h = g.horde!,
    lines = g.map.horde!.lines,
    left = Math.max(0, Math.ceil(((h.until || g.tick + hordeRules.firstQuiet) - g.tick) / 30)),
    sub = h.phase === "rush" ? (left ? `EASES IN ${left} S` : "THE LAST OF THEM") : `NEXT RUSH IN ${left} S`,
    spent = lines.map((_, i) => `<i class="${i < h.line ? "lost" : i === h.line ? "now" : ""}"></i>`).join(""),
    state = h.press > 0.45 ? " giving" : "",
    bar = `<div class="bar horde-press"><i class="redbar" style="width:${Math.round(h.press * 100)}%"></i></div>`;
  return `<span class="mode-tag horde-tag ${h.phase}">${h.phase === "rush" ? `RUSH ${h.rush}` : "QUIET"}<small>${sub}</small></span><span class="mode-tag hold-lines horde-line${state}">${h.press > 0.45 ? "THEY'RE IN THE TRENCH" : lineOf(g, h.line)}<small>${spent}</small>${bar}</span>`;
}

export interface HordeNotice {
  text: string;
  ms: number;
  urgent: boolean;
}
export function hordeNotice(g: Game, e: Event): HordeNotice | undefined {
  const plan = g.map.horde;
  if (e.type !== "horde" || !plan) return undefined;
  if (e.phase === "rush") return { text: `RUSH ${e.rush} · HERE THEY COME`, ms: 4000, urgent: true };
  if (e.phase === "quiet")
    return { text: e.rush > 1 ? "FEWER OF THEM NOW · BUILD AND STAND BY" : "THEY ARE OUT THERE · BUILD COVER", ms: 5000, urgent: false };
  if (e.phase === "fallBack") {
    const last = e.line === plan.lines.length - 1;
    return {
      text: `${lineOf(g, e.line - 1)} IS LOST · RUN TO ${last ? `${lineOf(g, e.line)}, THE LAST LINE` : `THE ${lineOf(g, e.line)}`}`,
      ms: 7000,
      urgent: true,
    };
  }
  return undefined;
}

/** The end of a run: how long it lasted, large, against the longest before it. */
export function hordeReport(g: Game, was: { before: number; record: boolean }): string {
  const h = g.horde as HordeState,
    lines = g.map.horde!.lines,
    lost = h.line,
    best = was.record
      ? was.before
        ? `Your longest yet. It was ${saidTime(was.before)}.`
        : "Your first time to beat."
      : `Your longest is ${saidTime(was.before)}.`,
    stood = lost ? `You were driven back to ${lines[lost].name}` : "You never gave up the front trench";
  return `<section class="hold-report${was.record ? " record" : ""}" aria-label="Time held"><b>${clock(hordeTicks(h, g.tick))}</b><div><small>TIME HELD</small><strong>${best}</strong><p>${stood}, in rush ${h.rush}. You put down ${g.localPlayer.kills} of the ${h.felled} who fell.</p></div></section>`;
}
