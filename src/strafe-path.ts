// A strafing run's line and the fighter's path along it (src/strafing-run.ts):
// pure, so the simulation, the sky and the sound all have it in one place.
import type { V3, Vec } from "./engine/vec";
import type { Team } from "./sim-types";

export const strafeRules = {
  // How far ahead of him the mark may be.
  range: 120,
  // From the call to the first round.
  warning: 3 * 30,
  length: 54,
  width: 5,
  // Metres a second over the ground.
  speed: 46,
  // It fires this far short of what it hits, and from this high: steep, so a
  // trench is little shelter and the caller sees it overhead as it fires.
  lead: 16,
  height: 20,
  // How high it comes in and goes out, and how long it is in sight either way.
  ceiling: 75,
  approach: 5 * 30,
  // Rounds a tick across the line, and two more for each enemy caught on it.
  rounds: 4,
  damage: 50,
  bulletSpeed: 288,
};
export interface Strafe {
  id: number;
  actor: number;
  team: Team;
  /** The near end of the line, and the way he flies along it. */
  from: Vec;
  dir: Vec;
  /** The ground's height under the middle of it. */
  y: number;
  calledAt: number;
  start: number;
  end: number;
  /** Enemies already fired at. */
  marked: number[];
}
export const strafeTicks = Math.ceil((strafeRules.length / strafeRules.speed) * 30);

/** The line a mark and a heading give: centred on the mark, running away from the caller. */
export function strafeLine(at: Vec, yaw: number) {
  const dir = { x: Math.sin(yaw), z: -Math.cos(yaw) },
    half = strafeRules.length / 2;
  return { from: { x: at.x - dir.x * half, z: at.z - dir.z * half }, dir };
}

/** How far along the line (metres; negative before it) his fire is falling. */
export const along = (run: Strafe, tick: number) => ((tick - run.start) / 30) * strafeRules.speed;

/** Where the fighter is, or null when it is out of sight. */
export function strafePlane(run: Strafe, tick: number): (V3 & { vx: number; vy: number; vz: number; pitch: number }) | null {
  const R = strafeRules;
  if (tick < run.start - R.approach || tick > run.end + R.approach) return null;
  const u = along(run, tick) - R.lead,
    // He dives to his firing height, holds it down the line, and climbs away.
    inward = -R.lead - u,
    outward = u - (R.length - R.lead);
  const climb = (d: number) => {
    const t = Math.min(1, Math.max(0, d / 130));
    return { y: (R.ceiling - R.height) * t * t * (3 - 2 * t), slope: ((R.ceiling - R.height) * 6 * t * (1 - t)) / 130 };
  };
  const before = climb(inward),
    after = climb(outward),
    slope = after.slope - before.slope;
  return {
    x: run.from.x + run.dir.x * u,
    y: run.y + R.height + before.y + after.y,
    z: run.from.z + run.dir.z * u,
    vx: run.dir.x * R.speed,
    vy: slope * R.speed,
    vz: run.dir.z * R.speed,
    // Nose down onto the line while he fires.
    pitch: Math.atan(slope) - (inward < 20 && outward < 0 ? 0.3 : 0),
  };
}
