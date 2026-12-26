// A soldier on a horse: how it answers the reins, jumps and is brought down.
// The same step runs on the room's side and on the rider's own screen
// (src/coop/prediction.ts), so it reads nothing but the ground, the clock and
// what the rider asks. What a mission does with riders is src/cavalry/charge.ts.
import type { Command } from "../command";
import { clamp, wrapAngle } from "../engine/vec";
import { groundHeight, hillHeight, type Box, type MapDefinition } from "../map";
import type { Soldier } from "../sim-types";

/** A place in a line: which way it rides, the pace it calls for to stay level, and where across the field it is. */
export interface Rail {
  yaw: number;
  speed: number;
  ask: number;
  z: number;
}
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
  /** Kept in his place while the lines ride together (`onRails`); free to go anywhere without it. */
  rail?: Rail;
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
  // In the line: metres he may drift to either side, how far he turns to do it, and what his rider's keys add to the pace.
  drift: 7,
  aside: 0.3,
  press: 1.5,
  // How far aside he looks for a way round what stands before him, radians.
  swerves: [0.4, 0.8, 1.2],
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
  // Over a ditch that runs on before him he turns for the nearest bank, no further off than this, and as fast as this at least.
  bank: 7,
  climbs: 3.4,
  // The highest thing he steps over, and half his width.
  step: 0.35,
  // The highest wall he jumps.
  clears: 1.12,
  half: 0.55,
  // Faster than this, whoever he touches goes under him.
  tramples: 1.2,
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

/**
 * Which way out of the ditch he is over: the nearest bank he can stand on, sooner one before him than
 * one behind. Undefined where there is none.
 */
export function wayOut(map: MapDefinition, p: { x: number; z: number }, yaw: number) {
  let best: number | undefined,
    least = Number.POSITIVE_INFINITY;
  for (let k = 0; k < 16; k++) {
    const off = wrapAngle((k * Math.PI) / 8),
      fx = Math.sin(yaw + off),
      fz = -Math.cos(yaw + off);
    for (let far = 0.5; far <= H.bank; far += 0.5) {
      const cost = far + Math.abs(off) * 1.2;
      if (cost >= least) break;
      const x = p.x + fx * far,
        z = p.z + fz * far,
        ground = rideGround(x, z, map);
      if (ground.ditch) continue;
      if (blocked(map, x, z, ground.y)) break;
      least = cost;
      best = wrapAngle(yaw + off);
      break;
    }
  }
  return best;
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

/** Metres to the next ditch or low wall before him that he can clear, as far as he goes in `seconds`. */
export function jumpAhead(map: MapDefinition, p: Pick<Rider, "x" | "z">, h: Horse, seconds: number) {
  if (h.speed <= H.leapFrom || h.air !== undefined) return undefined;
  const fx = Math.sin(h.yaw),
    fz = -Math.cos(h.yaw);
  for (let far = 0.5; far <= h.speed * seconds; far += 0.5) {
    const x = p.x + fx * far,
      z = p.z + fz * far,
      ground = rideGround(x, z, map);
    if (ground.ditch) return far;
    const wall = blocked(map, x, z, ground.y);
    if (wall) return (wall.baseY ?? 0) + wall.h - ground.y < H.clears ? far : undefined;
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
  const push = c.x * Math.sin(c.yaw) - c.z * Math.cos(c.yaw),
    rail = h.rail;
  if (rail) {
    h.ask = rail.ask;
    h.held = 0;
  } else if (Math.abs(push) > 0.3) {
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
      off = wrapAngle((rail ? onRails(rail, p, c) : c.yaw) - h.yaw);
    h.yaw = wrapAngle(h.yaw + clamp(off * Math.min(1, 5 * dt), -rate, rate));
  }
  // Down in a ditch, or as good as: he makes for the bank, whatever his rider would have.
  else if (h.speed < paces[3] && rideGround(p.x, p.z, o.map).ditch) {
    const out = wayOut(o.map, p, h.yaw),
      most = H.turn.slow * 2 * dt;
    if (out !== undefined) h.yaw = wrapAngle(h.yaw + clamp(wrapAngle(out - h.yaw), -most, most));
  }
  const spurred = c.sprint && h.ask === paces.length - 1 && h.wind > 0 && !flying;
  h.wind = clamp(h.wind + (spurred ? -dt / H.spurt : dt / H.rest), 0, 1);
  if (!flying) {
    // A hurt horse has less to give.
    const asked = rail ? Math.max(0, rail.speed + clamp(push, -1, 1) * Math.min(H.press, rail.speed * 0.3)) : paces[h.ask],
      want = (asked + (spurred ? H.spur : 0)) * (0.75 + 0.25 * clamp(h.hp / 60, 0, 1)),
      d = want - h.speed;
    h.speed += clamp(d, -H.ease * dt, H.quicken * dt);
    if (c.mantle && h.speed > H.leapFrom) leap(o, h, H.leap * (0.72 + 0.28 * Math.min(1, h.speed / 9)));
  }
  go(o, p, h, dt);
  sword(o, h, c);
}
/** Which way a horse in the line heads: on with the rest, and a little aside for a look or a key that way. */
function onRails(rail: Rail, p: Rider, c: Command) {
  const key = c.x * Math.cos(c.yaw) + c.z * Math.sin(c.yaw),
    look = wrapAngle(c.yaw - rail.yaw),
    // Looking well round is looking, not steering.
    glance = clamp(look, -0.5, 0.5) * clamp((1.2 - Math.abs(look)) / 0.7, 0, 1),
    across = (p.z - rail.z) * Math.sin(rail.yaw),
    aside = clamp(glance * 0.6 + key * H.aside, -H.aside, H.aside),
    room = clamp((H.drift - across * Math.sign(aside)) / 3, 0, 1),
    out = across - clamp(across, -H.drift, H.drift);
  return rail.yaw + aside * room - clamp(out * 0.1, -H.aside, H.aside);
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
  // Wherever he stands already, he may leave.
  if (blocked(o.map, x, z, foot) && !blocked(o.map, p.x, p.z, foot)) {
    // He goes round it by the side his rider looks to, or the other, and stops where there is no way.
    const side = wrapAngle(p.yaw - h.yaw) < 0 ? -1 : 1,
      step = h.speed * dt,
      way = H.swerves
        .flatMap((a) => [a * side, -a * side])
        .find((a) => !blocked(o.map, p.x + Math.sin(h.yaw + a) * step, p.z - Math.cos(h.yaw + a) * step, foot));
    x = p.x;
    z = p.z;
    if (way === undefined) h.speed = h.ask = 0;
    else {
      x += Math.sin(h.yaw + way) * step;
      z -= Math.cos(h.yaw + way) * step;
      h.yaw = wrapAngle(h.yaw + clamp(way, -H.turn.slow * dt, H.turn.slow * dt));
      if (h.speed > paces[2]) h.speed *= Math.exp(-3 * dt);
    }
  }
  const now = rideGround(x, z, o.map);
  if (h.air !== undefined) {
    const y = foot + h.climb! * dt - (H.gravity * dt * dt) / 2;
    h.climb! -= H.gravity * dt;
    if (y <= now.y && now.ditch) {
      // Short of the far side: he gets there on his knees, but he gets there.
      h.air = 0;
      h.climb = 2;
      h.speed = Math.max(H.climbs, h.speed * H.scramble);
    } else if (y <= now.y) {
      h.air = h.climb = undefined;
      h.landed = o.tick;
    } else h.air = y - now.y;
  } else if (now.ditch) {
    // Nobody put him at it: he hops it as he can.
    h.speed = Math.max(H.climbs, h.speed * H.scramble);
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
/** Whether any part of a horse, nose to tail, touches a man this far ahead, across and above the ground he gallops on. */
export const horseTouches = (h: Pick<Horse, "speed">, ahead: number, across: number, up: number, tall: number) =>
  h.speed > H.tramples && ahead > -1.2 && ahead < 1.75 && Math.abs(across) < 0.82 && up + tall > 0 && up < 1.9;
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
