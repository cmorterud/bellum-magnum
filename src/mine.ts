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
import type { ExplosionProfile } from "./destruction";
import { openMineTile } from "./ground-tiles";
import { evadeGround } from "./clear-ground";
import type { Command } from "./command";
import { damageEmplacements } from "./emplacements";
import { explosionOnTanks } from "./tanks";
import { concuss } from "./shell-shock";
import { recordHit } from "./hit-reaction";
import { burstRadius } from "./night";
import { wakeWeaponDrops } from "./weapon-drops";
import { dist, groundHeight, type MapDefinition } from "./map";
import { layLow } from "./lay-pieces";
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
  // Metres a tick the blast goes out through a wood.
  fells: 0.8,
  ticksPerTile: 2, // 8 m patches of the crater open one at a time; the routes round each are redone too
  // Bots start clearing the ground above it this long before, and won't walk onto it.
  clearing: 14 * 30,
  clearance: 5,
};
// A mine that waits to be fired.
const unfired = 1e9;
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
  return {
    x: plan.x,
    z: plan.z,
    at: plan.seconds === undefined ? unfired : (g.offensive?.zeroHour?.at ?? 0) + plan.seconds * 30,
    opened: 0,
  };
}

const middle = (g: Game, m: Vec): V3 => ({ x: m.x, y: groundHeight(m.x, m.z, g.map), z: m.z });

export function advanceMine(g: Game) {
  const m = g.mine;
  if (!m || g.tick < m.at - mineRules.warning) return;
  if (g.tick === m.at - mineRules.warning) g.emit({ type: "mine", phase: "warning", at: middle(g, m), blowAt: m.at });
  if (g.tick < m.at) return;
  if (g.tick === m.at) blow(g, m);
  const tiles = mineTiles(g.map, m);
  fellWood(g, m);
  if (m.opened >= tiles.length || (g.tick - m.at) % mineRules.ticksPerTile) return;
  const first = m.opened === 0,
    change = openMineTile(g.map, tiles[m.opened++], { x: m.x, y: mineShape.floor, z: m.z }, first);
  if (change) g.applyDestruction(-1, change);
}

/** Fires it so many ticks from now, or leaves it waiting again. */
export function setMine(g: Pick<Game, "mine" | "tick">, ticks?: number) {
  if (g.mine) g.mine.at = ticks === undefined ? unfired : Math.floor(g.tick) + ticks;
}

function blow(g: Game, m: MineState) {
  const at = middle(g, m),
    lethal = mineLethal(g.map),
    by = g.moment?.by ?? -1,
    team = g.moment?.team ?? g.offensive?.attacker ?? null,
    weapon = g.moment ? g.map.moment!.words.weapon : mineWeapon,
    hits: { target: number; damage: number }[] = [];
  // Seen from above the ground, where the column stands: a trench or a bank hides a man from it.
  const eye = { ...at, y: at.y + 6 };
  for (const p of g.players) {
    if (p.hp <= 0 || p.aloft || g.tick < p.protectedUntil) continue;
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
    // His own side's dead are nobody's credit.
    g.damage(p, amount, p.team === team ? -1 : by, team, { kind: "artillery", weapon, from: { ...at } });
    if (p.hp > 0 && p.hp < before) recordHit(p, g.tick, "blast", at, { x: p.x, y: p.y + 1, z: p.z }, near);
  }
  if (g.map.night) g.bursts.push({ x: at.x, z: at.z, tick: g.tick, radius: burstRadius(60) });
  damageEmplacements(g, eye, lethal + 6, 5000);
  explosionOnTanks(g, at, -1, null, tankProfile(lethal));
  wakeWeaponDrops(g, at, lethal + 8, 9);
  g.emit({ type: "mine", phase: "blow", at, radius: lethal, hits });
}
// The blast goes out through the wood, and lays it down away from itself a ring of trees at a time.
const woods = new WeakMap<MapDefinition, { id: string; d: number }[]>();
function fellWood(g: Game, m: MineState) {
  const fall = g.map.moment?.fall,
    far = fall?.kind === "mine" ? fall.fells : undefined,
    since = g.tick - m.at;
  if (!far) return;
  const from = mineLethal(g.map) + since * mineRules.fells;
  if (from > far) return;
  let trees = woods.get(g.map);
  if (!trees)
    woods.set(
      g.map,
      (trees = Object.values(g.map.destruction!.objects)
        .filter((o) => o.original.kind === "tree")
        .map((o) => ({ id: o.id, d: dist(o.original, m) }))),
    );
  const ids = trees
    .filter((t) => t.d >= from && t.d < Math.min(far, from + mineRules.fells) && g.map.destruction!.objects[t.id].stage < 2)
    .map((t) => t.id);
  if (ids.length) g.applyDestruction(-1, layLow(g.map, ids, { x: m.x, y: mineShape.floor, z: m.z }));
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

/** Bots over the mine run for the nearest ground clear of it, and won't walk onto it until it has gone up. */
export function evadeMine(g: Game, p: Soldier): Command | null {
  const m = g.mine;
  if (!m) return null;
  return evadeGround(g, p, { at: m.at, clearing: mineRules.clearing, nearest: () => m, radius: mineLethal(g.map) + mineRules.clearance });
}
