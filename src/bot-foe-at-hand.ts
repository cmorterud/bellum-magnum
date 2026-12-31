// An enemy a few steps away comes before everything else.
//
// A bot kneeling to a wounded comrade, or walking to one, took no notice of
// an enemy standing over them both, and one in a fight let his attention
// wander every few seconds with the enemy at arm's length.
import { canNotice } from "./awareness";
import { dueOn } from "./ai/scheduler";
import { exposedAimHeight, rifleHeight } from "./combat-rules";
import { targetable } from "./downed";
import { dist } from "./map";
import { justBack } from "./safe-spawn";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { smokeBlocks } from "./smoke";

export const atHandRules = {
  // An enemy this near stops him helping a comrade.
  near: 11,
  // This near he keeps his eyes on him; on Easy a man's mind still wanders.
  attentive: 14,
  // Looked for this often, and remembered this long.
  every: 5,
  keeps: 24,
};

const last = new WeakMap<Soldier, number>();

/** Whether an enemy he can see stands within a few steps of him. */
export function foeAtHand(g: Game, p: Soldier): boolean {
  if (p.carrying || p.melee || p.unarmed) return false;
  if (dueOn(g.tick, p.id, atHandRules.every)) {
    const R = atHandRules.near;
    for (const q of g.players) {
      if (q.team === p.team || Math.abs(q.x - p.x) > R || Math.abs(q.z - p.z) > R || Math.abs(q.y - p.y) > 2.5) continue;
      if (!targetable(g, q) || q.downed || q.tank !== undefined || justBack(g, q) || dist(p, q) > R || !canNotice(g, p, q)) continue;
      const from = { x: p.x, y: p.y + rifleHeight(g.map, p), z: p.z },
        to = { x: q.x, y: q.y + exposedAimHeight(g.map, q), z: q.z };
      if (smokeBlocks(g, from, to) || g.collision.ray(from, to) < 0.99) continue;
      last.set(p, g.tick);
      break;
    }
  }
  return g.tick - (last.get(p) ?? -Infinity) < atHandRules.keeps;
}

/** Whether the man he is fighting is too near for his mind to wander. */
export function attentive(g: Game, p: Soldier): boolean {
  // With nothing left to fire he has to get up to him.
  if (g.settingsOf(p.team).difficulty === "recruit" || p.ammo + p.reserve <= 0) return false;
  const q = g.players[p.target];
  return !!q && q.hp > 0 && p.awareness.visible && dist(p, q) < atHandRules.attentive;
}
