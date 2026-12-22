// The strafing run a player buys with valour (src/valour.ts): he marks a line
// on the ground, and three seconds later a fighter of his side comes over his
// shoulder and rakes it. Its rounds are ordinary rounds (src/sim/gunfire.ts),
// so roofs, walls and trench sides stop them, and what they kill is his.
// Everyone hears it coming: the way out is to leave the line or get under
// something. The aeroplane's path is a pure function of the run and the tick.
import { beyondPlayArea, dist, groundHeight, type MapDefinition } from "./map";
import type { V3 } from "./engine/vec";
import { along, strafeLine, strafePlane, strafeRules, strafeTicks, type Strafe } from "./strafe-path";
import { teamSpawn } from "./offensive";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";
import { spawnLineDistance } from "./spawn-front";
import { spawnClearanceOf } from "./zero-hour";

export const strafeWeapon = "Strafing run";

export type StrafeEvent = { type: "strafe"; phase: "call" | "fire"; run: number; actor: number; team: Team; at: V3; end: number };

/** Under a fort's roof, or already in the sky, there is nothing to strafe. */
export const strafeOffered = (map: MapDefinition) => !map.fort && !map.sky;
export function strafeReason(g: Game, p: Soldier, at: { x?: number; z?: number; yaw?: number }): string | null {
  if (![at.x, at.z, at.yaw].every(Number.isFinite)) return "Look at the ground you want raked";
  const mark = { x: at.x!, z: at.z! };
  // A step of slack: he may have moved since he marked it.
  if (dist(p, mark) > strafeRules.range + 5) return `Mark it within ${strafeRules.range} m`;
  if (beyondPlayArea(mark.x, mark.z, g.map) > 0) return "Mark ground on the battlefield";
  const enemy: Team = p.team === "blue" ? "red" : "blue";
  if (spawnLineDistance(g.map, enemy, mark, teamSpawn(g, enemy)) < spawnClearanceOf(g.map)) return "Too near the enemy's rear";
  if (g.strafes.some((s) => s.team === p.team)) return "A fighter is already on its way";
  return null;
}

export function callStrafe(g: Game, p: Soldier, at: { x?: number; z?: number; yaw?: number }) {
  const mark = { x: at.x!, z: at.z! },
    start = g.tick + strafeRules.warning;
  const run: Strafe = {
    id: ++g.strafeSequence,
    actor: p.id,
    team: p.team,
    ...strafeLine(mark, at.yaw!),
    y: groundHeight(mark.x, mark.z, g.map),
    calledAt: g.tick,
    start,
    end: start + strafeTicks,
    marked: [],
  };
  g.strafes.push(run);
  g.emit({ type: "strafe", phase: "call", run: run.id, actor: p.id, team: p.team, at: { ...mark, y: run.y }, end: run.end });
}

export function advanceStrafes(g: Game) {
  if (!g.strafes.length) return;
  const R = strafeRules;
  for (const run of g.strafes) {
    if (g.tick < run.start || g.tick >= run.end) continue;
    const plane = strafePlane(run, g.tick)!,
      reach = along(run, g.tick),
      step = R.speed / 30;
    const muzzle = { x: plane.x, y: plane.y, z: plane.z };
    if (g.tick === run.start)
      g.emit({ type: "strafe", phase: "fire", run: run.id, actor: run.actor, team: run.team, at: muzzle, end: run.end });
    const fire = (to: V3) => {
      const l = Math.hypot(to.x - muzzle.x, to.y - muzzle.y, to.z - muzzle.z) || 1;
      g.projectiles.push({
        origin: { ...muzzle },
        weaponId: strafeWeapon,
        id: ++g.projectileSequence,
        damage: R.damage,
        actor: run.actor,
        team: run.team,
        ...muzzle,
        vx: ((to.x - muzzle.x) / l) * R.bulletSpeed,
        vy: ((to.y - muzzle.y) / l) * R.bulletSpeed,
        vz: ((to.z - muzzle.z) / l) * R.bulletSpeed,
        remaining: l + 6,
        bornAt: g.tick,
      });
    };
    const ground = (u: number, s: number) => {
      const x = run.from.x + run.dir.x * u - run.dir.z * s,
        z = run.from.z + run.dir.z * u + run.dir.x * s;
      return { x, y: groundHeight(x, z, g.map), z };
    };
    for (let i = 0; i < R.rounds; i++) fire(ground(reach + g.random() * step, (g.random() - 0.5) * R.width));
    // He fires at the men he sees on the line, not only at the line.
    for (const q of g.players) {
      if (q.team === run.team || q.hp <= 0 || run.marked.includes(q.id)) continue;
      const dx = q.x - run.from.x,
        dz = q.z - run.from.z,
        u = dx * run.dir.x + dz * run.dir.z,
        s = dz * run.dir.x - dx * run.dir.z;
      if (u < reach - 1 || u > reach + step || Math.abs(s) > R.width / 2 + 0.5) continue;
      run.marked.push(q.id);
      for (let i = 0; i < 3; i++)
        fire({ x: q.x + (g.random() - 0.5) * 0.5, y: q.y + (q.prone ? 0.25 : 0.7 + g.random() * 0.5), z: q.z + (g.random() - 0.5) * 0.5 });
    }
  }
  g.strafes = g.strafes.filter((run) => g.tick <= run.end + R.approach);
}
