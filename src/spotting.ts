// Spotting (the Spot key, Z by default... see src/controls.ts): a player marks
// what is under his sights for his squad (src/player-squads.ts). An enemy he
// can see near the crosshair is marked on that soldier for a few seconds,
// wherever he moves; otherwise the spot is the place the sights rest on, a
// "here" for the squad. The room judges it from the player's own eye, so a
// mark only ever shows what he could see. Wordless: a tick, never a voice.
import { smokeHides } from "./smoke";
import type { Game } from "./simulation";
import type { CollisionWorld, Soldier } from "./sim-types";
import type { V3 } from "./engine/vec";
import { eyeHeightOf } from "./crouch";
import { cloudSight } from "./airship-voyage";
import { fogSight } from "./morning-fog";

export type SpotMark = { tick: number; at: V3; enemy?: number };

export const spotRules = {
  // How far a place can be marked, and an enemy spotted.
  range: 200,
  enemyRange: 150,
  // How near the crosshair an enemy must be, as an angle (radians).
  cone: 0.06,
  // How long a place mark and an enemy mark last.
  placeTicks: 8 * 30,
  enemyTicks: 6 * 30,
  // One spot per player this often.
  cooldownTicks: 45,
};

/** What p marks looking along (yaw, pitch), or null when the sights rest on nothing in reach. */
export function spotFrom(
  g: Pick<Game, "map" | "players" | "tick" | "smokeClouds"> & Partial<Pick<Game, "mission">> & { collision: Pick<CollisionWorld, "ray"> },
  p: Soldier,
  yaw: number,
  pitch: number,
): SpotMark | null {
  const eye = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z };
  const dir = { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
  let best: { q: Soldier; angle: number } | undefined;
  // Never one the fog hides.
  const range = Math.min(spotRules.enemyRange, fogSight(g.map, g.tick, undefined, g.mission?.fog));
  for (const q of g.players) {
    if (q.team === p.team || q.hp <= 0) continue;
    const to = { x: q.x - eye.x, y: q.y + 1.2 - eye.y, z: q.z - eye.z };
    const d = Math.hypot(to.x, to.y, to.z);
    if (d < 1 || d > Math.min(range, cloudSight(g.map, g.tick, q))) continue;
    const along = (to.x * dir.x + to.y * dir.y + to.z * dir.z) / d;
    const angle = Math.acos(Math.max(-1, Math.min(1, along)));
    if (angle > spotRules.cone || (best && angle >= best.angle)) continue;
    const at = { x: q.x, y: q.y + 1.2, z: q.z };
    if (smokeHides(g, eye, at) || g.collision.ray(eye, at) < 0.98) continue;
    best = { q, angle };
  }
  if (best) return { tick: g.tick, at: { x: best.q.x, y: best.q.y, z: best.q.z }, enemy: best.q.id };
  const far = { x: eye.x + dir.x * spotRules.range, y: eye.y + dir.y * spotRules.range, z: eye.z + dir.z * spotRules.range };
  const t = g.collision.ray(eye, far);
  if (t >= 1) return null;
  return { tick: g.tick, at: { x: eye.x + (far.x - eye.x) * t, y: eye.y + (far.y - eye.y) * t, z: eye.z + (far.z - eye.z) * t } };
}

/** Whether a mark still shows at tick. */
export const spotShowing = (mark: SpotMark | null | undefined, tick: number): mark is SpotMark =>
  !!mark && tick - mark.tick < (mark.enemy !== undefined ? spotRules.enemyTicks : spotRules.placeTicks);
