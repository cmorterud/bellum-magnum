// What a soldier's weapons do to the horde (src/horde/crowd.ts): rounds, which
// go on through the first they meet, blasts, and blades. Everything here is
// called from where those weapons are fired (src/sim/), and does nothing where
// there is no horde.
import { hitRadius } from "../crouch";
import { raySphere, type V3 } from "../engine/vec";
import type { Projectile, Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { damageAt, type HitZone } from "../weapon-stats";
import { earnValour } from "../valour";
import { equippedStats } from "../weapons";
import { crowdRules, dead } from "./crowd";
import type { FellBy } from "./plan";
import { remembered } from "./remember";

export const hitRules = {
  // A round goes through so many, and has this much left after each.
  through: 3,
  keeps: 0.7,
  // A bot's round does no less to them than a player's.
  // A blast throws those within its reach; one just outside is knocked down for so long.
  blast: 1.35,
  reels: 24,
};

const middles = [0.6, 1.1, 1.6];
const wide = hitRadius({});

type Spot = { x: number; y: number; z: number; yaw: number; low: boolean };
/** How far along from `from` to `to` a line meets him, and at what height above his feet; 2 where it passes him by. */
function meets(from: V3, to: V3, s: Spot) {
  let t = 2;
  if (s.low) t = Math.min(t, raySphere(from, to, { x: s.x + Math.sin(s.yaw) * 0.3, y: s.y + 0.28, z: s.z - Math.cos(s.yaw) * 0.3 }, 0.36));
  else for (const up of middles) t = Math.min(t, raySphere(from, to, { x: s.x, y: s.y + up, z: s.z }, wide));
  return t < 1 ? t : 2;
}

/** Everybody a line meets, nearest first, as the shooter's screen had them `rewind` ticks ago. */
function along(g: Game, from: V3, to: V3, rewind: number, until = 1): { i: number; t: number; s: Spot }[] {
  const c = g.crowd;
  if (!c) return [];
  const dx = to.x - from.x,
    dz = to.z - from.z,
    long = dx * dx + dz * dz || 1e-9,
    then = rewind ? remembered(g, g.tick - rewind) : undefined,
    met: { i: number; t: number; s: Spot }[] = [];
  for (let i = 0; i < c.top; i++) {
    if (!c.state[i]) continue;
    let x = c.x[i],
      y = c.y[i],
      z = c.z[i];
    if (then && then.who[i] === c.who[i]) {
      x = then.at[i * 3];
      y = then.at[i * 3 + 1];
      z = then.at[i * 3 + 2];
    }
    // Most are nowhere near the line.
    const k = Math.max(0, Math.min(1, ((x - from.x) * dx + (z - from.z) * dz) / long));
    if ((from.x + dx * k - x) ** 2 + (from.z + dz * k - z) ** 2 > 0.6) continue;
    const s = { x, y, z, yaw: c.yaw[i], low: c.state[i] === dead.crawl },
      t = meets(from, to, s);
    if (t < until) met.push({ i, t, s });
  }
  return met.sort((a, b) => a.t - b.t);
}

/** How far along a line the first of them stands, for a man's sights; 1 where none does. */
export const sightsOnHorde = (g: Game, from: V3, to: V3, rewind: number) => along(g, from, to, rewind)[0]?.t ?? 1;

/** One of them goes down. */
export function fell(g: Game, i: number, actor: number, by: FellBy, way: number, force: number, head = false) {
  const c = g.crowd!,
    h = g.horde!;
  g.emit({
    type: "horde",
    phase: "fell",
    actor,
    one: i,
    at: { x: c.x[i], y: c.y[i], z: c.z[i] },
    yaw: c.yaw[i],
    way,
    force,
    by,
    head,
  });
  c.drop(i);
  h.felled++;
  const p = g.players[actor];
  if (!p) return;
  p.kills++;
  earnValour(g, actor, "horde");
  if (g.humanPlayerIds.includes(actor)) h.by[actor] = (h.by[actor] ?? 0) + 1;
}
function wound(g: Game, i: number, amount: number, actor: number, by: FellBy, way: number, zone: HitZone, at: V3) {
  const c = g.crowd!;
  c.hp[i] -= amount;
  if (c.hp[i] <= 0) return fell(g, i, actor, by, way, by === "blade" ? 2.2 : 1.6, zone === "head");
  // Without his legs he comes on all the same.
  if (zone === "legs" && c.hp[i] < crowdRules.legs) c.state[i] = dead.crawl;
  c.reel(i, g.tick);
  g.emit({ type: "horde", phase: "hit", actor, at, head: zone === "head" });
}

/**
 * A round on its way from `from` to `to`, where something else stops it at
 * `until`. Returns where along it is spent in them, or nothing if it flies on.
 */
export function roundThroughHorde(g: Game, shot: Projectile, from: V3, to: V3, until: number): number | undefined {
  const met = along(g, from, to, shot.rewind ?? 0, until);
  if (!met.length) return undefined;
  const stats = shot.weapon ? equippedStats({ weapon: shot.weapon, weaponId: shot.weaponId }) : undefined,
    way = Math.atan2(shot.vx, -shot.vz),
    o = shot.origin ?? from;
  for (const { i, t, s } of met) {
    const at = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t },
      up = at.y - s.y,
      zone: HitZone = s.low ? (up > 0.34 ? "head" : "chest") : up >= 1.5 ? "head" : up >= 1.1 ? "chest" : up >= 0.85 ? "stomach" : "legs",
      far = Math.hypot(at.x - o.x, at.y - o.y, at.z - o.z),
      left = hitRules.keeps ** (shot.pierced ?? 0);
    wound(
      g,
      i,
      (stats ? damageAt(stats, zone, far) : (shot.damage ?? 25)) * left * (zone === "head" ? 1.5 : 1),
      shot.actor,
      "shot",
      way,
      zone,
      at,
    );
    shot.pierced = (shot.pierced ?? 0) + 1;
    // A pistol ball and a pellet stop in the first.
    if (shot.pierced >= (stats?.pellets || shot.weapon === "pistol" ? 1 : hitRules.through)) return t;
  }
  return undefined;
}

/** A shell, a grenade or a charge among them. */
export function blastHorde(g: Game, at: V3, radius: number, damage: number, actor: number) {
  const c = g.crowd;
  if (!c) return;
  const reach = radius * hitRules.blast;
  for (let i = 0; i < c.top; i++) {
    if (!c.state[i]) continue;
    const dx = c.x[i] - at.x,
      dz = c.z[i] - at.z,
      d = Math.hypot(dx, c.y[i] + 0.9 - at.y, dz);
    if (d >= reach * 1.5) continue;
    if (d < reach) c.hp[i] -= damage * (1 - d / reach) * 1.4;
    if (c.hp[i] <= 0) fell(g, i, actor, "blast", Math.atan2(dx, -dz), 3 + 8 * (1 - d / reach));
    else c.reel(i, g.tick, hitRules.reels);
  }
}

/** A blade or a club: those in front of him within its reach, nearest first. Returns how many it met. */
export function bladeOnHorde(g: Game, p: Soldier, yaw: number, reach: number, half: number, most: number, damage: number): number {
  const c = g.crowd;
  if (!c) return 0;
  const met: { i: number; d: number }[] = [];
  for (let i = 0; i < c.top; i++) {
    if (!c.state[i] || Math.abs(c.y[i] - p.y) > 1.6) continue;
    const dx = c.x[i] - p.x,
      dz = c.z[i] - p.z,
      d = Math.hypot(dx, dz);
    if (d > reach + 0.35) continue;
    const off = Math.atan2(dx, -dz) - yaw;
    if (d > 0.5 && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > half) continue;
    met.push({ i, d });
  }
  met.sort((a, b) => a.d - b.d);
  for (const { i } of met.slice(0, most)) wound(g, i, damage, p.id, "blade", yaw, "chest", { x: c.x[i], y: c.y[i] + 1.2, z: c.z[i] });
  return Math.min(most, met.length);
}
