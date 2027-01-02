// This game's answers to the questions the bot AI asks (src/ai/world.ts
// AiHooks): its walking routes, flags, weapons, smoke and artillery. The AI
// only ever hands back soldiers it was given from Game.players, so each hook
// reads them as this game's Soldier.
import type { AiHooks, AiObjective, AiSoldier } from "./ai/world";
import { artilleryRules, artilleryTargetReason, botsMayCall } from "./artillery";
import { flagContains } from "./domination";
import { knownFlags } from "./flag-reports";
import type { Vec } from "./engine/vec";
import { artilleryExplosionProfile } from "./destruction";
import { blocked, dist, groundHeight, walkSegment } from "./map";
import { pathfind, routesJoin } from "./navigation";
import { objectiveOpen } from "./offensive";
import { sectionOf } from "./section-roster";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { botSmokeAvailable } from "./smoke";
import { inTheWater } from "./swimming";

const soldier = (p: AiSoldier) => p as Soldier;

export function gameAiHooks(g: Game): AiHooks {
  return {
    blocked: (x, z, radius) => inTheWater(g.map, { x, z }) || blocked(x, z, radius, g.map),
    walkable: (from, to) => walkSegment(from, to, g.map),
    route: (from, to) => pathfind(from, to, g.map, true),
    reaches: (from, goals) => routesJoin(from, goals, g.map),
    objectiveOpen: (index) => objectiveOpen(g, index),
    objectives: (team) => knownFlags(g, team),
    onObjective: (p, objective: AiObjective) => flagContains(g, soldier(p), objective),
    heavyWeapon: (p) => soldier(p).weapon === "machineGun" || soldier(p).mountedGun !== undefined,
    // Capture the flag is a game of raids, not of holding ground: no morale
    // there, and none for a person playing.
    hasNerves: (p) => !g.ctf && !g.humanPlayerIds.includes(p.id),
    spokenFor: (p) => {
      const q = soldier(p);
      return (
        q.tank !== undefined ||
        q.sidecar !== undefined ||
        q.mountedGun !== undefined ||
        !!sectionOf(g, q.id) ||
        !!g.charges.musters[q.team]?.men.some((m) => m.id === q.id)
      );
    },
    smokeReady: (p) => botSmokeAvailable(g, soldier(p)),
    rethinkSoon: (p) => {
      const q = soldier(p);
      if (q.villagePlan) q.villagePlan.until = 0;
      q.nextThink = Math.min(q.nextThink, g.tick + (q.id % 10));
    },
    mayCallGuns: (team) => g.artillery.enabled && botsMayCall(g, team),
    fireMissionRefused: (p, at) => artilleryTargetReason(g, soldier(p), at),
    inSight: (from, at) => {
      const eye = (v: Vec) => ({ x: v.x, y: groundHeight(v.x, v.z, g.map) + 1.6, z: v.z });
      return g.collision.ray(eye(from), eye(at)) >= 0.99;
    },
    cover: (at, from) => {
      const y = groundHeight(at.x, at.z, g.map),
        clear = (h: number) =>
          g.collision.ray({ x: at.x, y: y + h, z: at.z }, { x: from.x, y: groundHeight(from.x, from.z, g.map) + 1.3, z: from.z }) >= 0.98;
      return clear(0.65) ? 0 : clear(1.6) ? 1 : 0.3;
    },
    strongpoint: (at, radius) => !!g.map.pillboxes?.some((b) => dist(b, at) < radius),
    fireMissionDanger: artilleryRules.scatterRadius + artilleryExplosionProfile.radius,
  };
}
