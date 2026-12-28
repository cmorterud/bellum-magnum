// The two-seater of Eye in the Sky: her scripted pilot, who goes where the
// gunner sends him, and the gunner himself, who is the eye of the men on foot:
// whatever he looks at, they see through the fog. The page draws her from here
// too (src/render/eye-plane.ts), and works out from here where a bomb would fall.
import { angleDelta } from "../../awareness";
import type { Command } from "../../command";
import { grenadeGravity } from "../../combat-rules";
import { eyeHeightOf } from "../../crouch";
import type { V3 } from "../../engine/vec";
import { aboard, gunnerEye } from "../../flight/ring-gun";
import { dist, groundHeight, type MapDefinition } from "../../map";
import { smokeHides } from "../../smoke";
import type { Difficulty, Soldier } from "../../sim-types";
import type { Game } from "../../simulation";
import { enemies, gunAloft, onDifficulty, players } from "../crew";
import type { EyeState, MissionState, Plane } from "../types";
import { inFrom, wayIn } from "./ground";
import { eyeRules as R } from "./rules";

type Flat = { x: number; z: number };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const ours = (m: Pick<MissionState, "planes">) => m.planes?.find((p) => p.side === "ours");
/** The men on foot: the players, or the man who makes the run for a player alone. */
export const afoot = (g: Game) => players(g).filter((p) => !p.aloft);
export const observer = (g: Game) => players(g).find((p) => p.aloft && p.hp > 0);

export const newEye = (at: Flat): EyeState => ({
  at: { ...at },
  way: "in",
  since: 0,
  seen: [],
  marked: 0,
  held: 0,
  orderAt: 0,
  lost: 0,
  fire: 0,
});
/** She comes in from behind our own line; a squad that has been before sees the last of it. */
export const newPlane = (e: EyeState, map: MapDefinition, again = false): Plane => {
  const { x, z } = again ? inFrom.again : inFrom.first;
  e.leg = again ? 2 : 0;
  const to = wayIn[e.leg],
    yaw = Math.atan2(to.x - x, z - to.z),
    { speed } = R.opening;
  return {
    id: 1,
    side: "ours",
    kind: "brisfit",
    x,
    y: groundHeight(x, z, map) + R.opening.height + 8,
    z,
    yaw,
    pitch: 0,
    roll: 0,
    vx: (Math.sin(yaw) * speed) / 30,
    vy: 0,
    vz: (-Math.cos(yaw) * speed) / 30,
    turn: 0,
    at: 0,
  };
};

// ---- Her pilot --------------------------------------------------------------

/** The heading that takes her onto the round about a place and keeps her there, the place always on her right. */
export function roundCourse(p: Flat, at: Flat, radius: number) {
  const x = p.x - at.x,
    z = p.z - at.z,
    out = Math.hypot(x, z) - radius;
  return Math.atan2(z, x) + Math.PI + clamp(Math.atan((out / radius) * 1.8), -0.8, 1.35);
}
/** The top of whatever stands on her way in the next second and a half. */
function lieOfTheLand(g: Game, p: Plane) {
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

/** The last of it: low over the car at the railhead. */
export function flyPast(g: Game, m: MissionState, at: Flat) {
  const e = m.eye!;
  if (e.way === "past") return;
  Object.assign(e, { way: "past", since: g.tick, leg: 0, fire: 0, line: { x: at.x, z: at.z, yaw: 0 } });
}
/** Her flight, a tick of it. */
export function fly(g: Game, m: MissionState) {
  const e = m.eye!,
    own = ours(m)!,
    men = afoot(g).filter((p) => p.hp > 0);
  if (men.length) {
    const x = men.reduce((s, p) => s + p.x, 0) / men.length,
      z = men.reduce((s, p) => s + p.z, 0) / men.length;
    if (e.until !== undefined && (g.tick > e.until || Math.hypot(x - e.at.x, z - e.at.z) > R.strays)) e.until = undefined;
    if (e.until === undefined) {
      // A little ahead of them, on the enemy's side.
      const k = (m.stage === "home" ? R.chases : R.follows) / 30;
      e.at.x += (x + 12 - e.at.x) * k;
      e.at.z += (z - e.at.z) * k;
    }
  }
  const spent = g.tick - e.since;
  let course: number,
    { height, speed } = e.way === "in" ? R.opening : R[e.way];
  if (e.way === "pass") {
    const line = e.line!,
      x = Math.sin(line.yaw),
      z = -Math.cos(line.yaw),
      along = (own.x - line.x) * x + (own.z - line.z) * z,
      // How far to the right of her line she is: the place he looks at goes by on that side of her.
      aside = (own.x - line.x) * -z + (own.z - line.z) * x + R.pass.aside;
    course = line.yaw - clamp(aside / 22, -0.9, 0.9);
    if (along > R.pass.beyond || spent > R.pass.seconds * 30) e.way = "round";
    // Up again over the last of it.
    if (along > 8) height = R.round.height;
  } else if (e.way === "in") {
    while (e.leg! < wayIn.length - 1 && Math.hypot(own.x - wayIn[e.leg!].x, own.z - wayIn[e.leg!].z) < 20) e.leg!++;
    const to = wayIn[e.leg!];
    course = Math.atan2(to.x - own.x, own.z - to.z);
  } else if (e.way === "past") {
    // Home, and once more over their heads.
    const to = e.line!;
    course = Math.hypot(to.x - own.x, to.z - own.z) < 12 || e.leg ? own.yaw : Math.atan2(to.x - own.x, own.z - to.z);
    if (Math.hypot(to.x - own.x, to.z - own.z) < 12) e.leg = 1;
    if (e.leg) height = R.round.height;
  } else if (e.way === "away") {
    course = Math.hypot(own.x, own.z) > R.farthest ? roundCourse(own, { x: -R.farthest, z: 0 }, 40) : -Math.PI / 2;
  } else course = roundCourse(own, e.at, e.way === "high" ? R.high.radius : R.round.radius);

  const before = { x: own.x, y: own.y, z: own.z, yaw: own.yaw },
    pace = Math.hypot(own.vx, own.vz) * 30 || speed;
  speed = pace + clamp(speed - pace, -0.2, 0.2);
  const wants = clamp(angleDelta(own.yaw, course) * 1.6, -R.turns, R.turns) / 30,
    turn = own.turn + clamp(wants - own.turn, (-R.turns * R.eases) / 30, (R.turns * R.eases) / 30);
  own.yaw += turn;
  own.x += (Math.sin(own.yaw) * speed) / 30;
  own.z -= (Math.cos(own.yaw) * speed) / 30;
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
  const pitch = Math.atan2(own.vy * 30, speed) * 0.6,
    roll = clamp(turn * 30 * R.leans, -0.75, 0.75);
  own.nod = pitch - own.pitch;
  own.lean = roll - own.roll;
  own.pitch = pitch;
  own.roll = roll;
  own.at = g.tick;
  burn(g, m, e);
  return own;
}

// Hit too often, she catches fire and makes for home till it is out; there is an end to how often she can.
function burn(g: Game, m: MissionState, e: EyeState) {
  if (m.result) return;
  if (e.way !== "away") {
    if (e.way === "in" || e.way === "past" || m.tally.plane > 0 || e.lost >= onDifficulty(g, R.drivenOff)) return;
    e.way = "away";
    e.since = g.tick;
    e.lost++;
    e.fire = 1;
    m.tally.plane = 1;
    g.emit({ type: "mission", phase: "eye", news: "fire" });
    return;
  }
  e.fire = Math.max(0, e.fire - 1 / (R.away.burns * 30));
  if (e.fire > 0) return;
  e.way = "round";
  e.until = undefined;
  m.tally.plane = R.away.back;
  g.emit({ type: "mission", phase: "eye", news: "back" });
}
/** How much of what is shot at her finds her, by how she is flying. */
export const exposed = (e: EyeState) => (e.way === "pass" ? R.flakShare.pass : e.way === "high" ? R.flakShare.high : 1);

// ---- The gunner -------------------------------------------------------------

/** Where he sits, for a man standing there to have his eye at the gun. */
export function seatOf(own: Plane, look: { yaw: number; pitch: number }): V3 {
  const eye = aboard(own, gunnerEye(own, look));
  return { x: own.x + eye.x, y: own.y + eye.y - eyeHeightOf(), z: own.z + eye.z };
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
  e: Pick<EyeState, "way">,
  own: Plane,
  eye: V3,
  look: { yaw: number; pitch: number },
  seconds: number,
  riding?: Flat & { vx: number; vz: number },
): { yaw: number; pitch: number } {
  const at = lookedAt(map, eye, look.yaw, look.pitch),
    // Two slow swings that never fall in step, so it wanders and pulls to neither side.
    swing = (over: number) => ((R.holds.sway * 2 * Math.PI) / over) * Math.cos((seconds * 2 * Math.PI) / over),
    sway = { yaw: swing(R.holds.over), pitch: 0.6 * swing(R.holds.over * 0.63) };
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
    out = (x * vx + z * vz) / d,
    far = d * d + up * up,
    held = e.way === "in" ? clamp((d - R.holds.near) / R.holds.near, 0, 1) : 1,
    // Only sideways: up and down it would lose the ground he looks at altogether.
    round = held * (1 - R.holds.slips);
  return {
    yaw: clamp((x * vz - z * vx) / (d * d), -R.holds.most, R.holds.most) * round + own.turn * 30 * (1 - round) + sway.yaw,
    pitch: clamp((up * out - d * own.vy * 30) / far, -R.holds.most, R.holds.most) * held + sway.pitch,
  };
}

/**
 * A bomb let go now: he throws it out toward where he looks, as far as his arm
 * and her way take it. `at` is where it comes down, if no roof is in the way.
 */
export function bombFrom(map: MapDefinition, own: Plane, yaw: number, pitch: number): { from: V3; v: V3; at: V3 } {
  const from = { x: own.x, y: own.y - 1.6, z: own.z },
    look = lookedAt(map, { x: own.x, y: own.y, z: own.z }, yaw, pitch) ?? {
      x: own.x + Math.sin(yaw) * R.throws,
      y: 0,
      z: own.z - Math.cos(yaw) * R.throws,
    },
    far = Math.max(0.01, Math.hypot(look.x - from.x, look.z - from.z)),
    k = Math.min(1, R.throws / far),
    x = from.x + (look.x - from.x) * k,
    z = from.z + (look.z - from.z) * k,
    y = groundHeight(x, z, map),
    drop = Math.max(1, from.y - y),
    t = (-R.falls + Math.sqrt(R.falls ** 2 + 2 * grenadeGravity * drop)) / grenadeGravity;
  return { from, v: { x: (x - from.x) / t, y: -R.falls, z: (z - from.z) / t }, at: { x, y, z } };
}

function dropBomb(g: Game, m: MissionState, p: Soldier, own: Plane, c: Command) {
  m.tally.bombs--;
  m.tally.bombAt = g.tick + R.bombEvery;
  const { from, v } = bombFrom(g.map, own, c.yaw, c.pitch),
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

// Everyone near his line of sight is marked for his friends below.
function mark(g: Game, e: EyeState, p: Soldier) {
  e.seen = e.seen.filter(([id, until]) => until > g.tick && g.players[id].hp > 0);
  const eye = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z },
    n = lineOf(p.yaw, p.pitch);
  for (const q of enemies(g)) {
    if (q.hp <= 0) continue;
    const at = { x: q.x, y: q.y + 1.2, z: q.z },
      x = at.x - eye.x,
      y = at.y - eye.y,
      z = at.z - eye.z,
      d = Math.hypot(x, y, z);
    if (d > R.marks.reach || (x * n.x + y * n.y + z * n.z) / d < Math.cos(R.marks.cone)) continue;
    if (smokeHides(g, eye, at) || g.collision.ray(eye, at) < 0.98) continue;
    const had = e.seen.find(([id]) => id === q.id),
      until = g.tick + R.marks.ticks;
    if (had) had[1] = until;
    else {
      e.seen.push([q.id, until]);
      e.marked++;
      g.emit({ type: "mission", phase: "marked", actor: q.id });
    }
  }
}
/** Whether the gunner has shown the others this man. */
export const seenFromAbove = (m: Pick<MissionState, "eye">, id: number, tick: number) =>
  !!m.eye?.seen.some(([who, until]) => who === id && until > tick);

// What he asks of the pilot, once for each press.
function send(g: Game, m: MissionState, e: EyeState, p: Soldier, own: Plane, c: Command) {
  // The keys are the soldier's own forward and back, turned by where he looks.
  const push = c.x * Math.sin(c.yaw) - c.z * Math.cos(c.yaw),
    now = (c.interact ? 1 : 0) | (push > 0.5 ? 2 : 0) | (push < -0.5 ? 4 : 0),
    pressed = now & ~e.held;
  e.held = now;
  if (e.way === "away") {
    if (c.interact) e.fire = Math.max(0, e.fire - 1 / (R.away.beats * 30));
    return;
  }
  if (!pressed || g.tick < e.orderAt || e.way === "in") return;
  const eye = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z },
    news = (what: "circle" | "pass" | "high") => {
      e.orderAt = g.tick + R.orders;
      e.since = g.tick;
      g.emit({ type: "mission", phase: "eye", news: what });
    };
  if (pressed & 4) {
    if (e.way === "high") return;
    e.way = "high";
    return news("high");
  }
  const at = lookedAt(g.map, eye, c.yaw, c.pitch);
  if (!at) return;
  // Never sent off the field.
  const { width, depth } = g.map;
  e.at = { x: clamp(at.x, -width / 2, width / 2), z: clamp(at.z, -depth / 2, depth / 2) };
  e.until = g.tick + R.stays;
  if (pressed & 2) {
    e.way = "pass";
    e.line = { ...e.at, yaw: Math.atan2(e.at.x - own.x, own.z - e.at.z) };
    return news("pass");
  }
  e.way = "round";
  news("circle");
}

/** The whole of his tick: she carries him, and he has the gun, the bombs, his eyes and the pilot's ear. */
export function rideGun(g: Game, m: MissionState, p: Soldier, c: Command) {
  const own = ours(m),
    e = m.eye;
  if (!own || !e) return;
  const look = { yaw: c.yaw, pitch: Math.max(-1.1, Math.min(1.1, c.pitch)) };
  Object.assign(p, seatOf(own, look));
  p.vx = p.vz = 0;
  p.hp = 100;
  p.crouched = p.prone = false;
  p.fall = p.hop = p.mantle = p.melee = null;
  // The gun's ring takes most of its kick.
  p.recoilPitch *= R.kick;
  p.recoilYaw *= R.kick;
  if (!m.result) send(g, m, e, p, own, c);
  // Both hands on the fire, or the wing in front of the muzzle.
  // And no shooting over the heads of our own trench.
  if (e.way === "in" || (e.way === "away" && c.interact) || wingInTheWay(own, look)) c.fire = false;
  gunAloft(g, p, c);
  if (m.result) return;
  if (g.tick % 3 === 0) mark(g, e, p);
  if (c.grenade && m.tally.bombs > 0 && g.tick >= m.tally.bombAt && e.way !== "away" && e.way !== "in") dropBomb(g, m, p, own, c);
}

/** How near a place is to any of the men on foot. */
export const nearMen = (g: Game, s: Flat) => Math.min(...afoot(g).map((p) => dist(p, s)));
/** How many of them come for so many men on foot: what the level says for one, and a fifth more for each beside him. */
export const forFoot = (g: Game, by: Record<Difficulty, number>) =>
  Math.round(onDifficulty(g, by) * (1 + 0.2 * Math.max(0, afoot(g).length - 1)));
