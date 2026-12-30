import type { MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { bendPoint } from "./ypres-bend-point";

// Ypres's no man's land is about 90 m across (Cody, 2026-12-07; it was about
// 45 m). The layout is still authored in the old, narrower coordinates and
// widened through `widenBy`: everything behind a front line (|x| past the
// front trench, 21 m) moves straight out by the gap, and everything between
// the front lines stretches in proportion, so a crater a third of the way
// across stays a third of the way across. Every module that places Ypres
// features by hand passes its x through here (via the map's layoutWiden), so
// the day and night maps stay in step.
//
// The unwidened layout is kept as `classicTrenchMap` (src/trench-map.ts): the
// many movement, earth and weapon tests written against its coordinates use
// it as their trench fixture.
export const ypresFront = 21;
export const ypresWiden = 24;
// Behind each side's lines the sector runs on this much further than it was
// authored (2026-12-08), so the British attack in attack and defend has
// ground to win beyond the German support trench: the strongpoints at Beck
// House and Borry Farm, then Frezenberg on its rise. Authored coordinates
// behind the lines are not moved; the play area simply reaches further back.
// Only the straight ground of Lights Out is still this short.
export const straightRear = 24;
// Every battle has 40 m more behind each side's lines (Cody, 2026-12-30: "make
// the longer Ypres default"): 336 m from end to end, where it was 256. The front,
// the trenches and all between them stayed where they were; the strongpoints stand
// 24 m further back from the support trench and the villages 40 m, so that every
// line taken is a fresh piece of ground to cross.
export const ypresRear = 64;
/** How much further back than authored the strongpoints, the field railway and the villages stand, metres. */
export const deeperBy = (rear = straightRear) => {
  const extra = Math.max(0, rear - straightRear);
  return { farms: extra * 0.6, railway: extra * 0.75, villages: extra };
};
export const widenBy = (gap: number) => (x: number) =>
  Math.abs(x) <= ypresFront ? (x * (ypresFront + gap)) / ypresFront : x + Math.sign(x) * gap;
export const widenedBy = (gap: number) => {
  const widen = widenBy(gap);
  return <T extends { x: number }>(p: T): T => ({ ...p, x: widen(p.x) });
};
// Stretch across the old no man's land, for widths authored there.
export const stretchOf = (gap: number) => (ypresFront + gap) / ypresFront;
// The live Ypres layout's own widening.
export const widen = widenBy(ypresWiden);
// A map's own widening, for modules handed the map.
export const layoutOf = (map: Pick<MapDefinition, "layoutWiden" | "layoutBend">) => {
  const gap = map.layoutWiden ?? 0,
    straight = widenedBy(gap),
    // From the straight front onto the bent one, where the map has it.
    bent = map.layoutBend ? bendPoint : <T extends Vec>(p: T): T => p;
  return { gap, widen: widenBy(gap), widened: <T extends Vec>(p: T): T => bent(straight(p)), bent };
};
