// The country under the Dawn Patrol: five kilometres of Flanders with the front
// down the middle, our aerodrome to the west and the enemy's railhead to the
// east. The heights and where things stand, for the simulation and the screen
// alike; src/flight/land-picture.ts paints it and src/flight/view.ts draws it.
import type { V3 } from "../engine/vec";

export const landSize = { width: 5000, depth: 3800 };
/** How far she may go before she is turned back, and how high the clouds let her. */
export const airspace = { x: 2050, z: 1500, ceiling: 620 };

export const aerodrome = { x: -1330, z: 60, y: 9, radius: 300, start: { x: -1450, z: 60, yaw: Math.PI / 2 } };
/** The railhead: a siding along z with an ammunition train standing on it. */
export const railhead = { x: 1290, z: -190, y: 12, radius: 260 };
export const balloonSites = [
  { x: 560, z: 520 },
  { x: 720, z: -90 },
  { x: 540, z: -680 },
] as const;
export const villages = [
  { x: -900, z: 520, size: 26, ruin: 0 },
  { x: -780, z: -520, size: 20, ruin: 0.1 },
  { x: -430, z: 60, size: 16, ruin: 0.7 },
  { x: 480, z: 190, size: 15, ruin: 0.75 },
  { x: 980, z: 470, size: 22, ruin: 0.2 },
  { x: 1420, z: -330, size: 24, ruin: 0.05 },
  { x: 1500, z: 900, size: 22, ruin: 0 },
  { x: -1700, z: -760, size: 24, ruin: 0 },
  { x: 900, z: -1050, size: 18, ruin: 0.1 },
] as const;
export const woods = [
  { x: -1050, z: -160, r: 130, burnt: 0 },
  { x: -620, z: 420, r: 110, burnt: 0.15 },
  { x: -350, z: -420, r: 120, burnt: 0.75 },
  { x: 330, z: 420, r: 130, burnt: 0.85 },
  { x: 420, z: -340, r: 110, burnt: 0.7 },
  { x: 1000, z: 120, r: 120, burnt: 0.1 },
  { x: 1050, z: -640, r: 170, burnt: 0 },
  { x: 1750, z: 300, r: 190, burnt: 0 },
  { x: -1750, z: 430, r: 190, burnt: 0 },
  { x: -1300, z: -900, r: 210, burnt: 0 },
  { x: 1250, z: 1250, r: 180, burnt: 0 },
  { x: -700, z: 1200, r: 200, burnt: 0 },
] as const;

const bump = (d: number) => Math.exp(-d * d);
const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};
/** Where the front runs: the middle of no man's land at this z. */
export const frontAt = (z: number) => 40 * Math.sin(z / 330) + 26 * Math.sin(z / 127 + 1.4) + 30;
/** The river, west of the front. */
export const riverAt = (z: number) => -600 + 110 * Math.sin(z / 380 + 0.6) + 40 * Math.sin(z / 150);
export const riverWidth = 13;

function rolling(x: number, z: number) {
  const hills =
    12 +
    11 * Math.sin(x / 410 + 1.3) * Math.cos(z / 505) +
    6 * Math.sin(x / 187 + z / 263) +
    // The ridge the enemy looks down from.
    26 * bump((x - 640 - 60 * Math.sin(z / 420)) / 230) * (0.7 + 0.3 * Math.sin(z / 310 + 0.5));
  const d = x - riverAt(z);
  return hills - (hills - 1) * bump(d / 95);
}
const flats = [aerodrome, railhead];
/** Metres above the sea at a place. */
export function landHeight(x: number, z: number) {
  let h = rolling(x, z);
  for (const f of flats) {
    const d = Math.hypot(x - f.x, z - f.z);
    if (d < f.radius * 1.6) h += (f.y - h) * smooth((f.radius * 1.6 - d) / (f.radius * 0.6));
  }
  return h;
}
/** On the grass of the aerodrome. */
export const onAerodrome = (p: { x: number; z: number }) => Math.hypot(p.x - aerodrome.x, p.z - aerodrome.z) < aerodrome.radius;

/** The ammunition train: an engine and its wagons, nose to the south. */
export const trainCars: (V3 & { engine?: boolean })[] = Array.from({ length: 8 }, (_, i) => ({
  x: railhead.x,
  y: railhead.y,
  z: railhead.z - 42 + i * 12,
  ...(i === 7 ? { engine: true } : {}),
}));
/** Machine guns that shoot at anything low, and the anti-aircraft guns behind the front ("Archie"). */
export const airGuns = [
  { x: 520, z: 460 },
  { x: 620, z: 580 },
  { x: 690, z: -40 },
  { x: 770, z: -150 },
  { x: 500, z: -620 },
  { x: 610, z: -730 },
  { x: 1240, z: -270 },
  { x: 1345, z: -110 },
] as const;

/** Repeatable noise for laying things out: a number in [0, 1) for a place in a list. */
export function scatter(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
