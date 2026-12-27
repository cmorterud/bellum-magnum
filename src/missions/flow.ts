// How a mission moves from chapter to chapter and ends.
import type { Game } from "../simulation";
import type { Soldier } from "../sim-types";
import { off, placeAt, players, standing } from "./crew";
import type { MissionResume, MissionState } from "./types";

/** Seconds the last scene plays before the debrief. */
export const curtainSeconds = { won: 9, failed: 3.5 };

export function open(g: Game, m: MissionState, stage: string) {
  m.stage = stage;
  m.since = g.tick;
  g.emit({ type: "mission", phase: "stage", stage });
}
/** The party has come this far (MissionScript.steps): fail after this, and they start again from here. */
export function reached(g: Game, m: MissionState, step: string) {
  if (m.step === step) return;
  m.step = step;
  m.stepAt = g.tick;
}
/** What the next go starts from; nothing where it was won, or no step was reached. */
export const resumeOf = (m: MissionState | undefined): MissionResume | undefined =>
  m?.result === "failed" && m.step ? { step: m.step, seed: m.seed, spent: m.took ?? 0, goes: (m.before?.goes ?? 0) + 1 } : undefined;
export function finish(g: Game, m: MissionState, result: "won" | "failed", reason: string, seconds?: number) {
  if (m.result) return;
  seconds ??= (result === "won" && g.map.mission?.curtain) || curtainSeconds[result];
  m.result = result;
  m.reason = reason;
  m.since = g.tick;
  m.took = g.tick - m.began + (m.before?.spent ?? 0);
  m.curtain = g.tick + Math.round(seconds * 30);
  m.deadline = m.clock = undefined;
  for (const q of m.goals) q.open = false;
  g.emit({ type: "mission", phase: result, reason });
}

export const breath = {
  // What a finished job gives everyone still standing.
  heartens: 100,
  // Out of trouble this long, a man gets his wind back at this many hit points a second.
  after: 5 * 30,
  rate: 14,
};
// Everyone draws breath and shares out what there is; anyone lost is back beside a friend.
export function hearten(g: Game) {
  for (const p of players(g)) {
    if (off(p)) continue;
    if (p.hp <= 0) {
      const mate = players(g).find((q) => standing(q) && !off(q));
      if (!mate) continue;
      placeAt(g, p, { x: mate.x, y: mate.y, z: mate.z, yaw: mate.yaw });
      g.emit({ type: "mission", phase: "back", actor: p.id });
    } else if (!p.downed) {
      p.hp = Math.max(p.hp, breath.heartens);
      refill(p);
    }
  }
}
function refill(p: Soldier) {
  const fresh = p.inventory?.primary;
  p.grenades = Math.max(p.grenades, 2);
  if (fresh && p.equippedSlot !== "sidearm") p.reserve = Math.max(p.reserve, 60);
  else if (fresh) fresh.reserve = Math.max(fresh.reserve, 60);
}

/** Nobody has a medic aboard: a player left alone for a few seconds comes back to strength. */
export function recover(g: Game) {
  for (const p of players(g)) {
    if (!standing(p) || p.hp >= 100 || g.tick - (p.lastHit?.tick ?? -1000) < breath.after) continue;
    if (p.recentDamage?.some((w) => g.tick - w.tick < breath.after)) continue;
    p.hp = Math.min(100, p.hp + breath.rate / 30);
  }
}
