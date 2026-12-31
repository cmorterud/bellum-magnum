// A bot keeps the stance he has taken for a moment.
//
// Each layer of a bot's decision asks for the stance that suits it, tick by
// tick, and where two of them took turns he went down and got up again as
// fast as a man can: 30 to 60 changes a minute on Verdun, Spring Offensive
// and Railhead (2026-12-31), half of them within a third of a second of the
// last. Whoever has got down now stays down a little, and whoever has got up
// stays up, unless something makes him: a hit, rounds cracking past, a shell,
// a grenade, a charge.
import { goingOver } from "./ai/wave";
import type { Command } from "./command";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";

export const steadyRules = {
  // Ticks he stays crouched, or flat, before he gets up of his own accord.
  crouched: 36,
  prone: 60,
  // Ticks on his feet before he gets down again unprompted, and before he lies down again.
  up: 36,
  upFromProne: 75,
  // Suppressed this much, he gets down at once.
  suppressed: 0.25,
};

// What a man drops everything for: here the order stands as it is.
const urgent = new Set([
  "Clear of a grenade",
  "Diving clear",
  "Escaping collapse",
  "Escape gas",
  "Evade artillery",
  "Taking cover",
  "Over the top",
  "Fixing bayonets",
  "Bayonet charge",
  "Rushing with bayonet",
  "Fighting into trench",
  "Close combat",
  "Melee",
  "Shaken by charge",
  "Falling back",
  "Stopping the bomb",
  "Sidestepping",
  "Swimming",
  "On the slide",
]);

type Level = 0 | 1 | 2;
const levelOf = (p: { crouch?: boolean; prone?: boolean }): Level => (p.prone ? 2 : p.crouch ? 1 : 0);
const held = new WeakMap<Soldier, { level: Level; since: number; flatUntil: number }>();

/** His order, with the stance he is in kept until he has been in it a moment. */
export function steadyStance(g: Game, p: Soldier, c: Command): Command {
  const now = levelOf({ crouch: p.crouched, prone: p.prone });
  let h = held.get(p);
  if (!h) held.set(p, (h = { level: now, since: -Infinity, flatUntil: -Infinity }));
  if (h.level !== now) {
    if (h.level === 2) h.flatUntil = g.tick;
    h.level = now;
    h.since = g.tick;
  }
  const want = levelOf(c);
  if (want === now || p.downed || p.tank !== undefined || p.mountedGun !== undefined || p.sidecar !== undefined) return c;
  if (c.mantle || c.melee || p.mantle || p.hop || p.fall || p.melee || p.charge || p.carrying || urgent.has(p.mode)) return c;
  const age = g.tick - h.since,
    r = steadyRules;
  // On the whistle the whole line is up and running.
  if (g.tactics && goingOver(g, p)) return c;
  if (want < now) {
    // Getting up. From flat he comes to his knees when he may, and on from there.
    if (age >= (now === 2 ? r.prone : r.crouched)) return c;
    c.crouch = true;
    c.prone = now === 2;
    c.sprint = false;
    return c;
  }
  // Getting down.
  const pressed =
    p.suppression > r.suppressed || (!!p.combatReaction && g.tick < p.combatReaction.braceUntil) || g.tick < (p.groundUntil ?? 0);
  if (pressed) return c;
  if (want === 2 && g.tick - h.flatUntil < r.upFromProne) c.prone = false;
  if (now === 0 && age < r.up && !p.reloadAt && !p.tending && !p.dressing) c.crouch = c.prone = false;
  return c;
}
