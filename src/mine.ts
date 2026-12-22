// The mine under Ypres: tunnellers have dug beneath no man's land, and partway
// through the match it goes up. Everyone is told twenty seconds before, the
// ground trembles, and then the earth between the lines is a crater forty
// metres across, lip to skirt, that both sides fight over for the rest of the
// match (MapDefinition.mine says where and when).
//
// Whoever is still on the ground above it dies, whichever side he is on; a
// man further out is thrown down and shaken. The crater (src/mine-shape.ts)
// opens a patch every other tick from the middle outward, behind the column
// of earth: dug in one tick it would stall the battle.
import { pathfind } from "./navigation";
import { openMineTile, type ExplosionProfile } from "./destruction";
import { idle, type Command } from "./command";
import { damageEmplacements } from "./emplacements";
import { explosionOnTanks } from "./tanks";
import { concuss } from "./shell-shock";
import { recordHit } from "./hit-reaction";
import { burstRadius } from "./night";
import { wakeWeaponDrops } from "./weapon-drops";
import { evadePlanRules, evadeWork } from "./artillery";
import { beyondPlayArea, blocked, dist, groundHeight, type MapDefinition } from "./map";
import { mineRim, mineShape, mineTiles } from "./mine-shape";
import type { V3, Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

export const mineRules = {
  // Everyone hears of it this long before.
  warning: 20 * 30,
  // The ground trembles harder and harder over the last of it.
  tremble: 6 * 30,
  // Past the crater's lip a man in the open is still hurt out to `reach`.
  reach: 14,
  damage: 80,
  // Earth between him and the blast takes most of it.
  sheltered: 0.3,
  // And shaken out to here.
  shake: 60,
  // Patches of ground opened each tick.
  ticksPerTile: 2, // 8 m patches of the crater open one at a time; the routes round each are redone too
  // Bots start clearing the ground above it this long before, and won't walk onto it.
  clearing: 14 * 30,
  clearance: 5,
};
export const mineWeapon = "Mine";

export interface MineState extends Vec {
  /** The tick it goes up. */
  at: number;
  /** Patches of its crater opened so far. */
  opened: number;
}
export type MineEvent =
  | { type: "mine"; phase: "warning"; at: V3; blowAt: number }
  | { type: "mine"; phase: "blow"; at: V3; radius: number; hits: { target: number; damage: number }[] };

/** Inside this everything dies. */
export const mineLethal = (map: MapDefinition) => mineRim(map) + mineShape.crest;

export function createMine(g: Pick<Game, "map" | "offensive">): MineState | undefined {
  const plan = g.map.mine;
  if (!plan || g.map.hold || g.map.mission) return undefined;
  return { x: plan.x, z: plan.z, at: (g.offensive?.zeroHour?.at ?? 0) + plan.seconds * 30, opened: 0 };
}

const middle = (g: Game, m: Vec): V3 => ({ x: m.x, y: groundHeight(m.x, m.z, g.map), z: m.z });

export function advanceMine(g: Game) {
  const m = g.mine;
  if (!m || g.tick < m.at - mineRules.warning) return;
  if (g.tick === m.at - mineRules.warning) g.emit({ type: "mine", phase: "warning", at: middle(g, m), blowAt: m.at });
  if (g.tick < m.at) return;
  if (g.tick === m.at) blow(g, m);
  const tiles = mineTiles(g.map, m);
  if (m.opened >= tiles.length || (g.tick - m.at) % mineRules.ticksPerTile) return;
  const first = m.opened === 0,
    change = openMineTile(g.map, tiles[m.opened++], { x: m.x, y: mineShape.floor, z: m.z }, first);
  if (change) g.applyDestruction(-1, change);
}

function blow(g: Game, m: MineState) {
  const at = middle(g, m),
    lethal = mineLethal(g.map),
    team = g.offensive?.attacker ?? null,
    hits: { target: number; damage: number }[] = [];
  // Seen from above the ground, where the column stands: a trench or a bank hides a man from it.
  const eye = { ...at, y: at.y + 6 };
  for (const p of g.players) {
    if (p.hp <= 0 || g.tick < p.protectedUntil) continue;
    const d = dist(p, m);
    if (d >= mineRules.shake) continue;
    const inside = d < lethal,
      sheltered = !inside && g.collision.ray(eye, { x: p.x, y: p.y + 1, z: p.z }) < 0.98;
    if (!inside) concuss(g, p, (1 - (d - lethal) / (mineRules.shake - lethal)) ** 1.2, sheltered);
    if (p.tank !== undefined) continue;
    const near = 1 - (d - lethal) / mineRules.reach;
    const amount = inside ? 1000 : Math.ceil(mineRules.damage * near * (sheltered ? mineRules.sheltered : 1));
    if (amount <= 0) continue;
    hits.push({ target: p.id, damage: amount });
    const before = p.hp;
    g.damage(p, amount, -1, team, { kind: "artillery", weapon: mineWeapon, from: { ...at } });
    if (p.hp > 0 && p.hp < before) recordHit(p, g.tick, "blast", at, { x: p.x, y: p.y + 1, z: p.z }, near);
  }
  if (g.map.night) g.bursts.push({ x: at.x, z: at.z, tick: g.tick, radius: burstRadius(60) });
  damageEmplacements(g, eye, lethal + 6, 5000);
  explosionOnTanks(g, at, -1, null, tankProfile(lethal));
  wakeWeaponDrops(g, at, lethal + 8, 9);
  g.emit({ type: "mine", phase: "blow", at, radius: lethal, hits });
}
const tankProfile = (lethal: number): ExplosionProfile => ({
  kind: "artillery-mine",
  radius: lethal,
  damage: 0,
  structuralRadius: lethal + 4,
  structuralDamage: 20_000,
  craterRadius: 0,
  craterDepth: 0,
  terrainReach: 0,
});

// Bots over the mine run for the nearest ground clear of it, their own side's
// first; the rest won't walk onto it until it has gone up.
const routes = new WeakMap<Soldier, { mine: number; path: Vec[]; next: number }>();
export function evadeMine(g: Game, p: Soldier): Command | null {
  const m = g.mine;
  if (!m || g.tick >= m.at + 30 || g.tick < m.at - mineRules.clearing || p.tank !== undefined || p.downed) return null;
  const zone = mineLethal(g.map) + mineRules.clearance,
    away = dist(p, m);
  if (away >= zone) {
    // On his way onto it: wait at the edge.
    if (g.tick >= m.at || away > zone + 6 || !p.path.some((v, i) => i < 3 && dist(v, m) < zone)) return null;
    return { ...idle(), yaw: Math.atan2(m.x - p.x, -(m.z - p.z)), pitch: p.pitch, crouch: true };
  }
  if (g.tick >= m.at) return null;
  let route = routes.get(p);
  if (!route || route.mine !== m.at) routes.set(p, (route = { mine: m.at, path: [], next: g.tick + (p.id % 10) }));
  if (!route.path.length && g.tick >= route.next && g.scheduler.used(g.tick, "evade") < evadePlanRules.unitsPerTick) {
    route.next = g.tick + 20;
    const home = g.map.spawn[p.team],
      out = Math.atan2(p.z - m.z, p.x - m.x),
      back = Math.sign(home.x - m.x) || 1;
    const spots = [0, 0.5, -0.5, 1, -1, 1.6, -1.6]
      .map((turn) => ({ x: m.x + Math.cos(out + turn) * (zone + 2), z: m.z + Math.sin(out + turn) * (zone + 2) }))
      .filter((v) => beyondPlayArea(v.x, v.z, g.map) < -1.5 && !blocked(v.x, v.z, 0.6, g.map))
      // Six metres further to run is worth not coming out on the enemy's side.
      .sort((a, b) => dist(p, a) - (a.x - m.x) * back * 0.15 - (dist(p, b) - (b.x - m.x) * back * 0.15));
    const before = evadeWork();
    for (const spot of spots.slice(0, 2)) {
      route.path = pathfind(p, spot, g.map, true, undefined, dist(p, spot) * evadePlanRules.detour + 10);
      if (route.path.length) break;
    }
    g.scheduler.charge(g.tick, "evade", evadeWork() - before);
  }
  while (route.path.length && dist(p, route.path[0]) < 0.5) route.path.shift();
  // No way found yet: straight out.
  const to = route.path[0] ?? { x: p.x + (p.x - m.x), z: p.z + (p.z - m.z) },
    d = Math.max(0.7, dist(p, to)),
    c = idle();
  c.x = (to.x - p.x) / d;
  c.z = (to.z - p.z) / d;
  c.yaw = Math.atan2(c.x, -c.z);
  c.sprint = true;
  return c;
}
