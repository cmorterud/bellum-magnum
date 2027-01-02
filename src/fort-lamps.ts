// The lamps of Fort Vaux and what can be seen by them. A bullet or a blast
// puts a lamp out for good, and a man in the dark is seen only close to, by
// bots as much as by players. Daylight reaches the roof, the yard and the
// foot of each shaft; the Cistern has no lamp at all.
import { fortLevel, fortLevels, inFortRect } from "./fort-plan";
import type { MapDefinition } from "./map";
import type { V3 } from "./engine/vec";
import type { Game } from "./simulation";

export interface FortLamp extends V3 {
  radius: number;
}
const { gallery, cistern: low } = fortLevels;
export const lampRules = {
  height: 2.05,
  radius: 7.2,
  // A round this close to one breaks it, and a blast within a share of its reach.
  hit: 0.22,
  blast: 0.6,
  /** Metres an unlit man is seen from, and one who has just fired. */
  dark: 12,
  cistern: 9,
  fired: 45,
  firedTicks: 30,
};
const at =
  (floor: number) =>
  ([x, z]: number[]): FortLamp => ({ x, y: floor + lampRules.height, z, radius: lampRules.radius });
export const fortLamps: FortLamp[] = [
  ...[
    [-49, -0.9],
    [49, -0.9],
    [-32, -3.7],
    [32, -3.7],
    [-25, 4.2],
    [25, 4.2],
    [-17, 0.6],
    [17, -0.6],
    [-3.6, 4.8],
    [3.6, -4.8],
    [-30, -18],
    [30, -18],
    [-12, -16],
    [12, -16],
    [-29, 15.5],
    [29, 15.5],
    [-40, 0],
    [40, 0],
  ].map(at(gallery)),
  // The French hold their own light in the powder store.
  ...[
    [-3.6, 23],
    [3.6, 23],
  ].map(at(low)),
];

/** Whether the turrets have been blown up, and let the day in (src/fort-breach.ts). */
export const breachOpen = (map: Pick<MapDefinition, "moment" | "destruction">) => !!map.moment && !!map.destruction?.fell?.[map.moment.id];
export type LampState = { out: readonly number[] };
/** How far off a man there can be seen inside the fort; no limit in daylight or by a lamp still burning. */
export function fortSight(
  map: Pick<MapDefinition, "fort" | "moment" | "destruction">,
  out: readonly number[] | undefined,
  p: V3Like,
  tick: number,
): number {
  const fort = map.fort;
  if (!fort || p.y === undefined) return Infinity;
  const level = fortLevel(p.y);
  if (
    level === "roof" ||
    (level === "gallery" &&
      (inFortRect(p, fort.yard) ||
        fort.stairs.some((s) => inFortRect(p, s)) ||
        (breachOpen(map) && fort.breaches.some((b) => inFortRect(p, b)))))
  )
    return Infinity;
  for (let i = 0; i < fort.lamps.length; i++) {
    const lamp = fort.lamps[i];
    if (Math.abs(lamp.y - lampRules.height - p.y) < 1 && Math.hypot(lamp.x - p.x, lamp.z - p.z) < lamp.radius && !out?.includes(i))
      return Infinity;
  }
  const fired = p.lastShotAt !== undefined && tick - p.lastShotAt < lampRules.firedTicks;
  return fired ? lampRules.fired : level === "cistern" ? lampRules.cistern : lampRules.dark;
}
type V3Like = { x: number; z: number; y?: number; lastShotAt?: number };

export type LampEvent = { type: "lampOut"; at: V3 };
function putOut(g: Game, i: number) {
  if (g.lampsOut!.includes(i)) return;
  g.lampsOut!.push(i);
  const { x, y, z } = g.map.fort!.lamps[i];
  g.emit({ type: "lampOut", at: { x, y, z } });
}
/** A round flying from `a` to `b` breaks any lamp in its way. */
export function shootLamps(g: Game, a: V3, b: V3) {
  if (!g.lampsOut || !g.map.fort) return;
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z,
    along = dx * dx + dy * dy + dz * dz;
  g.map.fort.lamps.forEach((lamp, i) => {
    const t = along ? Math.max(0, Math.min(1, ((lamp.x - a.x) * dx + (lamp.y - a.y) * dy + (lamp.z - a.z) * dz) / along)) : 0;
    if (Math.hypot(a.x + dx * t - lamp.x, a.y + dy * t - lamp.y, a.z + dz * t - lamp.z) < lampRules.hit) putOut(g, i);
  });
}
/** A blast puts out the lamps near it that nothing stands in front of. */
export function blowOutLamps(g: Game, blast: V3, radius: number) {
  if (!g.lampsOut || !g.map.fort) return;
  g.map.fort.lamps.forEach((lamp, i) => {
    if (Math.hypot(lamp.x - blast.x, lamp.y - blast.y, lamp.z - blast.z) > radius * lampRules.blast) return;
    if (g.collision.ray({ ...blast, y: blast.y + 0.2 }, lamp) >= 0.98) putOut(g, i);
  });
}
