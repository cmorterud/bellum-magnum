// The sapper (the sapper class, src/soldier-classes.ts). With Interact held
// beside a wire belt he cuts that length through, opening a lane; his
// grenades are bundled charges (a stick grenade's heads tied round one,
// the geballte Ladung) that bring down walls, cut wire wide and hurt tanks.
// A bot sapper with nobody to shoot cuts the enemy wire he walks into.
import type { Command } from "./command";
import { crushWire, grenadeExplosionProfile, type ExplosionProfile } from "./destruction";
import type { WireSegment } from "./map";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import { gapCut } from "./engineer-works";
import { classOf } from "./soldier-classes";

export const sapperRules = {
  // How long a length of belt takes to cut (2 s), and how near the wire he must stand.
  cutTicks: 2 * 30,
  reach: 1.4,
  // Bots: how near the enemy wire must be before a sapper stops to cut it.
  botReach: 3,
};

// Against men a charge is a grenade with less fragmentation; against
// timber, earth, wire and armour it is far heavier.
export const chargeExplosionProfile: ExplosionProfile = {
  ...grenadeExplosionProfile,
  radius: 6,
  damage: 150,
  structuralRadius: 5.5,
  structuralDamage: 260,
  craterRadius: 2.2,
  craterDepth: 0.8,
  terrainReach: 3.5,
  bankDepth: 1.3,
  wireReach: 3.5,
  label: "Bundled charge",
};

/**
 * One charge in place of two (src/class-mastery.ts), for walls and wire. Against men it is no better than
 * one of the two: at 9 m and 190 damage bots with it killed a quarter more a life than bots with two.
 */
export const bigChargeExplosionProfile: ExplosionProfile = {
  ...chargeExplosionProfile,
  radius: 7,
  damage: 140,
  structuralRadius: 8,
  structuralDamage: 420,
  craterRadius: 3.2,
  craterDepth: 1.1,
  terrainReach: 4.8,
  bankDepth: 1.7,
  wireReach: 5.5,
  label: "Big charge",
};

export const isSapper = (p: Pick<Soldier, "loadout">) => classOf(p) === "sapper";

/** An engineer always has them (the anti-tank man, of the same class, only the charges); a raiding party (src/missions/) carries a pair each. */
const hasCutters = (g: Pick<Game, "map">, p: Soldier) =>
  p.loadout === "sapper" || (!!g.map.mission?.cutters && p.team === g.map.mission.team);

const gap = (p: { x: number; z: number }, b: WireSegment) =>
  Math.hypot(Math.max(0, Math.abs(p.x - b.x) - b.w / 2), Math.max(0, Math.abs(p.z - b.z) - b.d / 2));

/** The nearest uncut length of wire within `reach` of a sapper (any side's: lanes were cut through one's own belt too). */
export function wireInReach(g: Pick<Game, "map">, p: Soldier, reach = sapperRules.reach, enemyOnly = false): WireSegment | undefined {
  if (!hasCutters(g, p)) return undefined;
  const cut = g.map.destruction?.wire;
  let best: WireSegment | undefined,
    bestGap = reach;
  for (const b of g.map.wireBelts ?? []) {
    if (cut?.[b.id] || (enemyOnly && b.team === p.team)) continue;
    const d = gap(p, b);
    if (d <= bestGap) {
      best = b;
      bestGap = d;
    }
  }
  return best;
}

/** A sapper holding Interact beside wire cuts it. True while he does. */
export function updateWireCutting(g: Game, p: Soldier, c: Command): boolean {
  const busy =
    !c.interact || !hasCutters(g, p) || p.downed || p.hp <= 0 || p.tank !== undefined || p.mountedGun !== undefined || p.mantle || p.melee;
  const current = p.wireCut ? g.map.wireBelts?.find((b) => b.id === p.wireCut!.id) : undefined;
  const segment = busy
    ? undefined
    : current && !g.map.destruction?.wire?.[current.id] && gap(p, current) <= sapperRules.reach + 0.4
      ? current
      : wireInReach(g, p);
  if (!segment) {
    p.wireCut = undefined;
    return false;
  }
  if (p.wireCut?.id !== segment.id) p.wireCut = { id: segment.id, ticks: 0 };
  p.wireCut.ticks++;
  c.fire = c.aim = c.sprint = c.grenade = c.smoke = false;
  if (p.wireCut.ticks >= sapperRules.cutTicks) {
    p.wireCut = undefined;
    const change = crushWire(g.map, [segment.id], { x: segment.x, y: p.y, z: segment.z }, p.team);
    if (change) g.applyDestruction(p.id, change);
    gapCut(g, p, segment.id);
    g.emit({ type: "wireCut", actor: p.id, wire: segment.id });
  }
  return true;
}

// A bot sapper with nobody to shoot cuts the enemy wire in front of him.
export function sapperBotCommand(g: Game, p: Soldier, base: () => Command): Command | null {
  if (p.loadout !== "sapper" || p.target >= 0 || p.downed || p.hp <= 0 || p.tank !== undefined || p.mountedGun !== undefined) return null;
  const segment = wireInReach(g, p, sapperRules.botReach, true);
  if (!segment) return null;
  const c = base();
  const near = {
    x: Math.max(segment.x - segment.w / 2, Math.min(segment.x + segment.w / 2, p.x)),
    z: Math.max(segment.z - segment.d / 2, Math.min(segment.z + segment.d / 2, p.z)),
  };
  const d = gap(p, segment);
  c.yaw = Math.atan2(near.x - p.x, -(near.z - p.z));
  p.mode = "Cutting wire";
  if (d > sapperRules.reach - 0.3) {
    const s = Math.max(0.1, Math.hypot(near.x - p.x, near.z - p.z));
    return { ...c, x: (near.x - p.x) / s, z: (near.z - p.z) / s, fire: false, aim: false, sprint: false, interact: false, crouch: true };
  }
  return { ...c, x: 0, z: 0, fire: false, aim: false, sprint: false, interact: true, crouch: true };
}
