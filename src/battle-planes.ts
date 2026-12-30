// The aeroplanes a battle itself flies: those of players at the gun (src/gunner-turn.ts) and those of a mission
// (src/missions/eye-in-the-sky.ts), as the sky draws and sounds them (src/sky-life-view.ts). Presentation only.
import { factionFor } from "./loadouts";
import type { Plane } from "./missions/types";
import { fighters, re8, twoSeaters, type Aircraft, type AircraftType } from "./sky-life";
import type { Game } from "./simulation";

const lateBy = (p: Plane, tick: number) => (p.side === "wreck" ? 0 : Math.max(-1, Math.min(6, tick - p.at)));
const drawnAt = (p: Plane, tick: number, type: AircraftType, id: number): Aircraft => {
  const late = lateBy(p, tick);
  return {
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
    type,
    id,
  };
};

/** The players' own; `but` the one drawn from the seat in her. */
export function gunnerAircraft(
  g: Pick<Game, "gunners"> & { map: { id: string } },
  tick: number,
  but?: number,
  out: Aircraft[] = [],
): Aircraft[] {
  out.length = 0;
  for (const t of g.gunners) {
    if (t.actor === but) continue;
    const army = factionFor(g.map, t.team);
    out.push(drawnAt(t.plane, tick, army === "german" || army === "ottoman" ? twoSeaters.cross : twoSeaters.roundel, 1000 + t.id));
  }
  return out;
}

/** A mission's aeroplanes, carried on from the tick they were last flown at; one that is down lies where it is. */
export function missionAircraft(planes: readonly Plane[] | undefined, tick: number, out: Aircraft[] = []): Aircraft[] {
  for (const p of planes ?? []) out.push(drawnAt(p, tick, p.side === "theirs" ? fighters.cross : re8, 2000 + p.id));
  return out;
}

/** The roar of one going over, on top of its engine's drone (src/sky-life.ts aircraftDrone). */
export function planeRoar(planes: readonly Aircraft[], ear: { x: number; y: number; z: number }) {
  let roar = 0;
  for (const p of planes) roar = Math.max(roar, 1.4 / (1 + (Math.hypot(p.x - ear.x, p.y - ear.y, p.z - ear.z) / 55) ** 2));
  return roar;
}
