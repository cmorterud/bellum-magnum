// The boot. With an enemy at arm's length in front of him a player's jump key
// kicks instead: little harm in it, but it throws the man back two metres and
// off his balance, off a firing step, over the lip of a trench or down a
// stair. A slide that runs into a man does the same to him.
//
// Being thrown (Soldier.shove) is walked by the shared stride, so a co-op
// page can fly its own soldier through it (src/movement.ts).
import { cancelMelee, enemyWithin, meleeReady } from "./melee";
import { dismount } from "./emplacements";
import { armoured } from "./iron-rules";
import { dist } from "./map";
import { shoveRules } from "./shove";
import type { Game } from "./simulation";
import type { Kick, Soldier } from "./sim-types";

export const kickRules = {
  reach: 1.65,
  halfAngle: 0.6,
  damage: 15,
  windup: 5,
  duration: 16,
  rest: 20,
  // Thrown up at this speed (how far back is shoveRules, src/shove.ts).
  lift: 2.4,
  // How long before he can strike, jump or shoot again.
  stagger: 26,
  // A slide meets a man this near.
  slide: 1.05,
  slideDamage: 10,
};

/** Who a kick now would find: the HUD's prompt and the page's jump key ask this. */
export function kickTarget(g: Game, p: Soldier) {
  if (!meleeReady(g, p) || p.kick || p.crouched || p.dash || p.downed || p.unarmed || p.mountedGun !== undefined || p.tank !== undefined)
    return undefined;
  return enemyWithin(g, p, kickRules.reach, kickRules.halfAngle);
}

export function startKick(g: Game, p: Soldier) {
  if (!kickTarget(g, p)) return;
  p.kick = { startTick: g.tick, struck: false };
  p.nextMelee = g.tick + kickRules.duration + kickRules.rest;
  p.protectedUntil = 0;
  g.emit({ type: "kick", phase: "start", actor: p.id, target: null, at: { x: p.x, y: p.y, z: p.z } });
}

function knock(g: Game, p: Soldier, q: Soldier, damage: number) {
  const d = dist(p, q) || 1,
    along = { x: (q.x - p.x) / d, z: (q.z - p.z) / d };
  g.emit({ type: "kick", phase: "strike", actor: p.id, target: q.id, at: { x: q.x, y: q.y + 0.9, z: q.z } });
  g.damage(q, damage, p.id, p.team, { kind: "melee", weapon: "Boot", from: g.attackOrigin(p.id) });
  if (q.hp <= 0 || q.downed) return;
  cancelMelee(g, q);
  q.staggerAt = g.tick;
  // A man in steel plate only rocks on his heels.
  q.staggerUntil = Math.max(q.staggerUntil, g.tick + (armoured(q) ? 10 : kickRules.stagger));
  if (armoured(q) || q.tank !== undefined || q.sidecar !== undefined) return;
  // Off a mounted gun, too.
  dismount(g, q);
  q.mantle = null;
  q.dash = undefined;
  q.fall = null;
  q.shove = { ...along, startTick: g.tick };
  if (!q.prone) q.hop = { startTick: g.tick, height: 0, velocity: kickRules.lift, originY: q.y };
}

export function advanceKicks(g: Game) {
  for (const p of g.players) {
    if (p.shove && (p.hp <= 0 || g.tick >= p.shove.startTick + shoveRules.ticks)) p.shove = undefined;
    const k = p.kick;
    if (k) {
      if (p.hp <= 0 || p.downed || g.tick < p.staggerUntil || g.tick >= k.startTick + kickRules.duration) p.kick = undefined;
      else if (!k.struck && g.tick >= k.startTick + kickRules.windup) {
        // Replaced, never changed in place: a page draws from the snapshot's copy.
        p.kick = { ...k, struck: true } satisfies Kick;
        const q = enemyWithin(g, p, kickRules.reach + 0.2, kickRules.halfAngle);
        if (q) knock(g, p, q, kickRules.damage);
      }
    }
    if (p.dash?.kind === "slide")
      for (const q of g.players)
        if (
          q.team !== p.team &&
          q.hp > 0 &&
          !q.downed &&
          !q.shove &&
          g.tick >= q.protectedUntil &&
          Math.abs(q.y - p.y) < 0.6 &&
          dist(p, q) < kickRules.slide &&
          (q.x - p.x) * p.dash.x + (q.z - p.z) * p.dash.z > 0
        )
          knock(g, p, q, kickRules.slideDamage);
  }
}
