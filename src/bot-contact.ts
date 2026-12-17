// Contact drill: a bot that sees an enemy at range stops and fights there
// instead of carrying on to its post on the flag and shooting it out
// point-blank. A squad in contact bounds: one half holds and fires while the
// other half moves up to the next post, swapping every few seconds
// (src/squads.ts Squad.bound), so an attack still closes on the flag but the
// fight starts on the approach, not in a scrum on the objective.
//
// Holders get low: crouched, and on open ground flat on their bellies once
// the enemy is far. Lower bodies are harder to hit, which offsets the
// steadier aim of a soldier who stands still, so the battle is not made
// deadlier.
//
// Cheap by design: no rays, no route searches; a squad's living members are
// counted once a tick.
import { lmgBrace } from "./lmg-handling";
import { canLieDown } from "./crouch";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import type { Command } from "./command";
import { squadOf, squadRules, type Squad } from "./squads";

export const contactRules = {
  // Closer than this a fight is a close fight: bots keep their old footwork.
  close: 12,
  // Beyond this, a holder on open ground may go prone.
  proneFrom: 18,
  // At most this suppressed, a mover still goes; more pins him in place.
  moverSuppression: 0.5,
};

const openGround = (g: Game) => !!g.map.terrain && !g.map.fort && !g.map.sky;

// Each squad's living members, in roster order, once per tick.
const roster = new WeakMap<Squad, { tick: number; ids: number[] }>();
function livingIds(g: Game, s: Squad) {
  let r = roster.get(s);
  if (r?.tick === g.tick) return r.ids;
  const ids: number[] = [];
  for (const id of s.members) {
    const q = g.players[id]?.id === id ? g.players[id] : g.players.find((x) => x.id === id);
    if (q && q.hp > 0) ids.push(id);
  }
  roster.set(s, (r = { tick: g.tick, ids }));
  return ids;
}

/** Whether `p` is in the half of its squad that moves up this bound. */
export function boundMover(g: Game, p: Soldier) {
  const s = squadOf(g, p);
  const ids = s ? livingIds(g, s) : [];
  if (s && s.contact && ids.length >= 3) return ids.indexOf(p.id) % 2 === s.bound;
  // A lone bot, or a squad cut down to a pair: rush and hold in turn.
  return (Math.floor((g.tick + p.id * 29) / squadRules.boundTicks) + p.id) % 2 === 0;
}

/**
 * True when `p`, fighting an enemy `range` metres off, should hold where it
 * is rather than carry on toward its post or flag.
 */
export function holdsUnderContact(g: Game, p: Soldier, range: number) {
  if (range < contactRules.close || !Number.isFinite(range)) return false;
  // Firing-step stations, crews and riders keep their own orders; the fort's
  // galleries and an airship's decks are close quarters throughout.
  // Capture the flag runs on its own roles (src/ctf.ts).
  if (p.mountedGun !== undefined || p.tank !== undefined || g.map.fort || g.map.sky || g.ctf) return false;
  if (p.suppression > contactRules.moverSuppression) return true;
  // The few told off to take the flag are the assault: they go in under the
  // rest's fire rather than wait their turn, until the enemy is on the flag
  // too; then they win it by fire like the rest.
  if (p.villagePlan?.capture && !g.sectors[p.villagePlan.objective]?.contested) return false;
  return !boundMover(g, p);
}

/** A holder gets low; on open ground he lies flat when the enemy is far. */
export function holdStance(g: Game, p: Soldier, c: Command, range: number) {
  c.x = c.z = 0;
  c.sprint = false;
  c.crouch = true;
  if (
    openGround(g) && canLieDown(p) &&
    (range >= contactRules.proneFrom || p.prone || p.weapon === "machineGun")
  )
    c.prone = true;
  // A light machine gunner with a parapet or wall at chest height stands up
  // to it and rests the gun there (src/lmg-handling.ts).
  else if (p.weapon === "machineGun" && lmgBrace({ ...p, crouched: false, prone: false }, g.map) === "rested")
    c.crouch = false;
  p.mode = c.prone ? "Firing prone" : "Holding the line";
}

