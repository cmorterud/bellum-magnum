// A bot engineer at a quiet flag his side holds lays wire between it and the
// enemy (src/engineer-works.ts). Sandbags he leaves to players: a man lying
// down behind them sees nothing.
import type { Command } from "./command";
import { engineerRules, engineerSite, suppliesOf, worksOffered, worksStanding } from "./engineer-works";
import { dist } from "./map";
import { mapTraits } from "./map-traits";
import { swimming } from "./swimming";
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
};
const rested = new WeakMap<Soldier, number>();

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
  if (g.tick % botEngineerRules.lookTicks !== p.id % botEngineerRules.lookTicks || g.tick < (rested.get(p) ?? 0)) return null;
  // Where a newcomer starts, nobody lays wire in his way.
  if (g.hold || !worksOffered(g.map) || mapTraits(g.map).botsBuildNothing || suppliesOf(p) < engineerRules.cost.wire) return null;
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
