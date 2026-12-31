// A bot engineer at a quiet flag his side holds puts its broken sandbag walls
// back (src/repair.ts) and lays wire between it and the enemy
// (src/engineer-works.ts). New sandbags he leaves to players: a man lying down
// behind them sees nothing, while the map's own walls stand where they help.
import type { Command } from "./command";
import { engineerRules, engineerSite, suppliesOf, worksOffered, worksStanding } from "./engineer-works";
import { bodyBlocked, dist, groundHeight, walkSegment } from "./map";
import { mapTraits } from "./map-traits";
import { brokenWalls, mendSite, repairRules } from "./repair";
import { wireInReach } from "./sapper";
import { swimming } from "./swimming";
import type { Destructible } from "./destruction";
import type { Vec } from "./engine/vec";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";

export const botEngineerRules = {
  // How near the flag he must be, and how far before himself he tries.
  atFlag: 14,
  ahead: [6, 5, 4],
  aside: [0, 2.5, -2.5],
  // He looks for a place this often, and rests this long after one is up.
  lookTicks: 45,
  restTicks: 20 * 30,
  // Broken walls: how far from the flag and from himself he goes for one, how long
  // he gives it before he leaves it, and how far from its foot he stands.
  mend: { atFlag: 24, reach: 14, giveUpTicks: 14 * 30, stand: 0.95 },
};
const rested = new WeakMap<Soldier, number>();
const mendAgain = new WeakMap<Soldier, number>();
const mending = new WeakMap<Soldier, { wall: Destructible; at: Vec; until: number; begun?: true }>();

/** Where he stands to work on a wall: at its foot, on his own side of it if he can. */
function footOf(g: Game, p: Soldier, { original: b }: Destructible): Vec | undefined {
  const home = g.map.spawn[p.team],
    off = botEngineerRules.mend.stand,
    along = b.w > b.d,
    side = Math.sign(along ? home.z - b.z : home.x - b.x) || 1;
  for (const s of [side, -side])
    for (const a of [0, 0.3, -0.3]) {
      const at = along ? { x: b.x + a * b.w, z: b.z + s * (b.d / 2 + off) } : { x: b.x + s * (b.w / 2 + off), z: b.z + a * b.d };
      if (!bodyBlocked(at.x, at.z, groundHeight(at.x, at.z, g.map), 0.35, g.map) && walkSegment(p, at, g.map)) return at;
    }
}

/** The nearest broken wall worth putting back at a flag his side holds in quiet. */
function wallToMend(g: Game, p: Soldier) {
  const { mend } = botEngineerRules,
    taken = (wall: Destructible) => g.players.some((q) => q !== p && q.team === p.team && q.hp > 0 && mending.get(q)?.wall === wall);
  for (const { wall } of brokenWalls(g, p, mend.reach)) {
    const flag = g.sectors.find((s) => dist(s, wall.original) < mend.atFlag);
    if (!flag || flag.owner !== p.team || flag.contested || taken(wall) || !mendSite(g, wall)) continue;
    const at = footOf(g, p, wall);
    if (at) return { wall, at, until: g.tick + mend.giveUpTicks };
  }
}

const calm = (p: Soldier) => p.suppression < 0.3;

export function engineerBotCommand(g: Game, p: Soldier, base: () => Command): Command | null {
  if (p.supplies === undefined || p.target >= 0 || p.hp <= 0 || p.downed || p.tank !== undefined || p.mountedGun !== undefined) return null;
  const still = (): Command => ({
    ...base(),
    x: 0,
    z: 0,
    fire: false,
    aim: false,
    sprint: false,
    reload: false,
    grenade: false,
    smoke: false,
  });
  if (p.working) {
    p.mode = "Laying wire";
    return { ...still(), interact: false, crouch: true };
  }
  const job = mending.get(p);
  if (job) {
    const { wall, at } = job;
    if (p.mending) job.begun = true;
    // Mended, or somebody stands in its place, or he was called away: he looks again later.
    if (
      g.map.destruction?.objects[wall.id] === wall &&
      wall.stage > 0 &&
      (p.mending || !job.begun) &&
      g.tick < job.until &&
      suppliesOf(p) >= repairRules.cost &&
      calm(p)
    ) {
      const c = still(),
        far = dist(p, at);
      p.mode = "Mending sandbags";
      c.yaw = Math.atan2(wall.original.x - p.x, -(wall.original.z - p.z));
      if (p.mending || far < 0.4) return { ...c, interact: true, crouch: true };
      if (walkSegment(p, at, g.map)) return { ...c, x: (at.x - p.x) / far, z: (at.z - p.z) / far, interact: false, sprint: far > 5 };
    }
    mending.delete(p);
    mendAgain.set(p, g.tick + botEngineerRules.lookTicks);
  }
  if (g.tick % botEngineerRules.lookTicks !== p.id % botEngineerRules.lookTicks) return null;
  // Where a newcomer starts, nobody lays wire in his way.
  if (g.hold || !worksOffered(g.map) || mapTraits(g.map).botsBuildNothing || suppliesOf(p) < repairRules.cost) return null;
  return layWire(g, p, still) ?? goMend(g, p, still);
}

function layWire(g: Game, p: Soldier, still: () => Command): Command | null {
  if (g.tick < (rested.get(p) ?? 0) || suppliesOf(p) < engineerRules.cost.wire) return null;
  const flag = g.sectors[p.objective];
  if (!flag || flag.owner !== p.team || flag.contested || dist(p, flag) > botEngineerRules.atFlag || swimming(g.map, p)) return null;
  // Theirs is not worth taking down a length that stands.
  if (worksStanding(g, p.team, "wire").length >= engineerRules.most.wire) return null;
  const enemy = g.map.spawn[p.team === "blue" ? "red" : "blue"],
    yaw = Math.round(Math.atan2(enemy.x - flag.x, -(enemy.z - flag.z)) / (Math.PI / 2)) * (Math.PI / 2),
    [fx, fz] = [Math.sin(yaw), -Math.cos(yaw)];
  for (const ahead of botEngineerRules.ahead)
    for (const aside of botEngineerRules.aside) {
      const build = { kind: "wire" as const, x: p.x + fx * ahead - fz * aside, z: p.z + fz * ahead + fx * aside, yaw };
      if (engineerSite(g, p, build).reason) continue;
      rested.set(p, g.tick + botEngineerRules.restTicks);
      return { ...still(), interact: false, crouch: true, yaw, build };
    }
  return null;
}

/** Wire holds up an attack more than a wall does, so what a length of it costs is not spent on walls while his side can use more. */
const spare = (g: Game, p: Soldier) => {
  const left = suppliesOf(p) - repairRules.cost,
    { cost, most } = engineerRules;
  return left >= cost.wire || left + repairRules.cost < cost.wire || worksStanding(g, p.team, "wire").length >= most.wire;
};
function goMend(g: Game, p: Soldier, still: () => Command): Command | null {
  // Interact beside wire cuts it, his own side's too.
  if (g.tick < (mendAgain.get(p) ?? 0) || !calm(p) || !spare(g, p) || wireInReach(g, p)) return null;
  const found = wallToMend(g, p);
  if (!found || wireInReach(g, { ...p, ...found.at })) return null;
  mending.set(p, found);
  return { ...still(), interact: false };
}
