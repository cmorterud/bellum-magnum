// The cameras of a scene between phases (src/phase-scenes.ts), as a pure
// function of where the men stand and the seconds since it began: first the men
// who took the flag, close and low, then over their shoulders to what they go
// on to, or the landmark coming down.
import type { V3, Vec } from "./engine/vec";
import type { FilmShot } from "./match-intro";
import { sceneRules, type FallPlan } from "./phase-scenes";

export interface ShotWorld {
  ground(x: number, z: number): number;
  /** Nearest obstruction between two points, as a fraction of the way. */
  ray(from: V3, to: V3): number;
}
export interface ShotStage {
  /** Where the men in the picture stand, the middle one first; empty when there is nobody to show. */
  cast: readonly V3[];
  /** Which way the first of them faces. */
  yaw: number;
  /** What the attack goes on to. */
  next?: Vec;
  fall?: FallPlan;
}

const chest = 1.3;
const smooth = (t: number) => {
  const s = Math.max(0, Math.min(1, t));
  return s * s * (3 - 2 * s);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// Round the man from his front, the first distance and bearing that see him
// and as many of the others as can be seen.
function menShot(stage: ShotStage, world: ShotWorld): (t: number) => FilmShot {
  const lead = stage.cast[0],
    middle = { x: lead.x, y: lead.y + chest, z: lead.z },
    n = stage.cast.length;
  for (const p of stage.cast) {
    // Look a little toward the men beside him.
    middle.x += ((p.x - lead.x) / n) * 0.6;
    middle.z += ((p.z - lead.z) / n) * 0.6;
  }
  const eyeAt = (bearing: number, distance: number): V3 => {
    const x = middle.x + Math.sin(bearing) * distance,
      z = middle.z - Math.cos(bearing) * distance;
    return { x, y: Math.max(lead.y + 1.05, world.ground(x, z) + 0.5), z };
  };
  const sees = (eye: V3, p: V3) => world.ray(eye, { x: p.x, y: p.y + chest, z: p.z }) > 0.96;
  // Men one behind the other make one man with two heads.
  const hidden = (eye: V3) => {
    const seen = stage.cast.map((p) => Math.atan2(p.x - eye.x, p.z - eye.z));
    return seen.flatMap((a, i) => seen.slice(i + 1).filter((b) => Math.cos(a - b) > 0.985)).length;
  };
  let best = { score: -Infinity, bearing: stage.yaw, distance: 3 };
  for (const distance of [4.8, 3.8, 2.8])
    for (let k = 0; k < 24; k++) {
      const bearing = stage.yaw + (k * Math.PI) / 12,
        ends = [eyeAt(bearing - 0.12, distance), eyeAt(bearing + 0.12, distance * 0.88)];
      const score =
        ends.reduce((sum, eye) => sum + stage.cast.reduce((s, p, i) => s + (sees(eye, p) ? (i ? 1 : 5) : 0), 0) - hidden(eye) * 1.5, 0) +
        Math.cos(bearing - stage.yaw) * 1.5 +
        distance * 0.2;
      if (score > best.score) best = { score, bearing, distance };
    }
  return (t) => {
    const eye = eyeAt(best.bearing + lerp(-0.12, 0.12, t), best.distance * lerp(1, 0.88, t));
    return { ...eye, tx: middle.x, ty: middle.y + 0.1, tz: middle.z, fov: 44 };
  };
}

function onwardShot(stage: ShotStage, world: ShotWorld): (t: number) => FilmShot {
  const from = stage.cast[0],
    to = stage.next ?? { x: from.x + Math.sin(stage.yaw) * 40, z: from.z - Math.cos(stage.yaw) * 40 },
    far = Math.hypot(to.x - from.x, to.z - from.z) || 1,
    dx = (to.x - from.x) / far,
    dz = (to.z - from.z) / far;
  return (t) => {
    const k = smooth(t),
      back = lerp(4, 9, k),
      x = from.x - dx * back,
      z = from.z - dz * back,
      y = Math.max(from.y, world.ground(x, z)) + lerp(3.2, 9, k),
      ahead = Math.min(far, lerp(12, 34, k)),
      tx = from.x + dx * ahead,
      tz = from.z + dz * ahead;
    return { x, y, z, tx, ty: world.ground(tx, tz) + 1.5, tz, fov: 58 };
  };
}

function fallShot(fall: FallPlan, world: ShotWorld): (t: number) => FilmShot {
  const { camera, look } = fall,
    y = world.ground(camera.x, camera.z) + camera.y,
    foot = world.ground(look.x, look.z),
    struck = sceneRules.strike / 30,
    landed = struck + sceneRules.drop / 30;
  return (t) => {
    // It follows the fall down, and the blow and the landing shake it.
    const k = smooth((t - struck) / (landed - struck)) ** 1.6,
      since = (at: number) => (t < at ? 0 : Math.exp(-(t - at) * 4)),
      shake = since(struck) * 0.12 + since(landed) * 0.3;
    return {
      x: camera.x + Math.sin(t * 61) * shake * 0.3,
      y: y + Math.sin(t * 83) * shake * 0.3,
      z: camera.z,
      tx: look.x + Math.sin(t * 71) * shake,
      ty: foot + lerp(look.y, 3, k) + Math.sin(t * 97) * shake,
      tz: look.z,
      fov: 64,
    };
  };
}

/** The camera at `t` seconds into the scene; still for a player who asked for less motion. */
export function sceneShots(stage: ShotStage, world: ShotWorld, motion = true): (t: number) => FilmShot | null {
  const men = sceneRules.men / 30,
    first = stage.cast.length ? menShot(stage, world) : undefined,
    then = stage.fall ? fallShot(stage.fall, world) : stage.cast.length ? onwardShot(stage, world) : undefined;
  return (t) => {
    if (t < men && first) return first(motion ? t / men : 0.5);
    if (!then) return null;
    const on = Math.max(0, t - men);
    if (stage.fall) return then(motion ? on : 0);
    return then(motion ? on / (sceneRules.onward / 30) : 0.5);
  };
}
