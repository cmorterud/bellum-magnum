import { roofArea } from "./fort-plan";
import type { MapDefinition } from "./map";
import type { Vec } from "./engine/vec";

// Fort Vaux under siege, 2-7 June 1916 (polish E6). German heavy shells
// land on the slopes round the fort all through the fight: inside, each one is a
// muffled thump that shakes dust from the vaults and sets the lamps
// swinging. The garrison fought from sandbag barricades in the galleries,
// the vaults cracked and seeped, the breached entry was blackened by the
// flamethrower attacks, and the water ran out. Presentation only: the map
// still has no artillery, no impacts and no craters, and the simulation
// reads none of this.

const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 2.333) * 43758.5453;
  return s - Math.floor(s);
};
export const fortSiegeOn = (map: Pick<MapDefinition, "fort">) => !!map.fort;

// ---------------------------------------------------------------------------
// The thumps follow a fixed timetable from the match tick, like the distant
// flashes on the outdoor maps, so sound and sight agree without any state.
// One every 8 to 20 seconds, the first 6 s in; strength 0.35 to 1.
export type Thump = { tick: number; x: number; z: number; strength: number };
const firstThump = 180,
  minGap = 240,
  spread = 360;
// While the match stands to for its intro (src/stand-to.ts) the roof takes a
// drumfire, the fort's share of the shelling every map opens under
// (src/opening-shelling.ts): a thump every 1.3 to 2.5 seconds, the last a
// second before the count.
const drumFirst = 40,
  drumGap = 40,
  drumSpread = 36,
  drumStop = 30;
// They fall short or over: down the slopes, never among the men on the roof.
const slope = (a: number, b: number): Vec => {
  const turn = hash(a) * Math.PI * 2,
    off = 8 + hash(b) * 26;
  return { x: Math.cos(turn) * (roofArea.x1 + off), z: Math.sin(turn) * (roofArea.z1 + off) };
};
export function fortThumps(from: number, to: number, standTo = 0): Thump[] {
  const out: Thump[] = [];
  let tick = drumFirst;
  for (let i = 0; tick <= Math.min(to, standTo - drumStop); i++) {
    if (tick >= from)
      out.push({
        tick,
        ...slope(i * 4.3 + 0.5, i * 6.1 + 0.5),
        strength: 0.5 + hash(i * 2.9 + 0.5) * 0.5,
      });
    tick += drumGap + Math.floor(hash(i * 3.7 + 0.5) * drumSpread);
  }
  // The siege's own timetable runs from the end of the stand to.
  const shift = Math.max(0, standTo);
  tick = firstThump;
  for (let i = 0; tick + shift <= to; i++) {
    if (tick + shift >= from)
      out.push({
        tick: tick + shift,
        ...slope(i * 3.1, i * 5.7),
        strength: 0.35 + hash(i * 7.3) * 0.65,
      });
    tick += minGap + Math.floor(hash(i * 1.9) * spread);
  }
  return out;
}
// How hard the last few thumps shake things where the viewer stands: a sharp
// jolt that dies away over about a second, weaker for a shell farther off.
export function thumpShake(tick: number, at: Vec, standTo = 0) {
  let shake = 0;
  for (const t of fortThumps(tick - 60, tick, standTo)) {
    const age = tick - t.tick,
      near = 1 / (1 + Math.hypot(t.x - at.x, t.z - at.z) / 90);
    shake = Math.max(shake, t.strength * near * Math.exp(-age / 9));
  }
  return shake;
}
