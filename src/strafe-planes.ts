// The aeroplanes a battle itself flies: the fighters of the strafing runs in the air (src/strafing-run.ts)
// and those of a mission (src/missions/eye-in-the-sky.ts), as the sky draws and sounds them (src/sky-life-view.ts). Presentation only.
import { factionFor } from "./loadouts";
import type { Plane } from "./missions/types";
import { fighters, re8, type Aircraft } from "./sky-life";
import { strafePlane, type Strafe } from "./strafe-path";

export function strafeAircraft(runs: readonly Strafe[], tick: number, map: { id: string }, out: Aircraft[] = []): Aircraft[] {
  out.length = 0;
  for (const run of runs) {
    const at = strafePlane(run, tick);
    if (!at) continue;
    const army = factionFor(map, run.team);
    out.push({
      ...at,
      yaw: Math.atan2(run.dir.x, -run.dir.z),
      // He rolls onto the line and banks away off it.
      roll: Math.max(-1, Math.min(1, (tick - (run.start + run.end) / 2) / 90)) * 0.35,
      prop: tick * 4,
      type: army === "german" || army === "ottoman" ? fighters.cross : army === "french" ? fighters.cocarde : fighters.roundel,
      id: 1000 + run.id,
    });
  }
  return out;
}

/** A mission's aeroplanes, carried on from the tick they were last flown at; one that is down lies where it is. */
export function missionAircraft(planes: readonly Plane[] | undefined, tick: number, out: Aircraft[] = []): Aircraft[] {
  for (const p of planes ?? []) {
    const late = p.side === "wreck" ? 0 : Math.max(-1, Math.min(6, tick - p.at));
    out.push({
      x: p.x + p.vx * late,
      y: p.y + p.vy * late,
      z: p.z + p.vz * late,
      yaw: p.yaw + p.turn * late,
      roll: p.roll,
      pitch: p.pitch,
      vx: p.vx * 30,
      vy: p.vy * 30,
      vz: p.vz * 30,
      prop: p.side === "wreck" ? 0.6 : tick * 4,
      type: p.side === "theirs" ? fighters.cross : re8,
      id: 2000 + p.id,
    });
  }
  return out;
}

/** The roar of one going over, on top of its engine's drone (src/sky-life.ts aircraftDrone). */
export function strafeRoar(planes: readonly Aircraft[], ear: { x: number; y: number; z: number }) {
  let roar = 0;
  for (const p of planes) roar = Math.max(roar, 1.4 / (1 + (Math.hypot(p.x - ear.x, p.y - ear.y, p.z - ear.z) / 55) ** 2));
  return roar;
}
