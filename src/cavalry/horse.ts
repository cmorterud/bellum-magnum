// A soldier on a horse: how it answers the reins, jumps and is brought down.
// The same step runs on the room's side and on the rider's own screen
// (src/coop/prediction.ts), so it reads nothing but the ground, the clock and
// what the rider asks. What a mission does with riders is src/cavalry/charge.ts.
import type { Command } from "../command";
import { clamp, wrapAngle } from "../engine/vec";
import { groundHeight, hillHeight, type Box, type MapDefinition } from "../map";
import type { Soldier } from "../sim-types";

export interface Horse {
  /** What is left of him out of 100. */
  hp: number;
  yaw: number;
  /** Metres a second, and the pace he is asked for (`paces`). */
  speed: number;
  ask: number;
  /** Metres covered, which his legs run on. */
  run: number;
  /** What is left in him for a spurt, 0 to 1. */
  wind: number;
  /** Height off the ground, and how fast it grows, while he jumps; when he left it. */
  air?: number;
  climb?: number;
  leapt?: number;
  /** When he last came down, and how hard he was caught out by a ditch or a wall. */
  landed?: number;
  /** The sabre: when the cut began and to which side; held out before him while `point`. */
  cut?: { at: number; side: 1 | -1 };
  point?: true;
  /** Lying along his neck. */
  low?: true;
  /** Ticks the forward or back key has been down, so that each press is one pace. */
  held: number;
  coat: number;
  /** Held at the start line until the whistle. */
  tied?: true;
  /** The tick he was hit, for a moment's flinch. */
  hurtAt?: number;
}
/** What the rider asks for, slowest first, in metres a second. */
export const paces = [0, 1.8, 4.1, 7.1, 11.6] as const;
export const paceNames = ["HALT", "WALK", "TROT", "CANTER", "GALLOP"] as const;
export const horseRules = {
  // How high his rider's feet hang above the ground: his eyes then stand at 2.4 m.
  saddle: 0.76,
  quicken: 2.6,
  ease: 4.2,
  // Holding the key asks for the next pace after this many ticks.
  again: 16,
  // Radians a second he can be turned, standing and at a full gallop.
  turn: { slow: 2.7, fast: 0.72 },
  spur: 2.3,
  // Seconds a fresh horse can be spurred for, and how long he takes to get it back.
  spurt: 5,
  rest: 14,
  gravity: 9.81,
  // Upward at the take-off, and what a leap from a standing start is worth less.
  leap: 4.3,
  leapFrom: 2.5,
  // A drop this deep under him is a ditch, not a slope.
  ditch: 0.75,
  // What he keeps of his speed when he has to scramble over one he was not put at.
  scramble: 0.5,
  // The highest thing he steps over, and half his width.
  step: 0.35,
  half: 0.55,
  // Ticks a cut takes, and when in it the blade is where it can hit.
  cutTicks: 16,
  cutHits: [4, 10],
  // From this speed the sabre is held out in front instead of swung.
  pointFrom: 8.5,
};
const H = horseRules;

export const newHorse = (yaw: number, coat = 0): Horse => ({ hp: 100, yaw, speed: 0, ask: 0, run: 0, wind: 1, held: 0, coat });

/** The lie of the land as a horse takes it: over trenches and craters, not down into them. */
export const plainHeight = (x: number, z: number, map: MapDefinition) => (map.terrain?.bankHeight ?? 0) + hillHeight(x, z, map);
/** The ground under a horse, and whether it is a ditch he could not stand in. */
export function rideGround(x: number, z: number, map: MapDefinition) {
  const lie = plainHeight(x, z, map),
    ground = groundHeight(x, z, map);
  return ground < lie - H.ditch ? { y: lie, ditch: true } : { y: ground, ditch: false };
}

const solid = (b: Box) => b.kind !== "wire" && b.h > 0;
/** The first thing standing in a horse's way at (x, z) when his feet are at y. */
function blocked(map: MapDefinition, x: number, z: number, y: number) {
  for (const b of map.boxes) {
    if (Math.abs(b.x - x) > b.w / 2 + H.half || Math.abs(b.z - z) > b.d / 2 + H.half || !solid(b)) continue;
    const foot = b.baseY ?? 0;
    if (foot + b.h > y + H.step && foot < y + 1.9) return b;
  }
  return undefined;
}

export interface Going {
  tick: number;
  map: MapDefinition;
  dt?: number;
}
type Rider = Pick<Soldier, "x" | "y" | "z" | "vx" | "vz" | "yaw" | "pitch"> & { horse?: Horse };

/** One step of a ride. Forward and back change the pace, his look steers, sprint spurs, the jump key jumps. */
export function rideStep(o: Going, p: Rider, c: Command) {
  const h = p.horse!,
    ticks = o.dt ?? 1,
    dt = ticks / 30;
  p.yaw = c.yaw;
  p.pitch = clamp(c.pitch, -1.1, 1.1);
  if (h.tied) {
    h.ask = h.held = h.speed = 0;
    return;
  }
  // The keys come as a way over the ground, turned by where he looks.
  const push = c.x * Math.sin(c.yaw) - c.z * Math.cos(c.yaw);
  if (Math.abs(push) > 0.3) {
    const way = Math.sign(push),
      was = Math.sign(h.held) === way ? Math.abs(h.held) : 0,
      now = was + ticks;
    if (!was || Math.floor(now / H.again) > Math.floor(was / H.again)) h.ask = clamp(h.ask + way, 0, paces.length - 1);
    h.held = way * now;
  } else h.held = 0;
  h.low = c.crouch ? true : undefined;
  const flying = h.air !== undefined;
  // The reins: he comes round toward where his rider looks, quickly at a walk and slowly at a gallop.
  if (!flying) {
    const quick = clamp(h.speed / paces[4], 0, 1),
      rate = (H.turn.slow + (H.turn.fast - H.turn.slow) * Math.sqrt(quick)) * dt,
      off = wrapAngle(c.yaw - h.yaw);
    h.yaw = wrapAngle(h.yaw + clamp(off * Math.min(1, 5 * dt), -rate, rate));
  }
  const spurred = c.sprint && h.ask === paces.length - 1 && h.wind > 0 && !flying;
  h.wind = clamp(h.wind + (spurred ? -dt / H.spurt : dt / H.rest), 0, 1);
  if (!flying) {
    // A hurt horse has less to give.
    const want = (paces[h.ask] + (spurred ? H.spur : 0)) * (0.75 + 0.25 * clamp(h.hp / 60, 0, 1)),
      d = want - h.speed;
    h.speed += clamp(d, -H.ease * dt, H.quicken * dt);
    if (c.mantle && h.speed > H.leapFrom) leap(o, h, H.leap * (0.72 + 0.28 * Math.min(1, h.speed / 9)));
  }
  go(o, p, h, dt);
  sword(o, h, c);
}
function leap(o: Going, h: Horse, up: number) {
  h.air = 0;
  h.climb = up;
  h.leapt = o.tick;
}
function go(o: Going, p: Rider, h: Horse, dt: number) {
  const fx = Math.sin(h.yaw),
    fz = -Math.cos(h.yaw),
    was = rideGround(p.x, p.z, o.map),
    foot = was.y + (h.air ?? 0);
  let x = p.x + fx * h.speed * dt,
    z = p.z + fz * h.speed * dt;
  if (blocked(o.map, x, z, foot)) {
    // Along the wall if there is a way, or he stops short of it.
    if (!blocked(o.map, x, p.z, foot) && Math.abs(fx) > 0.35) z = p.z;
    else if (!blocked(o.map, p.x, z, foot) && Math.abs(fz) > 0.35) x = p.x;
    else {
      x = p.x;
      z = p.z;
      h.speed = 0;
      h.ask = 0;
    }
    h.speed *= Math.exp(-3 * dt);
  }
  const now = rideGround(x, z, o.map);
  if (h.air !== undefined) {
    const y = foot + h.climb! * dt - (H.gravity * dt * dt) / 2;
    h.climb! -= H.gravity * dt;
    if (y <= now.y && now.ditch) {
      // Short of the far side: he gets there on his knees, but he gets there.
      h.air = 0;
      h.climb = 2;
      h.speed *= H.scramble;
    } else if (y <= now.y) {
      h.air = h.climb = undefined;
      h.landed = o.tick;
    } else h.air = y - now.y;
  } else if (now.ditch) {
    // Nobody put him at it: he hops it as he can.
    h.speed = Math.max(3.4, h.speed * H.scramble);
    leap(o, h, 2.6);
  } else if (now.y < was.y - 0.2 && h.speed > 6) {
    h.air = was.y - now.y;
    h.climb = 0;
    h.leapt = o.tick;
  }
  h.run += Math.hypot(x - p.x, z - p.z);
  p.vx = (x - p.x) / dt;
  p.vz = (z - p.z) / dt;
  p.x = x;
  p.z = z;
  p.y = now.y + (h.air ?? 0) + H.saddle;
}
function sword(o: Going, h: Horse, c: Command) {
  if (h.cut && o.tick - h.cut.at >= H.cutTicks) h.cut = undefined;
  if (h.low || !c.fire) {
    h.point = undefined;
    return;
  }
  if (h.speed > H.pointFrom) {
    h.point = true;
    h.cut = undefined;
    return;
  }
  h.point = undefined;
  // To the side he looks; his sword hand when he looks straight on.
  h.cut ??= { at: o.tick, side: wrapAngle(c.yaw - h.yaw) < -0.12 ? -1 : 1 };
}
/** How far along the horse's jump is, 0 at the take-off to 1 as he lands. */
export function leapShare(h: Pick<Horse, "air" | "climb">) {
  if (h.air === undefined) return undefined;
  const down = Math.sqrt(Math.max(0, h.climb! * h.climb! + 2 * H.gravity * h.air)),
    whole = 2 * down;
  return whole > 0 ? clamp((down - h.climb!) / whole, 0, 1) : 1;
}
/** Whether the blade could touch someone here: how far he is off to the side and ahead of the rider, metres. */
export function bladeReaches(h: Pick<Horse, "cut" | "point">, tick: number, ahead: number, across: number, up: number) {
  // From over a trench he can lean down to the men in it.
  if (up < -2.4 || up > 1.4) return false;
  if (h.point) return ahead > -0.4 && ahead < 3.1 && Math.abs(across) < 1.8;
  if (!h.cut) return false;
  const age = tick - h.cut.at;
  if (age < H.cutHits[0] || age > H.cutHits[1]) return false;
  const side = across * h.cut.side;
  return side > -0.5 && side < 2.4 && ahead > -1.2 && ahead < 2.3;
}
/**
 * A round meant for the rider goes into his horse. Gives the share of the
 * wound he feels himself; nobody is shot out of the saddle, as his horse goes first.
 */
export function horseTakes(p: Pick<Soldier, "horse" | "hp">, amount: number, tick: number) {
  p.horse!.hp -= amount;
  p.horse!.hurtAt = tick;
  return p.hp < 30 ? 0 : 0.22;
}
