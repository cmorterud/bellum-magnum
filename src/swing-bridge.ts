import { closeSwing, type DestructionChange } from "./destruction";
import { dist, swingClosed } from "./map";
import type { Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import { swimming } from "./swimming";

// The road swing bridge at Nimy (src/village-map.ts). On 23 August 1914 the
// British swung it open along their bank; Private Oskar Niemeyer swam the
// canal under fire and worked the gear that closed it. In attack and defend
// it starts open: the attackers close it by holding its winch for a few
// seconds with no defender beside them, or by taking the bridgehead flag
// beside it. It never opens again, so routes change once (one navigation
// rebuild) rather than flickering.
export const swingRules = {
  // Metres from the winch at which a soldier works it.
  reach: 2.2,
  // Seconds of winding it takes to swing the span shut.
  seconds: 5,
  // A flag this close to the winch is the bridgehead: losing it loses the gear.
  bridgehead: 14,
  // Seconds the span takes to turn on screen once the gear has it.
  turnSeconds: 7,
  // Attackers on land this near the gear go and work it, one in `share`,
  // swimming over by the landing steps if they must.
  muster: 50,
  share: 3,
};

// Winding progress per span, in ticks.
const winding = new WeakMap<Game, Map<string, number>>();
export function swingWinding(g: Game, id: string) {
  return (winding.get(g)?.get(id) ?? 0) / (swingRules.seconds * 30);
}

export function advanceSwingBridges(g: Game): DestructionChange[] {
  const canal = g.map.canal,
    attacker = g.offensive?.attacker;
  if (!canal || !attacker) return [];
  const defender = attacker === "red" ? "blue" : "red";
  const changes: DestructionChange[] = [];
  for (const c of canal.crossings) {
    if (!c.swing || swingClosed(c, g.map)) continue;
    const winch = c.swing.winch,
      bank = g.map.terrain?.bankHeight ?? 0;
    const at = (team: string) =>
      g.players.some(
        (p) => p.hp > 0 && !p.downed && p.team === team && dist(p, winch) < swingRules.reach && Math.abs((p.y ?? bank) - bank) < 0.6,
      );
    let progress = winding.get(g)?.get(c.id) ?? 0;
    if (at(attacker) && !at(defender)) progress++;
    else if (!at(attacker)) progress = Math.max(0, progress - 1);
    if (!winding.has(g)) winding.set(g, new Map());
    winding.get(g)!.set(c.id, progress);
    const bridgehead = g.sectors.find((s) => dist(s, winch) < swingRules.bridgehead);
    const lost = !!bridgehead && bridgehead.owner !== defender;
    if (progress >= swingRules.seconds * 30 || lost) {
      const change = closeSwing(g.map, c.id, { x: winch.x, y: bank, z: winch.z });
      if (change) changes.push(change);
    }
  }
  return changes;
}

// Where an attacker bot goes to work the gear: beside the winch on its
// landward side, for one soldier in `share` within reach of it.
export function swingWinchGoal(g: Game, p: Soldier): Vec | undefined {
  const canal = g.map.canal;
  if (!canal || g.offensive?.attacker !== p.team || p.id % swingRules.share || swimming(g.map, p)) return undefined;
  for (const c of canal.crossings) {
    if (!c.swing || swingClosed(c, g.map)) continue;
    const w = c.swing.winch,
      side = Math.sign(w.x - c.x) || -1;
    if (dist(p, w) > swingRules.muster) continue;
    return { x: w.x + side * 1.3, z: w.z };
  }
  return undefined;
}
