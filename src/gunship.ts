// A two-seater over the field and the gunner in her back seat: how her pilot
// flies her round, low past or high over the place he is sent, where the
// gunner's gun, eyes and bombs go, and what he may ask of the pilot. Shared by
// Eye in the Sky (src/missions/eye/plane.ts) and the turn at the gun a player
// earns in a battle (src/gunner-turn.ts). The page draws her and works out
// where a bomb would fall from here too.
import { angleDelta } from "./awareness";
import { grenadeGravity } from "./combat-rules";
import type { Command } from "./command";
import { eyeHeightOf } from "./crouch";
import type { V3 } from "./engine/vec";
import { aboard, airSway, gunnerEye, passing, ringGunRules } from "./flight/ring-gun";
import { groundHeight, type MapDefinition } from "./map";
import type { Plane } from "./missions/types";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { smokeHides } from "./smoke";
import { weaponProfile } from "./weapons";

type Flat = { x: number; z: number };
type Look = { yaw: number; pitch: number };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const gunshipRules = {
  // The two-seater's round: how wide, how high over the ground there and how fast (m/s).
  round: { radius: 46, height: 28, speed: 17 },
  // Pulled up out of the ground fire, and a low pass along the gunner's line.
  high: { radius: 62, height: 52, speed: 18 },
  pass: { height: 12, speed: 25, aside: 11, beyond: 34, seconds: 12, clear: 5 },
  // How fast she turns (radians a second), how quickly she gets into it, and how far she leans for it.
  turns: 0.8,
  eases: 0.05,
  leans: 0.85,
  climbs: 7,
  // How long a round stays where the gunner sent it.
  stays: 45 * 30,
  // Where he can send her: this far off, and once in so many ticks.
  reach: 190,
  orders: 12,
  // What he looks at his friends see: this near his line of sight, this far off, and for how long after.
  marks: { cone: 0.13, reach: 170, ticks: 12 * 30 },
  // How fast his gun may come round by itself to stay on what he looks at (radians a second), how near the car
  // on its way home he looks for it to keep up with that, and what is too near to be held on the low flight in.
  // He is not nailed to it, though: this much of the drift that turning with her would give is left in, and the
  // air sways the gun by so much (radians), over so many seconds.
  holds: { most: 1.3, car: 24, near: 35, slips: 0.1, sway: 0.007, over: 5.3 },
  rounds: 1200,
  kick: 0.45,
  bombEvery: 30,
  // How fast a bomb leaves the rack, and how far to the side it can be thrown.
  falls: 6,
  throws: 30,
  // A bomb this near one of his own men hurts him: he has been warned.
  ownReach: 6.5,
};
const R = gunshipRules;

/** What is kept of her course and of what the gunner asks for. */
export interface Course {
  /** The middle of her round, and until when it stays where the gunner sent it. */
  at: Flat;
  until?: number;
  /** Going round, along the gunner's line low down, or up out of the ground fire; and since when. The rest are Eye in the Sky's. */
  way: "in" | "round" | "pass" | "high" | "away" | "past";
  since: number;
  line?: Flat & { yaw: number };
  /** The highest thing on her way. */
  floor?: number;
  /** The gunner's keys that are down, and when he may ask for something again. */
  held: number;
  orderAt: number;
}

/** What the page needs of the aeroplane a gunner rides: `left` of her out of 100, and what is left of a fire aboard, 1 to 0. */
export interface Overhead {
  plane: Plane;
  way: Course["way"];
  bombs: number;
  left: number;
  fire: number;
}

// ---- Her pilot --------------------------------------------------------------

/** The heading that takes her onto the round about a place and keeps her there, the place always on her right. */
export function roundCourse(p: Flat, at: Flat, radius: number) {
  const x = p.x - at.x,
    z = p.z - at.z,
    out = Math.hypot(x, z) - radius;
  return Math.atan2(z, x) + Math.PI + clamp(Math.atan((out / radius) * 1.8), -0.8, 1.35);
}
/** The top of whatever stands on her way in the next second and a half. */
export function lieOfTheLand(g: Game, p: Plane) {
  let top = groundHeight(p.x, p.z, g.map);
  for (const ahead of [0, 13, 26, 39]) {
    const x = p.x + Math.sin(p.yaw) * ahead,
      z = p.z - Math.cos(p.yaw) * ahead,
      ground = groundHeight(x, z, g.map),
      from = { x, y: ground + 60, z },
      hit = g.collision.ray(from, { x, y: ground, z });
    top = Math.max(top, from.y - 60 * hit);
  }
  return top;
}

/** The course and height of a low pass along the gunner's line; at the end of it she goes round again. */
export function passCourse(g: Pick<Game, "tick">, own: Plane, e: Course) {
  const line = e.line!,
    x = Math.sin(line.yaw),
    z = -Math.cos(line.yaw),
    along = (own.x - line.x) * x + (own.z - line.z) * z,
    // How far to the right of her line she is: the place he looks at goes by on that side of her.
    aside = (own.x - line.x) * -z + (own.z - line.z) * x + R.pass.aside;
  if (along > R.pass.beyond || g.tick - e.since > R.pass.seconds * 30) e.way = "round";
  // Up again over the last of it.
  return { course: line.yaw - clamp(aside / 22, -0.9, 0.9), height: along > 8 ? R.round.height : R.pass.height };
}
/** The course of her round, or of her wider one high up. */
export const circleCourse = (own: Plane, e: Course) => roundCourse(own, e.at, e.way === "high" ? R.high.radius : R.round.radius);

/** One tick of her flight toward `course`, so high over the ground and so fast. */
export function steer(g: Game, own: Plane, e: Pick<Course, "floor">, course: number, height: number, speed: number) {
  const before = { x: own.x, y: own.y, z: own.z, yaw: own.yaw },
    pace = Math.hypot(own.vx, own.vz) * 30 || speed;
  const going = pace + clamp(speed - pace, -0.2, 0.2);
  const wants = clamp(angleDelta(own.yaw, course) * 1.6, -R.turns, R.turns) / 30,
    turn = own.turn + clamp(wants - own.turn, (-R.turns * R.eases) / 30, (R.turns * R.eases) / 30);
  own.yaw += turn;
  own.x += (Math.sin(own.yaw) * going) / 30;
  own.z -= (Math.cos(own.yaw) * going) / 30;
  if (g.tick % 3 === 0 || !e.floor) e.floor = lieOfTheLand(g, own);
  const ground = groundHeight(own.x, own.z, g.map),
    level = Math.max(ground + height, e.floor + R.pass.clear) + Math.sin(g.tick / 70) * 0.8,
    rate = clamp((level - own.y) * 0.8, -R.climbs, R.climbs) / 30;
  own.y += own.vy + clamp(rate - own.vy, -0.012, 0.012);
  // Never into a roof she has only just seen.
  own.y = Math.max(own.y, ground + 6);
  own.vx = own.x - before.x;
  own.vy = own.y - before.y;
  own.vz = own.z - before.z;
  own.turn = turn;
  const pitch = Math.atan2(own.vy * 30, going) * 0.6,
    roll = clamp(turn * 30 * R.leans, -0.75, 0.75);
  own.nod = pitch - own.pitch;
  own.lean = roll - own.roll;
  own.pitch = pitch;
  own.roll = roll;
  own.at = g.tick;
}

// ---- The gunner -------------------------------------------------------------

/** Where he sits, for a man standing there to have his eye at the gun. */
export function seatOf(own: Pick<Plane, "x" | "y" | "z" | "yaw" | "pitch" | "roll">, look: { yaw: number; pitch: number }): V3 {
  const eye = aboard(own, gunnerEye(own, look));
  return { x: own.x + eye.x, y: own.y + eye.y - eyeHeightOf(), z: own.z + eye.z };
}

type Pose = Pick<Plane, "at" | "x" | "y" | "z" | "vx" | "vy" | "vz" | "yaw" | "pitch" | "roll" | "turn">;
// Where she has just been, for each man at a gun: longer than any screen is let trail (maxRewindTicks in src/net/rewind.ts).
const flown = new WeakMap<Soldier, { own: Plane; poses: Pose[] }>();
const keptPoses = 20;
function keepPose(p: Soldier, own: Plane) {
  let kept = flown.get(p);
  if (kept?.own !== own) flown.set(p, (kept = { own, poses: [] }));
  if (kept.poses.at(-1)?.at === own.at) return;
  const { at, x, y, z, vx, vy, vz, yaw, pitch, roll, turn } = own;
  kept.poses.push({ at, x, y, z, vx, vy, vz, yaw, pitch, roll, turn });
  if (kept.poses.length > keptPoses) kept.poses.shift();
}
/**
 * His aeroplane as his screen showed her when he gave this tick's command.
 * She has flown on since, by metres on a slow line, and by a tick or two even
 * alone: what his sights rest on is judged from here, or every round would
 * land that far along her way from his reticle.
 */
export function planeOnScreen(g: Pick<Game, "tick" | "viewLag" | "screenTick" | "humanPlayerIds">, p: Soldier): Pose | undefined {
  // A bot at the gun aims from where he is.
  const poses = p.aloft && g.humanPlayerIds.includes(p.id) ? flown.get(p)?.poses : undefined;
  if (!poses?.length) return undefined;
  const tick = g.screenTick ?? g.tick - (g.viewLag.get(p.id) ?? 0),
    then = poses.find((q) => q.at >= tick) ?? poses[poses.length - 1],
    on = clamp(tick - then.at, -1, 1);
  return { ...then, x: then.x + then.vx * on, y: then.y + then.vy * on, z: then.z + then.vz * on, yaw: then.yaw + then.turn * on };
}
/** Where his eye was on his screen, and where the end of his barrel is now; nothing for a man at no such gun. */
export function gunOnRing(g: Game, p: Soldier, look: Look): { eye: V3; muzzle: V3 } | undefined {
  const shown = planeOnScreen(g, p);
  if (!shown) return undefined;
  const eye = seatOf(shown, look),
    up = eyeHeightOf(p),
    n = lineOf(look.yaw, look.pitch),
    over = lineOf(look.yaw, look.pitch + Math.PI / 2),
    out = ringGunRules.reach + ringGunRules.muzzle,
    at = (k: "x" | "y" | "z") => p[k] + n[k] * out - over[k] * ringGunRules.below;
  return { eye: { x: eye.x, y: eye.y + up, z: eye.z }, muzzle: { x: at("x"), y: at("y") + up, z: at("z") } };
}

/** Whether her own wings and pilot are in the way of his gun. */
export const wingInTheWay = (own: { yaw: number; pitch: number }, look: { yaw: number; pitch: number }) =>
  Math.abs(angleDelta(own.yaw, look.yaw)) < 0.5 && look.pitch - own.pitch < 0.42;

const lineOf = (yaw: number, pitch: number): V3 => ({
  x: Math.sin(yaw) * Math.cos(pitch),
  y: Math.sin(pitch),
  z: -Math.cos(yaw) * Math.cos(pitch),
});
/** The ground he looks at; nothing where he looks over it all. */
export function lookedAt(map: MapDefinition, eye: V3, yaw: number, pitch: number, reach = R.reach): V3 | undefined {
  const n = lineOf(yaw, Math.max(-1.1, Math.min(1.1, pitch)));
  for (let d = 4; d < reach; d += 3) {
    const x = eye.x + n.x * d,
      z = eye.z + n.z * d,
      ground = groundHeight(x, z, map);
    if (eye.y + n.y * d <= ground) return { x, y: ground, z };
  }
  return undefined;
}

/**
 * How fast his gun comes round by itself, in radians a second: it stays on the
 * ground he looks at while she carries him past it, so that his hand has only
 * the enemy's own steps to follow. (Turned with her instead, it is right for
 * the middle of her round alone; anyone beyond it slides off to the left.)
 * It slips a little all the same, and sways on the air: a gun on a ring in an
 * aeroplane, not a camera on rails.
 * Coming in low, what is close goes by too fast for that: there he looks out as he sits.
 */
export function gunHolds(
  map: MapDefinition,
  e: Pick<Course, "way">,
  own: Plane,
  eye: V3,
  look: { yaw: number; pitch: number },
  seconds: number,
  riding?: Flat & { vx: number; vz: number },
): { yaw: number; pitch: number } {
  const at = lookedAt(map, eye, look.yaw, look.pitch),
    sway = airSway(seconds, R.holds);
  if (!at) return sway;
  // The step of the search is coarse; the height of what it found is not.
  const up = eye.y - at.y,
    d = clamp(up / Math.tan(Math.max(0.02, -look.pitch)), 4, R.reach),
    x = Math.sin(look.yaw) * d,
    z = -Math.cos(look.yaw) * d,
    // On the way home he keeps up with the car, the more the nearer to it he looks.
    k = riding ? clamp(1.5 - Math.hypot(eye.x + x - riding.x, eye.z + z - riding.z) / R.holds.car, 0, 1) : 0,
    vx = (riding ? riding.vx * k : 0) - own.vx * 30,
    vz = (riding ? riding.vz * k : 0) - own.vz * 30,
    by = passing({ x, y: -up, z }, { x: vx, y: -own.vy * 30, z: vz }),
    held = e.way === "in" ? clamp((d - R.holds.near) / R.holds.near, 0, 1) : 1,
    // Only sideways: up and down it would lose the ground he looks at altogether.
    round = held * (1 - R.holds.slips);
  return {
    yaw: clamp(by.yaw, -R.holds.most, R.holds.most) * round + own.turn * 30 * (1 - round) + sway.yaw,
    pitch: clamp(by.pitch, -R.holds.most, R.holds.most) * held + sway.pitch,
  };
}

/**
 * A bomb let go now: he throws it out toward where he looks, as far as his arm
 * and her way take it. `at` is where it comes down, if no roof is in the way.
 * `shown`: where his screen had her as he let go, for it to fall in the ring he saw.
 */
export function bombFrom(map: MapDefinition, own: V3, yaw: number, pitch: number, shown: V3 = own): { from: V3; v: V3; at: V3 } {
  const from = { x: own.x, y: own.y - 1.6, z: own.z },
    look = lookedAt(map, { x: shown.x, y: shown.y, z: shown.z }, yaw, pitch) ?? {
      x: shown.x + Math.sin(yaw) * R.throws,
      y: 0,
      z: shown.z - Math.cos(yaw) * R.throws,
    },
    far = Math.max(0.01, Math.hypot(look.x - shown.x, look.z - shown.z)),
    k = Math.min(1, R.throws / far),
    x = shown.x + (look.x - shown.x) * k,
    z = shown.z + (look.z - shown.z) * k,
    y = groundHeight(x, z, map),
    drop = Math.max(1, from.y - y),
    t = (-R.falls + Math.sqrt(R.falls ** 2 + 2 * grenadeGravity * drop)) / grenadeGravity;
  return { from, v: { x: (x - from.x) / t, y: -R.falls, z: (z - from.z) / t }, at: { x, y, z } };
}

/** Lets one go toward where he looks. The caller keeps the count of them. */
export function dropBomb(g: Game, p: Soldier, own: Plane, c: Look) {
  const { from, v } = bombFrom(g.map, own, c.yaw, c.pitch, planeOnScreen(g, p)),
    bomb = {
      id: ++g.grenadeSequence,
      actor: p.id,
      team: p.team,
      ...from,
      vx: v.x,
      vy: v.y,
      vz: v.z,
      bornAt: g.tick,
      explodeAt: g.tick + 8 * 30,
      kind: "rifle" as const,
    };
  g.grenades.push(bomb);
  g.emit({
    type: "grenadeThrow",
    actor: p.id,
    grenade: bomb.id,
    from,
    velocity: v,
    explodeAt: bomb.explodeAt,
    launched: true,
  });
}

/** The enemies near his line of sight whom nothing hides from him. */
export function* inHisEye(g: Game, eye: V3, look: Look, foes: Iterable<Soldier>): Generator<Soldier> {
  const n = lineOf(look.yaw, look.pitch);
  for (const q of foes) {
    if (q.hp <= 0) continue;
    const at = { x: q.x, y: q.y + 1.2, z: q.z },
      x = at.x - eye.x,
      y = at.y - eye.y,
      z = at.z - eye.z,
      d = Math.hypot(x, y, z);
    if (d > R.marks.reach || (x * n.x + y * n.y + z * n.z) / d < Math.cos(R.marks.cone)) continue;
    if (smokeHides(g, eye, at) || g.collision.ray(eye, at) < 0.98) continue;
    yield q;
  }
}

export type PilotOrder = "circle" | "pass" | "high";
// What he asks of the pilot, once for each press.
export function askPilot(g: Game, e: Course, p: Soldier, own: Plane, c: Command): PilotOrder | undefined {
  // The keys are the soldier's own forward and back, turned by where he looks.
  const push = c.x * Math.sin(c.yaw) - c.z * Math.cos(c.yaw),
    now = (c.interact ? 1 : 0) | (push > 0.5 ? 2 : 0) | (push < -0.5 ? 4 : 0),
    pressed = now & ~e.held;
  e.held = now;
  if (!pressed || g.tick < e.orderAt || e.way === "in") return undefined;
  const eye = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z },
    asked = (what: PilotOrder) => {
      e.orderAt = g.tick + R.orders;
      e.since = g.tick;
      return what;
    };
  if (pressed & 4) {
    if (e.way === "high") return undefined;
    e.way = "high";
    return asked("high");
  }
  const at = lookedAt(g.map, eye, c.yaw, c.pitch);
  if (!at) return undefined;
  // Never sent off the field.
  const { width, depth } = g.map;
  e.at = { x: clamp(at.x, -width / 2, width / 2), z: clamp(at.z, -depth / 2, depth / 2) };
  e.until = g.tick + R.stays;
  if (pressed & 2) {
    e.way = "pass";
    e.line = { ...e.at, yaw: Math.atan2(e.at.x - own.x, own.z - e.at.z) };
    return asked("pass");
  }
  e.way = "round";
  return asked("circle");
}

/** She carries him: where he sits this tick, and the ring takes most of the gun's kick. */
export function sitAtGun(p: Soldier, own: Plane, look: Look) {
  keepPose(p, own);
  Object.assign(p, seatOf(own, look));
  p.vx = p.vz = 0;
  p.crouched = p.prone = false;
  p.fall = p.hop = p.mantle = p.melee = null;
  p.recoilPitch *= R.kick;
  p.recoilYaw *= R.kick;
}
/** Where he looks: never straight up or down. */
export const aboardLook = (c: Look): Look => ({ yaw: c.yaw, pitch: clamp(c.pitch, -1.1, 1.1) });

/** Sights, trigger and magazine for a man who is carried along: the rest of his tick is the machine's. */
export function gunAloft(g: Game, p: Soldier, c: Command) {
  p.triggerPressed = c.fire && !g.mission?.result;
  p.triggerHeld = c.fire;
  const profile = weaponProfile(p);
  if (p.reloadAt && g.tick >= p.reloadAt) {
    const n = Math.min(profile.magazine - p.ammo, p.reserve);
    p.ammo += n;
    p.reserve -= n;
    p.reloadAt = 0;
  } else if (!p.reloadAt && p.ammo < profile.magazine && p.reserve > 0 && (c.reload || p.ammo === 0)) {
    p.reloadAt = g.tick + profile.reloadTicks;
    g.emit({ type: "reload", actor: p.id });
  }
}
