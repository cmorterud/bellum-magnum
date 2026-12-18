// The Zeppelin raid's share of the opening shelling (src/opening-shelling.ts):
// there are no lines to shell up here, so while the match stands to for its
// intro the anti-aircraft guns below fire up at the airship, and their
// shrapnel shells burst round it in black puffs ("Archie"). Presentation
// only: a fixed timetable from the tick, like the thumps on Fort Vaux's roof
// (src/fort-siege.ts); nothing reaches the decks and the simulation reads
// none of it.
import { zeppelinHull } from "./zeppelin-map";

export type FlakBurst = { tick: number; x: number; y: number; z: number; seed: number };

export const flakRules = {
  first: 36,
  // A burst every 0.8 to 1.7 seconds, the last a second before the count.
  gap: 24,
  spread: 27,
  stop: 30,
  // Never closer to the hull than this; never farther out than `reach`.
  clearance: 14,
  reach: 46,
};

const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 4.1414) * 43758.5453;
  return s - Math.floor(s);
};

/** Bursts with ticks in [from, to] while the match stands to until `standTo`. */
export function flakBursts(from: number, to: number, standTo: number): FlakBurst[] {
  const out: FlakBurst[] = [];
  const { half, radius, axis } = zeppelinHull;
  let tick = flakRules.first;
  for (let i = 0; tick <= Math.min(to, standTo - flakRules.stop); i++) {
    if (tick >= from) {
      // Round the hull at a random bearing, a little more often below it,
      // where the gunners' fuses ran short.
      const a = hash(i * 2.3) * Math.PI * 2,
        out_ = radius + flakRules.clearance + hash(i * 3.9) * (flakRules.reach - flakRules.clearance - radius);
      const below = hash(i * 5.3) < 0.55 ? -1 : 1;
      out.push({
        tick,
        x: (hash(i * 7.1) - 0.5) * (half * 2 + 30),
        y: axis + below * Math.abs(Math.sin(a)) * out_,
        z: Math.cos(a) * out_,
        seed: (i * 7919 + 17) >>> 0,
      });
    }
    tick += flakRules.gap + Math.floor(hash(i * 1.7) * flakRules.spread);
  }
  return out;
}
