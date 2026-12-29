// How the observer's gun comes round by itself: it stays on what he is after
// while his own machine turns and carries him past it, so that his hand has
// only the enemy's flying to follow. Turned with her instead, everything
// slides off to one side for as long as she turns, and he does nothing but
// pull it back.
import { angleDelta } from "../../awareness";
import type { V3 } from "../../engine/vec";
import { inCloud } from "../../flight/clouds";
import { landHeight } from "../../flight/land";
import { heading, toward } from "../../flight/model";
import { airSway, passing } from "../../flight/ring-gun";
import type { MissionState } from "../types";
import { patrolRules } from "./rules";
import { apart } from "./planes";
import { balloonsUp, crewOf, foes, planeOf } from "./state";

type Look = { yaw: number; pitch: number };
const R = patrolRules.holds;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** All of it up to the first, none of it from the second. */
const fades = (v: number, [all, none]: readonly [number, number]) => clamp((none - v) / (none - all), 0, 1);

/** How far off the ground is that he looks at; nothing where it is out of reach. */
function groundOff(eye: V3, look: Look) {
  if (look.pitch >= 0) return undefined;
  const n = heading(look),
    over = (d: number) => eye.y + n.y * d - landHeight(eye.x + n.x * d, eye.z + n.z * d);
  let above = over(0);
  for (let d = R.step; d <= R.reach[1]; d += R.step) {
    const next = over(d);
    // The step is coarse; between two of them the land is as good as flat.
    if (next <= 0) return d - (R.step * -next) / Math.max(0.01, above - next);
    above = next;
  }
  return undefined;
}

/**
 * How fast the gun comes round for where he looks, in radians a second. A plane
 * or a balloon near his sights is held first, then the ground he looks at. With
 * only sky there it goes round with her, so that he keeps his watch behind.
 */
export function gunHolds(m: MissionState, id: number, eye: V3, look: Look, seconds: number): Look | undefined {
  const crew = crewOf(m, id),
    own = planeOf(m, crew);
  // Out on the wing he has no gun, and going down there is nothing to hold.
  if (!m.air || !crew || !own || crew.gunner !== id || crew.fire?.out || crew.lostAt !== undefined) return undefined;
  const sky = m.air.sky,
    by = (at: V3) => passing(at, { x: -own.vx * 30, y: -own.vy * 30, z: -own.vz * 30 });
  let held = 0,
    sum = 0,
    yaw = 0,
    pitch = 0;
  const hold = (at: V3, much: number) => {
    const turn = by(at);
    held = Math.max(held, much);
    sum += much;
    yaw += turn.yaw * much;
    pitch += turn.pitch * much;
  };
  const near = (q: V3) => {
    const d = apart(q, eye),
      way = toward(eye, q),
      off = Math.hypot(angleDelta(look.yaw, way.yaw) * Math.cos(way.pitch), way.pitch - look.pitch),
      much = fades(off, R.cone) * fades(d, R.reach);
    if (much > 0) hold({ x: q.x - eye.x, y: q.y - eye.y, z: q.z - eye.z }, much);
  };
  // Where an enemy in a cloud is, the gun does not know either.
  for (const q of foes(m)) if (!inCloud(sky, q)) near(q);
  for (const q of balloonsUp(m.air)) near(q);
  if (held < 1) {
    const d = groundOff(eye, look),
      much = d === undefined ? 0 : (1 - held) * fades(d, R.reach);
    if (much > 0) {
      const n = heading(look);
      hold({ x: n.x * d!, y: n.y * d!, z: n.z * d! }, much);
      held = Math.min(1, sum);
    }
  }
  const round = held * (1 - R.slips),
    sway = airSway(seconds, R);
  return {
    yaw: (sum ? clamp(yaw / sum, -R.most, R.most) : 0) * round + own.turn * 30 * (1 - round) + sway.yaw * held,
    pitch: (sum ? clamp(pitch / sum, -R.most, R.most) : 0) * held + sway.pitch * held,
  };
}
