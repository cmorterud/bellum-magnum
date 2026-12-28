// The aeroplanes of the Dawn Patrol: one flown a tick on, a round fired from one,
// and whether it met what the shooter's own screen showed him.
import { angleDelta } from "../../awareness";
import type { V3 } from "../../engine/vec";
import { airspace, landHeight } from "../../flight/land";
import { fly, handling, heading, type AeroplaneKind, type Flying } from "../../flight/model";
import type { Projectile, Soldier } from "../../sim-types";
import type { Game } from "../../simulation";
import type { FlightCrew, MissionEvent, MissionState, Plane } from "../types";
import { patrolRules as R, rails } from "./rules";

export const apart = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
/** A round in flight that passed within `size` of a place since the last tick, wherever it is going. */
export function struck(b: { x: number; y: number; z: number; vx: number; vy: number; vz: number }, at: V3, size: number) {
  const x = b.vx / 30,
    y = b.vy / 30,
    z = b.vz / 30,
    l = x * x + y * y + z * z || 1;
  const dx = at.x - b.x,
    dy = at.y - b.y,
    dz = at.z - b.z,
    u = Math.max(-1, Math.min(0, (dx * x + dy * y + dz * z) / l));
  return Math.hypot(dx - x * u, dy - y * u, dz - z * u) < size;
}
// ---- What a player's screen showed -------------------------------------------
// A co-op player aims at machines drawn from a moment ago, out of a machine that
// has flown on since: seven metres at a fifth of a second. So the mission keeps
// where they all were for the last half second, and a player's round is judged
// from where his own machine was on his screen, against the enemy as his screen
// had them, all the way along its flight (as src/lag-compensation.ts does on the ground).
export type Way = Pick<Plane, "id" | "x" | "y" | "z" | "vx" | "vy" | "vz" | "yaw" | "pitch" | "roll" | "turn">;
type Shown = { tick: number; planes: Way[] };
const pictures = new WeakMap<MissionState, Shown[]>();
export const sights = new WeakMap<Projectile, { lag: number; dx: number; dy: number; dz: number }>();
const keptPictures = 20;
export function keepPicture(m: MissionState, tick: number) {
  let kept = pictures.get(m);
  if (!kept) pictures.set(m, (kept = []));
  kept.push({
    tick,
    planes: m.planes!.map(({ id, x, y, z, vx, vy, vz, yaw, pitch, roll, turn }) => ({ id, x, y, z, vx, vy, vz, yaw, pitch, roll, turn })),
  });
  if (kept.length > keptPictures) kept.shift();
}
/** A machine as it stood at `tick`, between ticks too, or a tick on from the last one kept. */
export function shownAt(m: MissionState, now: Way, tick: number): Way {
  const kept = pictures.get(m) ?? [],
    then = kept.find((q) => q.tick >= tick) ?? kept.at(-1),
    was = then?.planes.find((q) => q.id === now.id);
  if (!then || !was) return now;
  const on = Math.max(-1, Math.min(1, tick - then.tick));
  return { ...was, x: was.x + was.vx * on, y: was.y + was.vy * on, z: was.z + was.vz * on, yaw: was.yaw + was.turn * on };
}
/** Where to shoot so that a round and what it is meant for meet. */
export function lead(from: V3, own: { vx: number; vy: number; vz: number }, to: V3 & { vx: number; vy: number; vz: number }): V3 {
  let t = apart(from, to) / R.muzzle;
  let at = { x: to.x, y: to.y, z: to.z };
  for (let i = 0; i < 2; i++) {
    // Rounds carry the way of the machine that fires them.
    at = { x: to.x + (to.vx - own.vx) * 30 * t, y: to.y + (to.vy - own.vy) * 30 * t, z: to.z + (to.vz - own.vz) * 30 * t };
    t = apart(from, at) / R.muzzle;
  }
  return at;
}
/** Whose a round is when no player fired it: the enemy's, or one of the squadron's. */
export const enemy = -1;
export const mate = -2;
export function shoot(
  g: Game,
  from: V3,
  way: { yaw: number; pitch: number },
  spread: number,
  carried: Pick<Plane, "vx" | "vy" | "vz"> | undefined,
  damage: number,
  actor: number,
  weaponId = actor === enemy ? "Machine gun fire" : "Vickers",
) {
  const n = heading({ yaw: way.yaw + (g.random() + g.random() - 1) * spread, pitch: way.pitch + (g.random() + g.random() - 1) * spread }),
    v = {
      vx: n.x * R.muzzle + (carried ? carried.vx * 30 : 0),
      vy: n.y * R.muzzle + (carried ? carried.vy * 30 : 0),
      vz: n.z * R.muzzle + (carried ? carried.vz * 30 : 0),
    };
  const round: Projectile = {
    origin: { ...from },
    weapon: "machineGun",
    weaponId,
    id: ++g.projectileSequence,
    damage,
    actor,
    team: actor === enemy ? "red" : "blue",
    ...from,
    ...v,
    remaining: R.reach,
    bornAt: g.tick,
  };
  g.projectiles.push(round);
  return round;
}
/** One of the crew's own guns: fired from where she is now, judged from where his screen had her. */
export function crewShot(
  g: Game,
  m: MissionState,
  p: Soldier,
  own: Plane,
  gun: { damage: number; spread: number; weaponId: string },
  lay: (seen: Way) => { from: V3; way: { yaw: number; pitch: number } },
) {
  const lag = g.viewLag.get(p.id) ?? 0,
    seen = shownAt(m, own, g.tick - lag),
    { from, way } = lay(seen),
    // She has yet to fly this tick; by the time the round is seen she will have.
    at = { x: own.x + own.vx, y: own.y + own.vy, z: own.z + own.vz };
  const round = shoot(g, { x: at.x + from.x, y: at.y + from.y, z: at.z + from.z }, way, gun.spread, seen, gun.damage, p.id, gun.weaponId);
  if (lag) sights.set(round, { lag, dx: seen.x - at.x, dy: seen.y - at.y, dz: seen.z - at.z });
  p.lastShotAt = g.tick;
  return round;
}
export const burst = (g: Game, kind: Extract<MissionEvent, { phase: "burst" }>["kind"], at: V3) =>
  g.emit({ type: "mission", phase: "burst", kind, at: { x: at.x, y: at.y, z: at.z } });

/** Puts a machine where it has to be this tick, and the way it goes there. */
export function setPlane(p: Plane, to: V3 & { yaw: number; pitch: number }, tick: number) {
  const near = apart(p, to) < 12;
  Object.assign(p, {
    vx: near ? to.x - p.x : 0,
    vy: near ? to.y - p.y : 0,
    vz: near ? to.z - p.z : 0,
    ...to,
    roll: 0,
    turn: 0,
    nod: 0,
    lean: 0,
    at: tick,
  });
}
export function newPlane(id: number, side: Plane["side"], kind: AeroplaneKind, at: V3 & { yaw: number }, hp: number, tick: number): Plane {
  return {
    id,
    side,
    kind,
    x: at.x,
    y: at.y,
    z: at.z,
    yaw: at.yaw,
    pitch: 0,
    roll: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    turn: 0,
    nod: 0,
    lean: 0,
    at: tick,
    hp,
  };
}
/** Told to everybody, or for one crew to hear in their own way. */
export const news = (g: Game, what: Extract<MissionEvent, { phase: "air" }>["news"], count?: number, crew?: Pick<FlightCrew, "id">) =>
  g.emit({ type: "mission", phase: "air", news: what, ...(count === undefined ? {} : { count }), ...(crew ? { crew: crew.id } : {}) });
/** Flies one of the mission's machines a tick on, and notes how it moved so that a screen can draw it in between. */
export function advance(
  p: Plane,
  f: Flying,
  aim: { yaw: number; pitch: number },
  kind: AeroplaneKind,
  tick: number,
  as: Partial<(typeof handling)[AeroplaneKind]> = {},
) {
  const was = { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, roll: p.roll };
  const met = fly(f, aim, { ...handling[kind], ...as }, landHeight(f.x, f.z), 1 / 30);
  Object.assign(p, { x: f.x, y: f.y, z: f.z, yaw: f.yaw, pitch: f.pitch, roll: f.roll });
  p.vx = p.x - was.x;
  p.vy = p.y - was.y;
  p.vz = p.z - was.z;
  p.turn = angleDelta(was.yaw, p.yaw);
  p.nod = p.pitch - was.pitch;
  p.lean = p.roll - was.roll;
  p.at = tick;
  return met;
}
export const flying = (p: Plane, speed: number, throttle: number, ground = false): Flying => ({
  x: p.x,
  y: p.y,
  z: p.z,
  yaw: p.yaw,
  pitch: p.pitch,
  roll: p.roll,
  speed,
  throttle,
  ground,
});

// What the pilot asks of her, kept inside the air there is: out of the ground, under the cloud, and over the front.
export function safeAim(p: Plane, a: Pick<FlightCrew, "speed" | "throttle" | "ground">, aim: { yaw: number; pitch: number }) {
  const out = { ...aim };
  if (a.ground) return out;
  // With the engine well back he means to land; otherwise she won't be flown into the ground.
  if (a.throttle > 0.35) {
    const ahead = Math.max(
        landHeight(p.x, p.z),
        landHeight(p.x + p.vx * 60, p.z + p.vz * 60),
        landHeight(p.x + p.vx * 110, p.z + p.vz * 110),
      ),
      room = p.y - ahead - 9;
    out.pitch = Math.max(out.pitch, Math.min(0.5, -room / Math.max(30, a.speed * 1.35)));
  }
  const over = p.y - airspace.ceiling;
  if (over > -60) out.pitch = Math.min(out.pitch, Math.max(-0.2, -over / 160));
  if (Math.abs(p.x) > airspace.x || Math.abs(p.z) > airspace.z) out.yaw = Math.atan2(-p.x, p.z);
  return out;
}

/** Shot down: over on one side and into the ground. Returns whether he is still falling. */
export function falls(g: Game, m: MissionState, p: Plane) {
  const speed = `speed${p.id}`,
    f = flying(p, m.tally[speed] ?? 45, 0.2);
  f.roll += 0.05;
  f.ground = false;
  const met = advance(p, f, { yaw: p.yaw + 1.2, pitch: -0.9 }, p.kind!, g.tick);
  m.tally[speed] = f.speed;
  if (!met && p.y >= landHeight(p.x, p.z) + 3) return;
  burst(g, "crash", p);
  m.planes = m.planes!.filter((q) => q !== p);
  for (const k of ["speed", "rest", "for", "flees", "up", "rolls"]) delete m.tally[`${k}${p.id}`];
}
/** One of the players' machines is hit. */
export function hurt(g: Game, m: MissionState, c: FlightCrew, amount: number) {
  const { rails: together, crews } = m.air!;
  if (m.result || c.hp <= 0 || c.safe) return;
  const was = c.hp;
  // With their gunner out on the wing they can do nothing about it: it is for the other crew to.
  if (crews.length > 1 && (c.fire || c.engine)) amount *= R.fire.spared;
  // Nobody is shot down before he has had the stick.
  c.hp = Math.max(together ? Math.min(was, rails.floor) : 0, c.hp - amount);
  // Every so often something goes into the petrol tank.
  if (c.leak === undefined && !together && Math.floor(was / 28) > Math.floor(c.hp / 28) && c.hp > 0) {
    c.leak = 0;
    news(g, "leak", undefined, c);
  }
}
