// Morning fog as a game rule (MapTraits.fog): while it lies, nobody is seen
// from farther off than it lets a figure show. A player's screen hides him by
// itself, since the page draws the same fog (MapLook.fogLift); this holds the
// bots, the gunners and the marks a player can put on an enemy to it. A test
// keeps the two in step (src/morning-fog.test.ts).
import { mapTraits, type MapTraits } from "./map-traits";
import type { MapDefinition } from "./map";

export type MorningFog = NonNullable<MapTraits["fog"]>;

// A figure is lost once the fog has taken this much of him.
export const fogRules = {
  lost: 0.8,
  // The flash of a shot carries this much farther, for as long as it does by night.
  flash: 1.35,
  flashTicks: 30,
};

const smooth = (t: number) => t * t * (3 - 2 * t);
// How far the fog has thinned, 0 at the whistle to 1 once it has lifted.
export const fogLifted = (seconds: number, over: number) => smooth(Math.min(1, Math.max(0, over > 0 ? seconds / over : 1)));

// How far off a man can be seen on this field now. No limit without fog, or once it has lifted.
export function fogSight(map: Pick<MapDefinition, "id">, tick: number, lastShotAt?: number): number {
  const fog = mapTraits(map).fog;
  if (!fog || tick >= fog.seconds * 30) return Infinity;
  const { from, to } = fog,
    k = fogLifted(tick / 30, fog.seconds);
  const start = from.start + (to.start - from.start) * k,
    end = from.end + (to.end - from.end) * k;
  const sight = start + (end - start) * fogRules.lost;
  return lastShotAt !== undefined && tick - lastShotAt < fogRules.flashTicks ? sight * fogRules.flash : sight;
}
