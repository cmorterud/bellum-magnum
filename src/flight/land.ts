// The country under the Dawn Patrol: five kilometres of Flanders with the front
// down the middle, our aerodrome to the west and the enemy's railhead to the
// east. The heights and where things stand, for the simulation and the screen
// alike; src/flight/land-picture.ts paints it and src/flight/view.ts draws it.
import type { V3 } from "../engine/vec";

export const landSize = { width: 5000, depth: 3800 };
/** How far she may go before she is turned back, and how high the clouds let her. */
export const airspace = { x: 2050, z: 1500, ceiling: 620 };

export const aerodrome = { x: -1330, z: 60, y: 9, radius: 300, start: { x: -1450, z: 60, yaw: Math.PI / 2 } };
/** The railhead: sheds and sidings beside the line the ammunition trains run on. */
export const railhead = { x: 1290, z: -190, y: 12, radius: 260 };
/** Their airfield, behind the balloons: the other place a flight may be sent to. */
export const foeField = { x: 1500, z: 560, y: 14, radius: 185 };
/** Where the nth of their scouts stands on it: rows of six, wing tip to wing tip, noses to the west. */
export const parkedAt = (i: number) => ({
  x: foeField.x + 46 + Math.floor(i / 6) * 24,
  y: foeField.y + 1.35,
  z: foeField.z + ((i % 6) - 2.5) * 15,
  yaw: -Math.PI / 2,
});
/** Their petrol, in drums under a bank at the end of the rows. */
export const petrol = { x: foeField.x + 58, y: foeField.y, z: foeField.z - 74 };
/** Where the balloons can stand; a flight has one of each pair up. */
export const balloonSites = [
  { x: 560, z: 520 },
  { x: 640, z: 240 },
  { x: 720, z: -90 },
  { x: 880, z: -170 },
  { x: 540, z: -680 },
  { x: 660, z: -420 },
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
  // On the hill the railway goes through.
  { x: 1345, z: -1090, r: 95, burnt: 0 },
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
const flats = [aerodrome, railhead, foeField];
/** The hill the railway goes through. */
const hill = { x: 1342, z: -1090, radius: 150, height: 44 };
/** Metres above the sea at a place. */
export function landHeight(x: number, z: number) {
  let h = rolling(x, z);
  for (const f of flats) {
    const d = Math.hypot(x - f.x, z - f.z);
    if (d < f.radius * 1.6) h += (f.y - h) * smooth((f.radius * 1.6 - d) / (f.radius * 0.6));
  }
  const up = Math.hypot(x - hill.x, z - hill.z);
  if (up < hill.radius) h += hill.height * smooth((hill.radius - up) / (hill.radius * 0.7));
  return h;
}
/** On the grass of the aerodrome. */
export const onAerodrome = (p: { x: number; z: number }) => Math.hypot(p.x - aerodrome.x, p.z - aerodrome.z) < aerodrome.radius;

/** The railway: up from the south, past the railhead, through the hill and away to the north. */
const line = [
  [1010, 2100],
  [1030, 1500],
  [1050, 1200],
  [1130, 850],
  [1240, 480],
  [1290, 150],
  [1290, -190],
  [1295, -480],
  [1320, -760],
  [1338, -950],
  [1352, -1260],
  [1420, -1600],
  [1500, -2100],
] as const;
/** The line as it runs: its places a few metres apart, with how far along it each is. */
export const railway: (V3 & { s: number })[] = [];
for (let i = 0; i + 1 < line.length; i++) {
  const [p0, p1, p2, p3] = [line[Math.max(0, i - 1)], line[i], line[i + 1], line[Math.min(line.length - 1, i + 2)]],
    steps = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 8);
  for (let k = i ? 1 : 0; k <= steps; k++) {
    const t = k / steps,
      at = (a: 0 | 1) =>
        0.5 *
        (2 * p1[a] +
          (p2[a] - p0[a]) * t +
          (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t * t +
          (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t ** 3),
      x = at(0),
      z = at(1),
      last = railway[railway.length - 1];
    railway.push({ x, y: landHeight(x, z), z, s: last ? last.s + Math.hypot(x - last.x, z - last.z) : 0 });
  }
}
/** A place on the line, so many metres along it, and the way it runs there: north is yaw 0. */
export function railAt(s: number) {
  let lo = 0,
    hi = railway.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (railway[mid].s <= s) lo = mid;
    else hi = mid;
  }
  const a = railway[lo],
    b = railway[hi],
    k = (s - a.s) / (b.s - a.s),
    flat = b.s - a.s;
  return {
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
    z: a.z + (b.z - a.z) * k,
    yaw: Math.atan2(b.x - a.x, a.z - b.z),
    pitch: Math.atan2(b.y - a.y, flat),
  };
}
/** How far along the line it comes to this z: it runs north all the way. */
const comesTo = (z: number) => railway.find((q) => q.z <= z)!.s;
/** Where a train is when it is first seen, and the mouth of the tunnel. */
export const trainFrom = comesTo(1010),
  tunnelAt = comesTo(-948);
/** Machine guns that shoot at anything low: two by each balloon, manned while it is up there, two at the railhead, and two on their airfield when that is raided. */
export const airGuns: readonly { x: number; z: number; site?: number; field?: true }[] = [
  { x: 520, z: 460, site: 0 },
  { x: 620, z: 580, site: 0 },
  { x: 610, z: 180, site: 1 },
  { x: 710, z: 290, site: 1 },
  { x: 690, z: -40, site: 2 },
  { x: 770, z: -150, site: 2 },
  { x: 850, z: -110, site: 3 },
  { x: 940, z: -220, site: 3 },
  { x: 500, z: -620, site: 4 },
  { x: 610, z: -730, site: 4 },
  { x: 620, z: -360, site: 5 },
  { x: 720, z: -470, site: 5 },
  { x: 1240, z: -270 },
  { x: 1345, z: -110 },
  { x: 1440, z: 470, field: true },
  { x: 1600, z: 650, field: true },
];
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
