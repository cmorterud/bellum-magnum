// The air battle round the Zeppelin (polish of the Zeppelin map, 2026-12-09).
// The raid of 19-20 October 1917, the "Silent Raid": eleven naval airships
// set out for England, were scattered south by a gale and came home over
// France at dawn and dusk, chased by French fighters and anti-aircraft guns.
// L 44 was set on fire by the guns near Saint-Clément and fell in flames; L 49
// was forced down by Nieuports at Bourbonne-les-Bains and taken intact.
//
// Everything here is presentation and a pure function of match time, so every
// client sees the same sky: sister ships of the raid holding station, French
// scouts making firing passes along and across the hull, Archie bursting all
// match, cloud banks streaming past, and L 44 catching fire and falling.
// Nothing collides, is seen by bots or touches the simulation.
import type { Aircraft, AircraftType, V3 } from "./sky-life";
import { hullRadius, zeppelinHull } from "./zeppelin-map";

const hash = (n: number, salt = 0) => {
  const s = Math.sin(n * 12.9898 + salt * 78.233 + 4.271) * 43758.5453;
  return s - Math.floor(s);
};
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const smooth = (t: number) => {
  t = clamp01(t);
  return t * t * (3 - 2 * t);
};

// --- French scouts ----------------------------------------------------------

// Speeds are relative to the airship, which is itself making 20 m/s or so.
export const nieuport17: AircraftType = {
  name: "Nieuport 17",
  kind: "scout",
  marking: "cocarde",
  fabric: "#c7c1a6",
  metal: "#a7a69e",
  speed: 46,
  low: 0,
  high: 0,
  pair: true,
};
export const spad7: AircraftType = {
  name: "SPAD S.VII",
  kind: "scout",
  marking: "cocarde",
  fabric: "#b9ad86",
  metal: "#9a988e",
  speed: 54,
  low: 0,
  high: 0,
  pair: true,
};

export const raidRules = {
  // The first pass, and one every `every` seconds give or take a third.
  first: 9,
  every: 15,
  // How far out a pass starts and ends.
  reach: 380,
  // Never closer to the skin than this (a pass that grazes the hull would
  // fly through the top walk).
  clearance: 9,
  // A burst: rounds a second, how fast they fly, how long one lives, and the
  // range inside which the pilot opens fire.
  rate: 11,
  muzzle: 420,
  roundLife: 0.45,
  range: 160,
  // Archie after the opening: one burst every `flakGap` to `flakGap+flakSpread`
  // seconds, farther out than the opening barrage.
  flakGap: 4.5,
  flakSpread: 6,
  flakClearance: 24,
  flakReach: 120,
};

export type RaidPass = {
  n: number;
  type: AircraftType;
  start: number;
  duration: number;
  // Straight-line path: start point and unit direction; the plane weaves
  // `weave` metres to its right and back.
  from: V3;
  dir: V3;
  weave: number;
  weaveRate: number;
  phase: number;
  // The point on the hull the pilot aims for.
  aim: V3;
};

// One firing pass. Three kinds: a long run parallel to the hull, a crossing
// pass over or under it, and a dive across the top walk.
export function raidPass(n: number): RaidPass | undefined {
  if (n < 0) return undefined;
  const r = (salt: number) => hash(n * 3.17 + 0.5, salt);
  const type = r(1) < 0.55 ? nieuport17 : spad7;
  const start = raidRules.first + n * raidRules.every + (r(2) - 0.5) * raidRules.every * 0.66;
  const kind = r(3),
    { axis, half, radius } = zeppelinHull,
    reach = raidRules.reach;
  const side = r(4) < 0.5 ? -1 : 1,
    ahead = r(5) < 0.5 ? -1 : 1;
  let from: V3, dir: V3;
  if (kind < 0.45) {
    // Along the hull, off one flank, a little above or below the axis.
    const off = radius + raidRules.clearance + 8 + r(6) * 55,
      height = axis - 12 + r(7) * 34;
    dir = { x: ahead, y: 0, z: 0 };
    from = { x: -ahead * reach, y: height, z: side * off };
  } else if (kind < 0.8) {
    // Across the hull, over or under it, somewhere along its length.
    const over = r(6) < 0.6,
      x = (r(7) - 0.5) * half * 1.4;
    const height = over ? axis + radius + raidRules.clearance + 4 + r(8) * 22 : axis - radius - raidRules.clearance - 4 - r(8) * 26;
    const slant = (r(9) - 0.5) * 0.6;
    dir = norm({ x: Math.sin(slant), y: 0, z: side * Math.cos(slant) });
    from = { x: x - dir.x * reach, y: height, z: -dir.z * reach };
  } else {
    // A dive along the top walk from astern or ahead, pulling out over it.
    const height = axis + radius + raidRules.clearance + 6 + r(6) * 14;
    dir = norm({ x: ahead, y: -0.12, z: (r(7) - 0.5) * 0.18 });
    from = { x: -ahead * reach, y: height - dir.y * reach, z: side * (6 + r(8) * 14) - dir.z * reach };
  }
  const aimX = Math.max(-half + 10, Math.min(half - 10, (r(10) - 0.5) * half * 1.6));
  return {
    n,
    type,
    start,
    duration: (reach * 2) / type.speed,
    from,
    dir,
    weave: kind < 0.45 ? 6 + r(11) * 10 : 2 + r(11) * 4,
    weaveRate: 0.12 + r(12) * 0.1,
    phase: r(13) * 6.28,
    aim: { x: aimX, y: axis + (r(14) - 0.5) * radius, z: 0 },
  };
}

function norm(v: V3): V3 {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}

// Where a pass's plane `w` (0 lead, 1 wingman) is `t` seconds into it.
function passPose(pass: RaidPass, w: number, t: number) {
  const tt = t - w * 0.9,
    speed = pass.type.speed,
    { dir } = pass;
  // Right of the heading, in the horizontal.
  const h = Math.hypot(dir.x, dir.z) || 1,
    rx = -dir.z / h,
    rz = dir.x / h;
  const s = Math.sin(tt * pass.weaveRate + pass.phase) * pass.weave;
  const sRate = Math.cos(tt * pass.weaveRate + pass.phase) * pass.weave * pass.weaveRate;
  const sAcc = -Math.sin(tt * pass.weaveRate + pass.phase) * pass.weave * pass.weaveRate ** 2;
  const wing = w * 12,
    up = w * 4;
  const x = pass.from.x + dir.x * speed * tt + rx * (s + wing);
  let y = pass.from.y + dir.y * speed * tt + up,
    z = pass.from.z + dir.z * speed * tt + rz * (s + wing);
  // A pilot never flies closer to the skin than the clearance: a dive pulls
  // out over the top walk, a wingman edges off.
  const dy = y - zeppelinHull.axis,
    off = Math.hypot(dy, z) || 1,
    keep = hullRadius(x) + raidRules.clearance;
  if (off < keep) {
    y = zeppelinHull.axis + (dy / off) * keep;
    z = (z / off) * keep;
  }
  const vx = dir.x * speed + rx * sRate,
    vy = dir.y * speed,
    vz = dir.z * speed + rz * sRate;
  return { x, y, z, vx, vy, vz, roll: Math.atan2(sAcc, 9.8) * 5 };
}

// Every French scout in the sky at `seconds` of match time.
export function raidFighters(seconds: number, out: Aircraft[] = []): Aircraft[] {
  out.length = 0;
  const latest = Math.floor((seconds - raidRules.first) / raidRules.every) + 1;
  for (let n = Math.max(0, latest - 3); n <= latest + 1; n++) {
    const pass = raidPass(n);
    if (!pass) continue;
    const t = seconds - pass.start;
    if (t < 0 || t > pass.duration + 2) continue;
    for (let w = 0; w < (pass.type.pair ? 2 : 1); w++) {
      const p = passPose(pass, w, t),
        speed = Math.hypot(p.vx, p.vy, p.vz) || 1;
      out.push({
        x: p.x,
        y: p.y,
        z: p.z,
        vx: p.vx,
        vy: p.vy,
        vz: p.vz,
        yaw: Math.atan2(p.vx, -p.vz),
        roll: p.roll,
        pitch: p.vy / speed,
        prop: seconds * 130 + w,
        type: pass.type,
        id: 10_000 + pass.n * 2 + w,
      });
    }
  }
  return out;
}

// Rounds in flight from the scouts' Vickers guns: a head position, its
// direction of flight and how long a streak to draw. Every round is a tracer
// (the French loaded incendiary and tracer against airships).
export type RaidRound = V3 & { dx: number; dy: number; dz: number };
type Shot = { n: number; k: number; w: number; te: number; from: V3; dir: V3 };
// Every round the scouts fire with a firing time in (t0, t1].
function shots(t0: number, t1: number, each: (s: Shot) => void) {
  const latest = Math.floor((t1 - raidRules.first) / raidRules.every) + 1;
  const step = 1 / raidRules.rate;
  for (let n = Math.max(0, latest - 3); n <= latest + 1; n++) {
    const pass = raidPass(n);
    if (!pass || t1 < pass.start || t0 > pass.start + pass.duration) continue;
    for (let w = 0; w < (pass.type.pair ? 2 : 1); w++) {
      for (let k = Math.floor((t0 - pass.start) / step) + 1; k * step <= t1 - pass.start; k++) {
        const te = k * step;
        // Bursts: a second and a half on, a second off, per plane.
        const beat = (te + w * 0.7 + pass.phase) % 2.5;
        if (te < 0 || te > pass.duration || beat > 1.5) continue;
        const p = passPose(pass, w, te),
          toAim = { x: pass.aim.x - p.x, y: pass.aim.y - p.y, z: pass.aim.z - p.z };
        const range = Math.hypot(toAim.x, toAim.y, toAim.z);
        if (range > raidRules.range || range < 12) continue;
        // Only when the hull is ahead of the nose, not behind.
        const speed = Math.hypot(p.vx, p.vy, p.vz) || 1;
        if ((toAim.x * p.vx + toAim.y * p.vy + toAim.z * p.vz) / (range * speed) < 0.35) continue;
        // Aimed at the hull, leading it a little high: most go wide.
        const spread = (salt: number) => (hash(n * 101 + k * 7 + w, salt) - 0.5) * 0.08;
        const dir = norm({ x: toAim.x / range + spread(1), y: toAim.y / range + 0.03 + spread(2), z: toAim.z / range + spread(3) });
        each({ n, k, w, te: pass.start + te, from: { x: p.x, y: p.y, z: p.z }, dir });
      }
    }
  }
}

// Rounds in flight from the scouts' Vickers guns: a head position and its
// direction of flight. Every round is a tracer (the French loaded incendiary
// and tracer against airships).
export function raidRounds(seconds: number, out: RaidRound[] = []): RaidRound[] {
  out.length = 0;
  shots(seconds - raidRules.roundLife, seconds, ({ te, from, dir }) => {
    const travel = (seconds - te) * raidRules.muzzle;
    const x = from.x + dir.x * travel,
      y = from.y + dir.y * travel,
      z = from.z + dir.z * travel;
    // Rounds that would pass inside the skin are spent on it.
    if (Math.hypot(y - zeppelinHull.axis, z) < hullRadius(x) + 0.3) return;
    out.push({ x, y, z, dx: dir.x, dy: dir.y, dz: dir.z });
  });
  return out;
}

/** Where the scouts' guns fired from in (t0, t1], for their sound. */
export function raidGunfire(t0: number, t1: number): V3[] {
  const out: V3[] = [];
  shots(t0, t1, ({ from }) => out.push(from));
  return out;
}

// --- Archie for the rest of the match ---------------------------------------

export type RaidBurst = { tick: number; x: number; y: number; z: number; seed: number };
/** Shrapnel bursts with ticks in [from, to] once the match is under way (after `standTo`). */
export function raidFlak(from: number, to: number, standTo: number): RaidBurst[] {
  const out: RaidBurst[] = [],
    { half, radius, axis } = zeppelinHull;
  let tick = standTo + 90;
  for (let i = 0; tick <= to; i++) {
    if (tick >= from) {
      const a = hash(i, 21) * Math.PI * 2;
      const off = radius + raidRules.flakClearance + hash(i, 22) * (raidRules.flakReach - raidRules.flakClearance);
      // Mostly below and to the sides: the guns are on the ground.
      const below = hash(i, 23) < 0.65 ? -1 : 1;
      out.push({
        tick,
        x: (hash(i, 24) - 0.5) * (half * 2 + 120),
        y: axis + below * Math.abs(Math.sin(a)) * off,
        z: Math.cos(a) * off,
        seed: (i * 6151 + 29) >>> 0,
      });
    }
    tick += Math.round((raidRules.flakGap + hash(i, 25) * raidRules.flakSpread) * 30);
  }
  return out;
}

// --- Sister ships ------------------------------------------------------------

// The airships seen keeping station on ours, all heading the same way (+x).
// `scale` is their length against ours. L 44 is hit and falls.
export const sisterShips = [
  { name: "L 45", x: -150, y: 26, z: -210, scale: 1, phase: 0.4 },
  { name: "L 44", x: 120, y: -16, z: 175, scale: 1, phase: 1.9, falls: true },
  { name: "L 50", x: 300, y: 44, z: -120, scale: 1.05, phase: 3.1 },
  { name: "L 52", x: -300, y: 6, z: 230, scale: 0.98, phase: 4.6 },
] as const;

export const fallRules = {
  // Seconds of match time when the guns find L 44.
  hit: 235,
  // Seconds for the fire to run from stern to bow.
  spread: 7,
  // Seconds after the hit when the stern starts down, and how long the ship
  // takes to stand on its tail.
  sag: 4,
  tip: 16,
  // Most nose-up pitch (radians) and the fall's acceleration and top speed.
  pitch: 1.05,
  accel: 0.9,
  terminal: 14,
  // Below this height it is lost in the haze far beneath.
  gone: -360,
};

export type SisterPose = {
  name: string;
  x: number;
  y: number;
  z: number;
  scale: number;
  // Nose up about the ship's own beam (radians) and roll.
  pitch: number;
  roll: number;
  // 0 untouched; 0..1 how far the fire has run from the stern.
  fire: number;
  // 0..1 how much skin has burned off (the frame shows through).
  burnt: number;
  visible: boolean;
};

/** Every sister ship at `seconds` of match time. */
export function sisterPoses(seconds: number, out: SisterPose[] = []): SisterPose[] {
  out.length = 0;
  for (const s of sisterShips) {
    const bob = Math.sin(seconds * 0.11 + s.phase) * 2.2,
      sway = Math.sin(seconds * 0.07 + s.phase * 2) * 4;
    const pose: SisterPose = {
      name: s.name,
      x: s.x + sway,
      y: s.y + bob,
      z: s.z,
      scale: s.scale,
      pitch: Math.sin(seconds * 0.09 + s.phase) * 0.012,
      roll: Math.sin(seconds * 0.13 + s.phase) * 0.01,
      fire: 0,
      burnt: 0,
      visible: true,
    };
    if ("falls" in s && s.falls) {
      const t = seconds - fallRules.hit;
      if (t > 0) {
        pose.fire = clamp01(t / fallRules.spread);
        pose.burnt = smooth((t - 3) / 26);
        const tip = smooth((t - fallRules.sag) / fallRules.tip);
        pose.pitch = tip * fallRules.pitch;
        pose.roll += tip * 0.18;
        // Falls under gravity once the stern goes, to a top speed.
        const ft = Math.max(0, t - fallRules.sag),
          tReach = fallRules.terminal / fallRules.accel;
        const drop =
          ft < tReach ? 0.5 * fallRules.accel * ft * ft : 0.5 * fallRules.accel * tReach * tReach + fallRules.terminal * (ft - tReach);
        pose.y -= drop;
        // The way comes off it: it drifts back behind the others as it falls.
        pose.x -= ft * ft * 0.08;
        pose.visible = pose.y > fallRules.gone;
      }
    }
    out.push(pose);
  }
  return out;
}

// Points along a burning sister ship's hull in world space where flame
// shows, stern first, with how fiercely each burns (0..1).
export function sisterFireSites(pose: SisterPose, out: (V3 & { heat: number; id: number })[] = []) {
  out.length = 0;
  if (pose.fire <= 0 || !pose.visible) return out;
  const { half } = zeppelinHull,
    n = 11,
    c = Math.cos(pose.pitch),
    s = Math.sin(pose.pitch);
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1); // 0 stern .. 1 bow
    const lit = clamp01((pose.fire * 1.25 - u) * 4);
    if (lit <= 0) continue;
    const lx = (-half + u * half * 2) * pose.scale * 0.92;
    // Upper side of the hull, where the hydrogen burns through first.
    const ly = hullRadius(lx / pose.scale) * pose.scale * 0.6;
    out.push({
      x: pose.x + lx * c - ly * s,
      y: pose.y + lx * s + ly * c,
      z: pose.z + Math.sin(i * 2.3) * 2,
      heat: lit * (1 - pose.burnt * 0.55),
      id: i,
    });
  }
  return out;
}

// --- Cloud banks --------------------------------------------------------------

export const cloudRules = {
  banks: 14,
  // The ship's way through the air, so the cloud streams aft (-x).
  speed: 18,
  // Banks are laid along a loop this long and wrap round it.
  loop: 1100,
  // Kept this far out from the hull's axis so none passes through the decks.
  inner: 45,
};

export type CloudBank = { id: number; x: number; y: number; z: number; size: number; seed: number };
/** Where each cloud bank is at `seconds`: streaming aft past the airship. */
export function cloudBanks(seconds: number, out: CloudBank[] = []): CloudBank[] {
  out.length = 0;
  const { loop, speed, inner, banks } = cloudRules;
  for (let i = 0; i < banks; i++) {
    const r = (salt: number) => hash(i * 5.7 + 2, salt);
    const x0 = r(1) * loop,
      travel = (x0 - seconds * speed) % loop;
    const x = (travel < 0 ? travel + loop : travel) - loop / 2;
    // Mostly below the ship (the deck it sails above), some level with it.
    const below = r(2) < 0.7;
    const side = r(3) < 0.5 ? -1 : 1,
      size = 22 + r(6) * 34;
    // Level with the ship, a bank keeps its whole width clear of the hull.
    const z = side * (inner + (below ? 0 : size) + r(4) * 200);
    const y = below ? -30 - size * 0.5 - r(5) * 60 : zeppelinHull.axis - 15 + r(5) * 40;
    out.push({ id: i, x, y, z, size, seed: Math.floor(r(7) * 1e6) });
  }
  return out;
}
