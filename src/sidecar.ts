// The patrol car (Sawmill Valley's run vehicle): an open light car on a
// Model T style chassis, three aboard. The driver steers and can't shoot;
// the passenger beside him rides with his own rifle; the gunner stands in
// the back at a pedestal light machine gun that turns all the way round,
// walking round the pedestal as it turns. Its rounds clear the front seats.
// A flag carrier may ride either passenger place but never drives.
//
// A player drives toward where he looks: forward runs the car the way the
// camera faces, and the car turns to it at its own rate (Command.drive.toward).
// Bots steer the wheel directly. Over a crest at speed it leaves the ground
// for a moment and comes down on its springs.
//
// Each side keeps one at its shed (MapDefinition.motorcycles; the code keeps
// its first name, sidecar, throughout). It is fast on the road, slower off
// it, crawls through water, and can't climb steep slopes. Rounds that hit the
// car wear it down and a grenade under it wrecks it; riders sit in the open
// and are shot like anyone else. A wreck, or a car left alone away from its
// shed, is back at the shed after a while.
//
// The car's frame: f forward, s to the right, as src/tanks.ts. Its position
// is the middle of the chassis, between the axles, on the ground.
import { carGunReloadTicks } from "./lmg-rules";
import { carriedFlag } from "./ctf";
import type { ExplosionProfile } from "./destruction";
import { factionFor, factions } from "./loadouts";
import { bodyBlocked, bodyBlocker, dist, groundHeight, supportBox, supportHeight, type Box, type MapDefinition } from "./map";
import type { Vec, V3 } from "./engine/vec";
import type { DamageDetails } from "./combat-history";
import type { Game } from "./simulation";
import { projectileRange } from "./combat-rules";
import type { Projectile, Soldier, Team } from "./sim-types";
import { idle, type Command } from "./command";
import { weaponAim } from "./recoil";
import { streamWater } from "./streams";
import { weaponProfile } from "./weapons";

export const sidecarRules = {
  // Top speeds, m/s: on a road, across country, in water, in reverse.
  road: 20,
  field: 15,
  water: 3,
  reverse: 6,
  accel: 7,
  brake: 10,
  coast: 1.8,
  // Sideways grip, m/s² the tyres can pull the car round with (on a road,
  // across country, in water), and how much harder they bite as it slides
  // (per m/s of slide). A fast turn asks for more: the tail steps out and the
  // car drifts, scrubbing off speed, like an arena buggy (Cody: "more
  // slippery", "like Halo trial"). Slow turns stay planted.
  grip: { road: 10, field: 8, water: 3 },
  slideBite: 4,
  slideScrub: 0.35,
  // Across a hillside: gravity pulls the car down the slope sideways; the
  // tyres hold it to `holdRoll` (radians of lean) and lose their grip by
  // `slipRoll`, so it slides off a slope too steep to cross instead of
  // driving along it on its side.
  holdRoll: 0.42,
  slipRoll: 0.62,
  // Wheelbase and the steering lock, radians.
  wheelbase: 2.5,
  steer: 0.6,
  steerRate: 3,
  maxYawRate: 1.9,
  // Driving toward the camera: wheel lock per radian off the wanted heading.
  aimSteer: 2.2,
  // Off the ground: gravity, m/s², and a landing harder than this, m/s, shakes the riders.
  gravity: 13,
  hardLanding: 8,
  // Gravity's pull along a slope, and the steepest grade it climbs at all.
  slopePull: 8,
  maxGrade: 0.55,
  // The outline, from the chassis's middle.
  front: 1.8,
  back: 1.8,
  left: 0.8,
  right: 0.8,
  // Half the track, the wheels' distance from the middle line.
  track: 0.7,
  // Low walls and logs it rolls over, metres.
  clearance: 0.3,
  // Caught on something with the throttle held this long, s, it eases out
  // at this speed, m/s, to the nearest clear spot within this reach, m.
  freeAfter: 1.2,
  freeSpeed: 2.5,
  freeReach: 6,
  hp: 240,
  // Share of a round's damage the machine takes.
  bulletShare: 0.4,
  blastWeight: 1.6,
  // A crash harder than this, m/s, damages the machine; harder still, its riders.
  crashSpeed: 6,
  hurtRidersAbove: 8,
  // Running down an enemy: from this speed, damage per m/s.
  runDownSpeed: 5,
  runDownDamage: 10,
  // Jumping off faster than this hurts.
  bailSpeed: 4,
  // A wreck is replaced at the shed after this long; a machine nobody rides
  // this far from its shed is fetched back after the idle time.
  respawnSeconds: 30,
  strandedSeconds: 45,
  strandedMetres: 20,
  boardRange: 2.2,
  // A flag carrier walking this close to a free passenger seat climbs on.
  carrierBoard: 1.3,
  /** A carrier this close to its own drop walks the rest; no climbing back on. */
  carrierHomeClear: 20,
  // The pedestal gun turns all the way round; it lays from this far down to this far up.
  gunDepress: 0.45,
  gunElevate: 0.5,
  // The gunner stands this far behind the pedestal, away from the muzzle.
  gunnerReach: 0.55,
  gunBelt: 97,
  gunReserve: 388,
  gunShotTicks: 3,
  gunReloadTicks: carGunReloadTicks,
};

export type SeatName = "driver" | "gunner" | "pillion";
export const seatNames: SeatName[] = ["driver", "gunner", "pillion"];
// Where each rider sits (his feet, in the car's frame and above its ground
// point). The pillion is the front passenger; the gunner's place is the
// pedestal's foot, and he stands round it opposite the muzzle (seatAt).
export const seatPlaces: Record<SeatName, { f: number; s: number; y: number }> = {
  driver: { f: 0.05, s: -0.36, y: 0.5 },
  pillion: { f: 0.05, s: 0.36, y: 0.5 },
  gunner: { f: -1.15, s: 0, y: 0.72 },
};
// The gun's pivot atop the pedestal in the back, above the front riders' heads.
export const gunPivot = { f: -1.15, s: 0, y: 2.02 };

export interface MapMotorcycle extends Vec {
  team: Team;
  yaw: number;
}
export interface Sidecar extends V3 {
  id: number;
  team: Team;
  name: string;
  // Its shed: an index into MapDefinition.motorcycles.
  shed: number;
  yaw: number;
  pitch: number;
  roll: number;
  previous: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };
  speed: number;
  steer: number;
  travel: number;
  hp: number;
  state: "ready" | "wreck";
  wreckedAt?: number;
  // Last tick anyone sat on it.
  riddenAt: number;
  seats: Partial<Record<SeatName, number>>;
  // The driver's throttle and steering, applied at the start of the next tick.
  input: { throttle: number; turn: number };
  // Sideways speed, m/s to the right, while it slides (undefined when planted).
  slip?: number;
  // Rising speed off the ground, m/s, while airborne (undefined on its wheels),
  // and the climb it was making along the ground the last tick.
  air?: number;
  climb?: number;
  // Ticks the driver has held the throttle without the car going anywhere,
  // and the clear spot it is easing to when it has come to rest caught on
  // something (sim only, not sent to co-op clients).
  stuck?: number;
  freeing?: { x: number; z: number; yaw: number };
  home: { x: number; z: number; yaw: number };
  aimYaw: number;
  aimPitch: number;
  gun: { ammo: number; reserve: number; nextShot: number; reloadAt: number; weaponId: string; firedAt: number };
  // How hard the engine works, 0 idle to 1 flat out: presentation only.
  effort: number;
  hitAt: number;
}
export type SidecarEvent = {
  type: "sidecar";
  sidecar: number;
  team: Team;
  phase: "spawn" | "board" | "exit" | "crash" | "wreck" | "runDown" | "hit" | "land";
  actor?: number;
  seat?: SeatName;
  at: V3;
  speed?: number;
};
type Hurt = (p: Soldier, amount: number, source: number, team: Team | null, details: DamageDetails) => void;
export interface SidecarState {
  list: Sidecar[];
  sequence: number;
  // Tick each shed's next machine is due, by index into map.motorcycles.
  due: number[];
  hurt: Hurt;
}

export const createSidecars = (hurt: Hurt): SidecarState => ({ list: [], sequence: 0, due: [], hurt });
export const supportsSidecars = (map: Pick<MapDefinition, "motorcycles">) => !!map.motorcycles?.length;

const forwardOf = (yaw: number) => ({ x: Math.sin(yaw), z: -Math.cos(yaw) });
const rightOf = (yaw: number) => ({ x: Math.cos(yaw), z: Math.sin(yaw) });
export function toWorld(b: { x: number; z: number; yaw: number }, f: number, s: number): Vec {
  const fw = forwardOf(b.yaw),
    r = rightOf(b.yaw);
  return { x: b.x + fw.x * f + r.x * s, z: b.z + fw.z * f + r.z * s };
}
export function toLocal(b: { x: number; z: number; yaw: number }, p: Vec) {
  const dx = p.x - b.x,
    dz = p.z - b.z,
    fw = forwardOf(b.yaw),
    r = rightOf(b.yaw);
  return { f: dx * fw.x + dz * fw.z, s: dx * r.x + dz * r.z };
}
/** A rider's seat in the world, his feet. */
export function seatAt(b: Sidecar, seat: SeatName): V3 {
  let place = seatPlaces[seat];
  if (seat === "gunner") {
    const rel = b.aimYaw - b.yaw,
      reach = sidecarRules.gunnerReach;
    place = { ...place, f: place.f - Math.cos(rel) * reach, s: place.s - Math.sin(rel) * reach };
  }
  const at = toWorld(b, place.f, place.s);
  // Pitch lifts the seats ahead of the centre; roll the sidecar side.
  return { ...at, y: b.y + place.y - Math.sin(b.pitch) * place.f + Math.sin(b.roll) * place.s };
}
export function gunAt(b: Sidecar): V3 {
  const at = toWorld(b, gunPivot.f, gunPivot.s);
  return { ...at, y: b.y + gunPivot.y - Math.sin(b.pitch) * gunPivot.f + Math.sin(b.roll) * gunPivot.s };
}
/** The machine a soldier rides, and his seat. */
export function rideOf(g: Game, p: Pick<Soldier, "id" | "sidecar">) {
  if (p.sidecar === undefined) return undefined;
  const b = g.sidecars.list.find((o) => o.id === p.sidecar);
  if (!b) return undefined;
  const seat = seatNames.find((s) => b.seats[s] === p.id);
  return seat ? { bike: b, seat } : undefined;
}
const alive = (b: Sidecar) => b.state === "ready";

function heightAt(map: MapDefinition, x: number, z: number, near: number) {
  return supportHeight(x, z, map, near + 0.6, 0.3);
}
// The body's underside sample points (forward, right), corners and mid-sides.
const bodyPoints: [number, number][] = [];
for (const f of [-sidecarRules.back, 0, sidecarRules.front])
  for (const s of [-sidecarRules.left, 0, sidecarRules.right]) if (f || s) bodyPoints.push([f, s]);
/** Ground height, pitch and roll of the machine standing at a pose. */
export function sidecarPose(map: MapDefinition, x: number, z: number, yaw: number, near = groundHeight(x, z, map)) {
  const r = sidecarRules,
    at = (f: number, s: number) => {
      const w = toWorld({ x, z, yaw }, f, s);
      return heightAt(map, w.x, w.z, near);
    };
  const front = at(r.wheelbase / 2, 0),
    back = at(-r.wheelbase / 2, 0),
    left = at(0, -r.track),
    right = at(0, r.track);
  let y = Math.max(heightAt(map, x, z, near), (front + back) / 2);
  const pitch = Math.atan2(front - back, r.wheelbase),
    roll = Math.atan2(right - left, r.track * 2);
  // Ground rising under the body between the wheels (a hollow, the foot of
  // a bank): lift the car so no part of the body sinks into it.
  const tp = Math.tan(pitch),
    tr = Math.tan(roll);
  for (const [f, s] of bodyPoints) {
    const under = at(f, s) - (y + f * tp + s * tr + r.clearance);
    if (under > 0) y += under;
  }
  return { y, pitch, roll };
}

// The outline's sample points: corners and the middle of each edge.
function outline(x: number, z: number, yaw: number) {
  const r = sidecarRules,
    pts: Vec[] = [];
  for (const f of [-r.back, -r.back / 2, 0, r.front / 2, r.front])
    for (const s of [-r.left, (r.right - r.left) / 2, r.right])
      if (f !== 0 || s !== (r.right - r.left) / 2) pts.push(toWorld({ x, z, yaw }, f, s));
  return pts;
}
// What one sample point of the outline runs into: a ledge too high to roll
// up (a deck or slab standing well proud of the turf there; slopes are the
// pitch's business, not this) or a box at body height.
function pointBlocker(g: Game, p: Vec, y: number, reach = 0.12): unknown {
  const top = heightAt(g.map, p.x, p.z, y),
    turf = groundHeight(p.x, p.z, g.map);
  if (top - turf > 0.5 && top - y > 0.5) {
    return supportBox(p.x, p.z, g.map, top, 0.3) ?? "ledge";
  }
  return bodyBlocker(p.x, p.z, y + sidecarRules.clearance, reach, g.map, 1.1);
}
// The first thing the car's outline runs into at a pose: a ledge, a box,
// another car or a tank (undefined: clear).
function obstacleAt(g: Game, self: Sidecar, x: number, z: number, yaw: number, y: number): unknown {
  for (const p of outline(x, z, yaw)) {
    const hit = pointBlocker(g, p, y);
    if (hit !== undefined) return hit;
  }
  for (const o of g.sidecars.list) if (o !== self && Math.hypot(o.x - x, o.z - z) < 4.2 && carsOverlap({ x, z, yaw }, o)) return o;
  for (const t of g.tanks?.list ?? []) if (Math.hypot(t.x - x, t.z - z) < 6) return t;
  return undefined;
}
// The outline sampled every third of a metre or so, so a box corner can't
// sit between the points.
const denseOutline: [number, number][] = [];
{
  const r = sidecarRules;
  for (let i = 0; i <= 10; i++) {
    const f = -r.back + ((r.front + r.back) * i) / 10;
    for (const s of [-r.left, 0, r.right]) denseOutline.push([f, s]);
  }
  for (const f of [-r.back, r.front]) for (const s of [-r.left / 2, r.right / 2]) denseOutline.push([f, s]);
}
// How deep the car stands in things at a pose: the dense points caught,
// plus one for each car or tank it overlaps, and the things themselves.
function overlapAt(g: Game, self: Sidecar, x: number, z: number, yaw: number, y: number, reach = 0.12) {
  const things = new Set<unknown>();
  let count = 0;
  for (const [f, s] of denseOutline) {
    const hit = pointBlocker(g, toWorld({ x, z, yaw }, f, s), y, reach);
    if (hit !== undefined) {
      count++;
      things.add(hit);
    }
  }
  for (const o of g.sidecars.list)
    if (o !== self && Math.hypot(o.x - x, o.z - z) < 4.2 && carsOverlap({ x, z, yaw }, o)) count++, things.add(o);
  for (const t of g.tanks?.list ?? []) if (Math.hypot(t.x - x, t.z - z) < 6) count++, things.add(t);
  return { count, things };
}
// How far the car's outline at a pose sinks into a box, metres (negative:
// clear of it by that much), by separating axes.
function boxDepth(x: number, z: number, yaw: number, box: Box) {
  const r = sidecarRules,
    fw = forwardOf(yaw),
    rt = rightOf(yaw),
    c = toWorld({ x, z, yaw }, (r.front - r.back) / 2, (r.right - r.left) / 2),
    hf = (r.front + r.back) / 2,
    hs = (r.left + r.right) / 2;
  let depth = Infinity;
  for (const axis of [fw, rt, { x: 1, z: 0 }, { x: 0, z: 1 }]) {
    const car = hf * Math.abs(fw.x * axis.x + fw.z * axis.z) + hs * Math.abs(rt.x * axis.x + rt.z * axis.z),
      held = (box.w / 2) * Math.abs(axis.x) + (box.d / 2) * Math.abs(axis.z),
      apart = Math.abs((box.x - c.x) * axis.x + (box.z - c.z) * axis.z);
    depth = Math.min(depth, car + held - apart);
  }
  return depth;
}
const isBox = (t: unknown): t is Box => typeof t === "object" && t !== null && "w" in t && "d" in t && "h" in t;
// Whether the car may move to a pose. Whatever it already stands against
// (it came down on a rock's edge, a cart was shoved into it) holds it only
// against going deeper in, so it can always drive off or along it again;
// anything new, and the map's edge, holds as usual.
function obstructed(g: Game, self: Sidecar, x: number, z: number, yaw: number, y: number) {
  if (obstacleAt(g, self, x, z, yaw, y) === undefined) return false;
  const there = overlapAt(g, self, x, z, yaw, y);
  // The map's edge always holds, and so does a hit only the sparse outline found.
  if (there.things.has("bounds") || !there.count) return true;
  // What it touches where it stands, at the height it would move at and its own.
  const against = new Set<unknown>();
  let deepest = 0;
  for (const at of y === self.y ? [y] : [y, self.y]) {
    const here = overlapAt(g, self, self.x, self.z, self.yaw, at, touchReach);
    for (const t of here.things) against.add(t);
    if (at === y) deepest = overlapAt(g, self, self.x, self.z, self.yaw, at).count;
  }
  for (const t of there.things) {
    if (!against.has(t)) return true;
    if (isBox(t) ? boxDepth(x, z, yaw, t) > boxDepth(self.x, self.z, self.yaw, t) + 0.001 : there.count > deepest) return true;
  }
  return false;
}
// Within this of a box the car counts as standing against it (the dense
// outline's points stand 0.36 m apart).
const touchReach = 0.3;
// Caught where it stands: something already in its outline, or the ground
// under it would lift it well clear of where it sits.
function caughtInPlace(g: Game, b: Sidecar) {
  if (overlapAt(g, b, b.x, b.z, b.yaw, b.y).count) return true;
  return Math.abs(sidecarPose(g.map, b.x, b.z, b.yaw, b.y).y - b.y) > 0.3;
}

// A pose the car could stand at from scratch: on the ground (not up on a
// box), not too tilted, its body clear of everything.
function carFits(g: Game, self: Sidecar, x: number, z: number, yaw: number) {
  const ground = groundHeight(x, z, g.map),
    pose = sidecarPose(g.map, x, z, yaw, ground);
  if (pose.y - ground > 0.35 || Math.abs(pose.pitch) > 0.35 || Math.abs(pose.roll) > sidecarRules.holdRoll) return false;
  return obstacleAt(g, self, x, z, yaw, pose.y) === undefined;
}
// The nearest clear spot, searched in widening rings, the heading kept
// (or turned a little) so it eases off rather than spins.
function nearestFit(g: Game, b: Sidecar) {
  const r = sidecarRules;
  for (let ring = 0.5; ring <= r.freeReach; ring += 0.5) {
    let best: { x: number; z: number; yaw: number; d: number } | undefined;
    const n = Math.max(8, Math.round(ring * 6));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2,
        x = b.x + Math.sin(a) * ring,
        z = b.z + Math.cos(a) * ring;
      for (const turn of [0, 0.35, -0.35]) {
        const yaw = b.yaw + turn,
          d = ring + Math.abs(turn);
        if ((!best || d < best.d) && carFits(g, b, x, z, yaw)) best = { x, z, yaw, d };
      }
    }
    if (best) return { x: best.x, z: best.z, yaw: best.yaw };
  }
  return undefined;
}
// Easing to the clear spot: rolled along at a walk, on the ground under it.
function easeFree(g: Game, b: Sidecar) {
  const to = b.freeing!,
    step = sidecarRules.freeSpeed / 30,
    d = Math.hypot(to.x - b.x, to.z - b.z),
    k = d <= step ? 1 : step / d;
  const x = b.x + (to.x - b.x) * k,
    z = b.z + (to.z - b.z) * k,
    yaw = b.yaw + Math.atan2(Math.sin(to.yaw - b.yaw), Math.cos(to.yaw - b.yaw)) * k;
  const pose = sidecarPose(g.map, x, z, yaw, Math.min(b.y, groundHeight(x, z, g.map) + 0.3));
  Object.assign(b, {
    x,
    z,
    yaw,
    y: b.y + (pose.y - b.y) * (k === 1 ? 1 : 0.35),
    pitch: pose.pitch,
    roll: pose.roll,
    speed: 0,
  });
  b.slip = b.air = undefined;
  b.climb = 0;
  if (k === 1) {
    b.freeing = undefined;
    b.stuck = 0;
  }
}

// Two cars' outlines (a little margin round each) overlap: separating axes
// along each car's length and width.
function carsOverlap(a: { x: number; z: number; yaw: number }, b: { x: number; z: number; yaw: number }) {
  const r = sidecarRules,
    m = 0.1;
  const half = { f: (r.front + r.back) / 2 + m, s: (r.left + r.right) / 2 + m };
  const centre = (c: typeof a) => toWorld(c, (r.front - r.back) / 2, (r.right - r.left) / 2);
  const ca = centre(a),
    cb = centre(b),
    d = { x: cb.x - ca.x, z: cb.z - ca.z };
  const axes = [a.yaw, b.yaw].flatMap((yaw) => [forwardOf(yaw), rightOf(yaw)]);
  const extent = (yaw: number, axis: Vec) => {
    const fw = forwardOf(yaw),
      rt = rightOf(yaw);
    return half.f * Math.abs(fw.x * axis.x + fw.z * axis.z) + half.s * Math.abs(rt.x * axis.x + rt.z * axis.z);
  };
  return axes.every((axis) => Math.abs(d.x * axis.x + d.z * axis.z) <= extent(a.yaw, axis) + extent(b.yaw, axis));
}

function lineDistance(p: Vec, points: Vec[]) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      dx = b.x - a.x,
      dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t));
  }
  return best;
}
function onRoad(map: MapDefinition, x: number, z: number) {
  return (map.streets ?? []).some((s) => lineDistance({ x, z }, s.points) < s.width / 2 + 0.5);
}

// ---- Spawning --------------------------------------------------------------

function spawn(g: Game, index: number) {
  const spot = g.map.motorcycles![index];
  const pose = sidecarPose(g.map, spot.x, spot.z, spot.yaw);
  const faction = factions[factionFor(g.map, spot.team)];
  const weaponId = faction.support ?? faction.rifle;
  const b: Sidecar = {
    id: ++g.sidecars.sequence,
    shed: index,
    team: spot.team,
    name: spot.team === "blue" ? "Blue patrol car" : "Red patrol car",
    x: spot.x,
    y: pose.y,
    z: spot.z,
    yaw: spot.yaw,
    pitch: pose.pitch,
    roll: pose.roll,
    previous: { x: spot.x, y: pose.y, z: spot.z, yaw: spot.yaw, pitch: pose.pitch, roll: pose.roll },
    speed: 0,
    steer: 0,
    travel: 0,
    hp: sidecarRules.hp,
    state: "ready",
    riddenAt: g.tick,
    seats: {},
    input: { throttle: 0, turn: 0 },
    home: { x: spot.x, z: spot.z, yaw: spot.yaw },
    aimYaw: spot.yaw,
    aimPitch: 0,
    gun: { ammo: sidecarRules.gunBelt, reserve: sidecarRules.gunReserve, nextShot: 0, reloadAt: 0, weaponId, firedAt: -1000 },
    effort: 0,
    hitAt: -1000,
  };
  g.sidecars.list.push(b);
  g.emit({ type: "sidecar", sidecar: b.id, team: b.team, phase: "spawn", at: { x: b.x, y: b.y, z: b.z } });
  return b;
}

// ---- Riders ----------------------------------------------------------------

function seatRider(b: Sidecar, p: Soldier, seat: SeatName) {
  Object.assign(p, seatAt(b, seat));
  p.vx = p.vz = 0;
  // The front two sit; the gunner stands at his pedestal.
  p.crouched = seat !== "gunner";
  p.prone = false;
  p.fall = null;
  p.hop = null;
  p.dash = undefined;
  p.mantle = null;
}
/** Seats a soldier may take: never the handlebars with the flag in his hands. */
export function seatsFor(g: Game, b: Sidecar, p: Soldier) {
  return seatNames.filter((s) => b.seats[s] === undefined && !(s === "driver" && carriedFlag(g, p)));
}
export function board(g: Game, b: Sidecar, p: Soldier, seat: SeatName) {
  if (rideOf(g, p)) leave(g, p);
  b.seats[seat] = p.id;
  p.sidecar = b.id;
  p.path = [];
  p.reloadAt = seat === "pillion" ? p.reloadAt : 0;
  p.throwAction = null;
  p.throwUntil = 0;
  p.mode = seat === "driver" ? "Driving" : seat === "gunner" ? "Car gun" : "Passenger";
  p.protectedUntil = 0;
  if (seat === "gunner") {
    b.aimYaw = p.yaw;
    b.aimPitch = 0;
  }
  seatRider(b, p, seat);
  b.riddenAt = g.tick;
  g.emit({ type: "sidecar", sidecar: b.id, team: b.team, phase: "board", actor: p.id, seat, at: { x: b.x, y: b.y, z: b.z } });
}

// Off by the nearest clear side: each over his own side, the gunner over the tail.
function exitPoint(g: Game, b: Sidecar, seat: SeatName): V3 {
  const r = sidecarRules,
    rear = seatPlaces.gunner.f;
  const sides: [number, number][] =
    seat === "gunner"
      ? [
          [-r.back - 0.6, 0],
          [rear, r.right + 0.6],
          [rear, -r.left - 0.6],
          [r.front + 0.6, 0],
        ]
      : seat === "pillion"
        ? [
            [0, r.right + 0.6],
            [rear, r.right + 0.6],
            [0, -r.left - 0.6],
            [-r.back - 0.6, 0],
          ]
        : [
            [0, -r.left - 0.6],
            [rear, -r.left - 0.6],
            [0, r.right + 0.6],
            [-r.back - 0.6, 0],
          ];
  for (const [f, s] of sides) {
    const at = toWorld(b, f, s),
      y = supportHeight(at.x, at.z, g.map, b.y + 1.2, 0.45);
    if (!bodyBlocked(at.x, at.z, y, 0.4, g.map) && Math.abs(y - b.y) < 1.2) return { ...at, y };
  }
  const at = toWorld(b, 0, -r.left - 0.7);
  return { ...at, y: groundHeight(at.x, at.z, g.map) };
}

export function leave(g: Game, p: Soldier) {
  const ride = rideOf(g, p);
  p.sidecar = undefined;
  if (!ride) return;
  const { bike: b, seat } = ride;
  delete b.seats[seat];
  if (p.hp > 0) {
    Object.assign(p, exitPoint(g, b, seat));
    p.crouched = false;
    const fast = Math.abs(b.speed) - sidecarRules.bailSpeed;
    if (fast > 0 && alive(b)) g.sidecars.hurt(p, fast * 7, -1, null, { kind: "fall", weapon: "Jumped off a patrol car" });
  }
  p.path = [];
  p.nextThink = g.tick;
  p.mode = "Navigate";
  p.command = idle();
  g.emit({ type: "sidecar", sidecar: b.id, team: b.team, phase: "exit", actor: p.id, seat, at: { x: p.x, y: p.y, z: p.z } });
}

/** The ready machine a soldier on foot could board, and the seat he'd take. */
export function nearbySidecar(g: Game, p: Soldier) {
  if (p.sidecar !== undefined || p.hp <= 0 || p.mountedGun !== undefined || p.tank !== undefined) return undefined;
  let best: { bike: Sidecar; seat: SeatName } | undefined,
    distance = sidecarRules.boardRange;
  for (const b of g.sidecars.list) {
    if (!alive(b) || b.team !== p.team || Math.abs(b.y - p.y) > 1.2) continue;
    for (const seat of seatNames) {
      const taken = b.seats[seat];
      // A human may take a bot's seat: the bot moves over or climbs off.
      const open = taken === undefined || (g.humanPlayerIds.includes(p.id) && !g.humanPlayerIds.includes(taken));
      if (!open || (seat === "driver" && carriedFlag(g, p))) continue;
      const at = seatAt(b, seat),
        d = Math.hypot(at.x - p.x, at.z - p.z);
      if (d < distance) {
        best = { bike: b, seat };
        distance = d;
      }
    }
  }
  return best;
}

/** Interact beside or aboard a machine. Returns whether the press was used. */
export function sidecarInteraction(g: Game, p: Soldier, pressed: boolean): boolean {
  if (!pressed || p.hp <= 0 || !g.sidecars.list.length) return false;
  if (p.sidecar !== undefined) {
    leave(g, p);
    return true;
  }
  const near = nearbySidecar(g, p);
  if (!near) return false;
  // A bot sent to a seat takes that one if it's free (src/bot-sidecar.ts).
  const ordered = g.ctf?.roles[p.id];
  if (
    ordered?.kind === "ride" &&
    ordered.bike === near.bike.id &&
    ordered.seat &&
    near.bike.seats[ordered.seat] === undefined &&
    seatsFor(g, near.bike, p).includes(ordered.seat)
  )
    near.seat = ordered.seat;
  const taken = near.bike.seats[near.seat];
  if (taken !== undefined) {
    const bot = g.players[taken],
      other = seatsFor(g, near.bike, bot)[0];
    leave(g, bot);
    if (other) board(g, near.bike, bot, other);
  }
  board(g, near.bike, p, near.seat);
  return true;
}

// ---- Damage ------------------------------------------------------------------

export function damageSidecar(g: Game, b: Sidecar, amount: number, actor: number, team: Team | null) {
  if (!alive(b) || amount <= 0) return;
  b.hp = Math.max(0, b.hp - amount);
  b.hitAt = g.tick;
  if (b.hp > 0) return;
  b.state = "wreck";
  b.wreckedAt = g.tick;
  b.speed = 0;
  b.slip = undefined;
  b.input = { throttle: 0, turn: 0 };
  const killer = g.players.find((q) => q.id === actor);
  if (killer && team !== null && team !== b.team) killer.kills++;
  g.emit({ type: "sidecar", sidecar: b.id, team: b.team, phase: "wreck", actor, at: { x: b.x, y: b.y, z: b.z } });
  for (const seat of seatNames) {
    const id = b.seats[seat];
    if (id === undefined) continue;
    const q = g.players[id];
    leave(g, q);
    g.sidecars.hurt(q, 40, actor, team, { kind: "burn", weapon: "Patrol car wrecked", from: { x: b.x, y: b.y + 0.8, z: b.z } });
  }
  g.sidecars.due[b.shed] = g.tick + sidecarRules.respawnSeconds * 30;
}

export function explosionOnSidecars(g: Game, at: V3, actor: number, team: Team | null, profile: ExplosionProfile) {
  if (!g.sidecars.list.length || !profile.structuralRadius) return;
  for (const b of g.sidecars.list) {
    if (!alive(b)) continue;
    const d = Math.max(0, Math.hypot(b.x - at.x, b.y + 0.5 - at.y, b.z - at.z) - 1.2);
    if (d >= profile.structuralRadius) continue;
    damageSidecar(g, b, profile.structuralDamage * sidecarRules.blastWeight * (1 - d / profile.structuralRadius) ** 2, actor, team);
  }
}

// The car's hard parts as one low box: bonnet, body sides, wheels and the bed.
export function raySidecar(b: Sidecar, a: V3, c: V3): number {
  const r = sidecarRules;
  const la = toLocal(b, a),
    lc = toLocal(b, c);
  const ya = a.y - b.y,
    yc = c.y - b.y;
  const lo = [-r.back, -r.left, 0.05],
    hi = [r.front, r.right, 0.95];
  const from = [la.f, la.s, ya],
    to = [lc.f, lc.s, yc];
  let t0 = 0,
    t1 = 1;
  for (let i = 0; i < 3; i++) {
    const d = to[i] - from[i];
    if (Math.abs(d) < 1e-9) {
      if (from[i] < lo[i] || from[i] > hi[i]) return 1;
      continue;
    }
    let u = (lo[i] - from[i]) / d,
      v = (hi[i] - from[i]) / d;
    if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u);
    t1 = Math.min(t1, v);
    if (t0 > t1) return 1;
  }
  return t0;
}
/** The nearest machine a round's path meets, skipping the one the shooter rides. */
export function raySidecars(g: Game, a: V3, c: V3, shooter?: number): { t: number; bike?: Sidecar } {
  let best: { t: number; bike?: Sidecar } = { t: 1 };
  if (!g.sidecars.list.length) return best;
  const shooterBike = shooter === undefined ? undefined : g.players[shooter]?.sidecar;
  for (const b of g.sidecars.list) {
    if (b.id === shooterBike) continue;
    if (Math.min(a.x, c.x) > b.x + 2 || Math.max(a.x, c.x) < b.x - 2 || Math.min(a.z, c.z) > b.z + 2 || Math.max(a.z, c.z) < b.z - 2)
      continue;
    const t = raySidecar(b, a, c);
    if (t < best.t) best = { t, bike: b };
  }
  return best;
}
export function bulletOnSidecar(g: Game, b: Sidecar, shot: Projectile) {
  if (!alive(b)) return;
  g.emit({ type: "sidecar", sidecar: b.id, team: b.team, phase: "hit", actor: shot.actor, at: { x: shot.x, y: shot.y, z: shot.z } });
  if (shot.team === b.team) return;
  damageSidecar(g, b, (shot.damage ?? 25) * sidecarRules.bulletShare, shot.actor, shot.team);
}

// ---- Riding --------------------------------------------------------------

/** How far up and down a rider can look. */
export const riderPitch = (pitch: number) => Math.max(-0.9, Math.min(0.9, pitch));

/**
 * A rider's tick. The driver and the sidecar gunner are done here (true);
 * the pillion goes on through the usual soldier step with his feet held on
 * the machine (false), so he aims, fires and reloads his own weapon.
 */
export function operateSidecar(g: Game, p: Soldier, b: Sidecar, seat: SeatName, c: Command): boolean {
  b.riddenAt = g.tick;
  p.yaw = c.yaw;
  p.pitch = riderPitch(c.pitch);
  if (seat === "gunner") {
    b.aimYaw = p.yaw;
    b.aimPitch = Math.max(-sidecarRules.gunDepress, Math.min(sidecarRules.gunElevate, p.pitch));
  }
  seatRider(b, p, seat);
  if (seat === "driver") {
    const keys = { throttle: c.drive?.throttle ?? 0, turn: c.drive?.turn ?? 0 };
    b.input = !alive(b) ? { throttle: 0, turn: 0 } : c.drive?.toward !== undefined ? driveToward(b, c.drive.toward, keys) : keys;
    p.triggerHeld = !!c.fire;
    p.triggerPressed = false;
    return true;
  }
  if (seat === "gunner") {
    const gun = b.gun;
    if ((c.reload || (c.fire && gun.ammo === 0)) && !gun.reloadAt && gun.reserve > 0 && gun.ammo < sidecarRules.gunBelt)
      gun.reloadAt = g.tick + sidecarRules.gunReloadTicks;
    if (c.fire && alive(b)) fireGun(g, b, p);
    p.triggerHeld = !!c.fire;
    p.triggerPressed = false;
    return true;
  }
  // The pillion: no walking, jumping, prone or bayonet from the back seat.
  Object.assign(c, { x: 0, z: 0, sprint: false, prone: false, crouch: true, mantle: false, melee: false });
  return false;
}
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Driving where the camera looks. Forward runs the car the way the camera
 * faces, a side key off to that side, back and a side key round behind;
 * the wheel turns the nose to that heading at the car's own rate. Back
 * alone reverses, the nose still swinging to the camera.
 */
export function driveToward(b: Pick<Sidecar, "yaw" | "speed">, camera: number, keys: { throttle: number; turn: number }) {
  const backing = keys.throttle < 0 && !keys.turn;
  const pressed = keys.throttle !== 0 || keys.turn !== 0;
  const heading = backing ? camera : camera + Math.atan2(keys.turn, keys.throttle);
  const off = angle(heading - b.yaw);
  const turn = Math.max(-1, Math.min(1, off * sidecarRules.aimSteer));
  if (!pressed) return { throttle: 0, turn: 0 };
  // Backing, the wheel works the other way to bring the nose round.
  return backing ? { throttle: -1, turn: -turn } : { throttle: 1, turn };
}

/**
 * The way the gun points when it fires. A player's camera stands above and
 * behind the gun, so the gun is laid on what his crosshair rests on: fired
 * along the camera's own direction, the rounds would run that much below his
 * line of sight and strike the ground well short. A bot looks along the gun.
 */
function gunLine(g: Game, b: Sidecar, p: Soldier, from: V3): V3 {
  let yaw = b.aimYaw,
    pitch = b.aimPitch;
  if (g.humanPlayerIds.includes(p.id)) {
    const look = weaponAim(p),
      cp = Math.cos(look.pitch);
    const dir = { x: Math.sin(look.yaw) * cp, y: Math.sin(look.pitch), z: -Math.cos(look.yaw) * cp };
    const camera = g.playerCamera(p, look.yaw, look.pitch);
    // Nothing between the camera and the gun can be the mark.
    const clear = (from.x - camera.x) * dir.x + (from.y - camera.y) * dir.y + (from.z - camera.z) * dir.z + gunClearance;
    const start = { x: camera.x + dir.x * clear, y: camera.y + dir.y * clear, z: camera.z + dir.z * clear };
    const mark = g.sightsRestOn(p, start, dir, projectileRange);
    const x = mark.x - from.x,
      z = mark.z - from.z;
    yaw = Math.atan2(x, -z);
    pitch = Math.max(-sidecarRules.gunDepress, Math.min(sidecarRules.gunElevate, Math.atan2(mark.y - from.y, Math.hypot(x, z))));
  }
  const cp = Math.cos(pitch);
  return { x: Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
}
// Just past the muzzle, from the gun's pivot.
const gunClearance = 1.5;

function fireGun(g: Game, b: Sidecar, p: Soldier) {
  const gun = b.gun;
  if (gun.reloadAt || gun.ammo <= 0 || g.tick < gun.nextShot) return;
  const profile = weaponProfile({ weapon: "machineGun", weaponId: gun.weaponId });
  const from = gunAt(b);
  // Bumping along, the gun throws its rounds about.
  const spread = 0.014 + Math.min(1, Math.abs(b.speed) / sidecarRules.road) * 0.03;
  let d = gunLine(g, b, p, from);
  d = { x: d.x + (g.random() - 0.5) * spread, y: d.y + (g.random() - 0.5) * spread, z: d.z + (g.random() - 0.5) * spread };
  const n = Math.hypot(d.x, d.y, d.z),
    speed = profile.projectileSpeed;
  const muzzle = { x: from.x + (d.x / n) * 0.85, y: from.y + (d.y / n) * 0.85, z: from.z + (d.z / n) * 0.85 };
  const shot: Projectile = {
    origin: { ...muzzle },
    weapon: "machineGun",
    weaponId: gun.weaponId,
    id: ++g.projectileSequence,
    damage: profile.damage,
    actor: p.id,
    team: p.team,
    ...muzzle,
    vx: (d.x / n) * speed,
    vy: (d.y / n) * speed,
    vz: (d.z / n) * speed,
    remaining: projectileRange,
    bornAt: g.tick,
  };
  gun.ammo--;
  gun.nextShot = g.tick + sidecarRules.gunShotTicks;
  gun.firedAt = g.tick;
  if (!gun.ammo && gun.reserve) gun.reloadAt = g.tick + sidecarRules.gunReloadTicks;
  p.lastShotAt = g.tick;
  p.protectedUntil = 0;
  g.projectiles.push(shot);
  g.emit({
    type: "fire",
    weapon: "machineGun",
    weaponId: gun.weaponId,
    actor: p.id,
    projectile: shot.id,
    recoil: { pitch: 0, yaw: 0 },
    from: muzzle,
    to: {
      x: muzzle.x + (shot.vx / speed) * projectileRange,
      y: muzzle.y + (shot.vy / speed) * projectileRange,
      z: muzzle.z + (shot.vz / speed) * projectileRange,
    },
  });
}

// ---- Movement ----------------------------------------------------------------

// The tyres' sideways grip where the car is.
function gripAt(g: Game, b: Sidecar) {
  const water = streamWater(b.x, b.z, g.map),
    grip = sidecarRules.grip;
  if (water !== undefined && water - b.y > 0.15) return grip.water;
  return onRoad(g.map, b.x, b.z) ? grip.road : grip.field;
}

function topSpeed(g: Game, b: Sidecar) {
  const water = streamWater(b.x, b.z, g.map);
  if (water !== undefined && water - b.y > 0.15) return sidecarRules.water;
  return onRoad(g.map, b.x, b.z) ? sidecarRules.road : sidecarRules.field;
}

function drive(g: Game, b: Sidecar) {
  if (b.freeing) return easeFree(g, b);
  const r = sidecarRules,
    dt = 1 / 30;
  const flying = b.air !== undefined;
  // In the air the wheels grip nothing: no throttle, brake or steering.
  const { throttle, turn } = flying ? { throttle: 0, turn: 0 } : b.input;
  const top = topSpeed(g, b);
  // Uphill pulls back, downhill runs on.
  const grade = Math.sin(b.pitch);
  let a = flying ? 0 : -grade * r.slopePull * (Math.abs(b.speed) > 0.2 || throttle ? 1 : 0);
  if (flying) a = 0;
  else if (throttle > 0) a += b.speed < 0 ? r.brake : r.accel * throttle * Math.max(0, 1 - b.speed / top) * 1.6;
  else if (throttle < 0) a += b.speed > 0 ? -r.brake : -r.accel * 0.6 * Math.max(0, 1 + b.speed / r.reverse);
  else a -= Math.sign(b.speed) * Math.min(Math.abs(b.speed) / dt, r.coast);
  // Too steep to climb: it stalls and rolls back.
  if (!flying && grade > r.maxGrade && throttle > 0) a = -grade * r.slopePull;
  b.speed += a * dt;
  if (!flying && b.speed > top) b.speed = Math.max(top, b.speed - r.brake * dt);
  if (b.speed < -r.reverse) b.speed = -r.reverse;
  if (!flying && !throttle && Math.abs(b.speed) < 0.05 && Math.abs(grade) < 0.2) b.speed = 0;
  b.effort = Math.min(1, Math.abs(throttle) * (0.4 + (0.6 * Math.abs(b.speed)) / r.road));
  // Steering eases to the lock; the turn tightens with speed up to a limit.
  const want = turn * r.steer * (1 - 0.45 * Math.min(1, Math.abs(b.speed) / r.road));
  b.steer += Math.max(-r.steerRate * dt, Math.min(r.steerRate * dt, want - b.steer));
  let yawRate = flying ? 0 : (b.speed * Math.tan(b.steer)) / r.wheelbase;
  yawRate = Math.max(-r.maxYawRate, Math.min(r.maxYawRate, yawRate));
  // Sliding: the turn the tyres can't hold carries the car on sideways; grip
  // pulls the slide back, harder the faster it goes; a slide scrubs speed.
  // In the air it keeps the sideways way it had.
  let slip = b.slip ?? 0;
  if (!flying) {
    slip -= b.speed * yawRate * dt;
    // Down a hillside it leans across (roll > 0: the right side is higher).
    slip -= r.gravity * Math.sin(b.roll) * dt;
    const lean = Math.abs(b.roll),
      held = Math.max(0, Math.min(1, (r.slipRoll - lean) / (r.slipRoll - r.holdRoll)));
    const hold = (gripAt(g, b) + r.slideBite * Math.abs(slip)) * held * dt;
    slip = Math.abs(slip) <= hold ? 0 : slip - Math.sign(slip) * hold;
    if (slip) b.speed -= Math.sign(b.speed) * Math.min(Math.abs(b.speed), Math.abs(slip) * r.slideScrub * dt);
  }
  b.slip = slip ? slip : undefined;
  if (Math.abs(b.speed) < 0.01 && !slip && !flying) {
    b.climb = 0;
    return;
  }
  const yaw = b.yaw + yawRate * dt,
    fw = forwardOf(yaw),
    side = rightOf(yaw);
  const x = b.x + (fw.x * b.speed + side.x * slip) * dt,
    z = b.z + (fw.z * b.speed + side.z * slip) * dt;
  const pose = sidecarPose(g.map, x, z, yaw, b.y + (flying ? 0.5 : 0));
  if ((!flying && pose.y - b.y > 0.45) || obstructed(g, b, x, z, yaw, Math.max(pose.y, flying ? b.y : pose.y))) {
    crash(g, b);
    return;
  }
  if (flying) {
    // Thrown along on its own way, nose easing down, until the ground meets it.
    b.air! -= r.gravity * dt;
    const y = b.y + b.air! * dt;
    if (y <= pose.y) land(g, b, pose, x, z, yaw);
    else
      Object.assign(b, {
        x,
        z,
        yaw,
        y,
        pitch: b.pitch + (Math.atan2(b.air!, Math.abs(b.speed) + 1) * 0.6 - b.pitch) * 0.08,
        roll: b.roll * 0.95,
      });
  } else {
    // The ground falls away faster than the car can drop: it takes off at the
    // climb it was making (a crest at speed throws it up a little).
    const climb = b.climb ?? 0,
      ballistic = b.y + climb * dt - (r.gravity * dt * dt) / 2;
    if (pose.y < ballistic - 0.02 && Math.abs(b.speed) > 4) {
      b.air = climb - r.gravity * dt;
      Object.assign(b, { x, z, yaw, y: ballistic });
    } else {
      b.climb = (pose.y - b.y) / dt;
      Object.assign(b, { x, z, yaw, y: pose.y, pitch: pose.pitch, roll: pose.roll });
    }
  }
  b.travel += b.speed * dt;
  runDown(g, b);
}

// Back on its wheels: a hard landing shakes the riders and the car.
function land(g: Game, b: Sidecar, pose: { y: number; pitch: number; roll: number }, x: number, z: number, yaw: number) {
  const fall = -(b.air ?? 0);
  b.air = undefined;
  b.climb = 0;
  Object.assign(b, { x, z, yaw, y: pose.y, pitch: pose.pitch, roll: pose.roll });
  b.speed *= 0.92;
  if (fall < 3) return;
  g.emit({ type: "sidecar", sidecar: b.id, team: b.team, phase: "land", at: { x: b.x, y: b.y, z: b.z }, speed: fall });
  const hard = fall - sidecarRules.hardLanding;
  if (hard <= 0) return;
  damageSidecar(g, b, hard * 12, -1, null);
  for (const seat of seatNames) {
    const id = b.seats[seat];
    if (id !== undefined) g.sidecars.hurt(g.players[id], hard * 6, -1, null, { kind: "fall", weapon: "Patrol car crash" });
  }
}

function crash(g: Game, b: Sidecar) {
  const hit = Math.hypot(b.speed, b.slip ?? 0);
  b.speed = -b.speed * 0.2;
  b.slip = undefined;
  if (hit < 2) return;
  g.emit({ type: "sidecar", sidecar: b.id, team: b.team, phase: "crash", at: { x: b.x, y: b.y, z: b.z }, speed: hit });
  if (hit > sidecarRules.hurtRidersAbove)
    for (const seat of seatNames) {
      const id = b.seats[seat];
      if (id !== undefined)
        g.sidecars.hurt(g.players[id], (hit - sidecarRules.hurtRidersAbove) * 9, -1, null, { kind: "fall", weapon: "Patrol car crash" });
    }
  if (hit > sidecarRules.crashSpeed) damageSidecar(g, b, (hit - sidecarRules.crashSpeed) * 14, -1, null);
}

// Soldiers in the machine's way: friends are shouldered aside, enemies hit
// at speed are run down.
function runDown(g: Game, b: Sidecar) {
  const r = sidecarRules,
    driver = b.seats.driver;
  for (const q of g.players) {
    if (q.hp <= 0 || q.sidecar !== undefined || q.tank !== undefined || Math.abs(q.y - b.y) > 1.2) continue;
    if (Math.abs(q.x - b.x) > 2.5 || Math.abs(q.z - b.z) > 2.5) continue;
    const l = toLocal(b, q),
      m = 0.35;
    if (l.f < -r.back - m || l.f > r.front + m || l.s < -r.left - m || l.s > r.right + m) continue;
    if (q.team !== b.team && Math.abs(b.speed) >= r.runDownSpeed && !q.downed) {
      g.emit({
        type: "sidecar",
        sidecar: b.id,
        team: b.team,
        phase: "runDown",
        actor: q.id,
        at: { x: q.x, y: q.y, z: q.z },
        speed: Math.abs(b.speed),
      });
      g.sidecars.hurt(q, Math.abs(b.speed) * r.runDownDamage, driver ?? -1, driver === undefined ? null : b.team, {
        kind: "collapse",
        weapon: "Run down by a patrol car",
        from: { x: b.x, y: b.y + 0.8, z: b.z },
      });
    }
    // Out to the nearer side.
    const s = l.s < (r.right - r.left) / 2 ? -r.left - m - 0.05 : r.right + m + 0.05;
    const out = toWorld(b, l.f, s),
      y = supportHeight(out.x, out.z, g.map, q.y + 0.6, 0.45);
    if (!bodyBlocked(out.x, out.z, y, 0.4, g.map) && Math.abs(y - q.y) < 0.6) Object.assign(q, { x: out.x, z: out.z, y });
  }
}

/** Keeps soldiers on foot out of standing machines (called after each one moves). */
export function keepClearOfSidecars(g: Game, p: Soldier) {
  if (!g.sidecars.list.length || p.sidecar !== undefined) return;
  const r = sidecarRules;
  for (const b of g.sidecars.list) {
    if (Math.abs(b.x - p.x) > 2.5 || Math.abs(b.z - p.z) > 2.5 || Math.abs(p.y - b.y) > 1) continue;
    const l = toLocal(b, p),
      m = 0.3;
    if (l.f < -r.back - m || l.f > r.front + m || l.s < -r.left - m || l.s > r.right + m) continue;
    const pushes: [number, number][] = [
      [l.f, -r.left - m],
      [l.f, r.right + m],
      [-r.back - m, l.s],
      [r.front + m, l.s],
    ];
    pushes.sort((a, c) => Math.hypot(a[0] - l.f, a[1] - l.s) - Math.hypot(c[0] - l.f, c[1] - l.s));
    for (const [f, s] of pushes) {
      const out = toWorld(b, f, s);
      if (bodyBlocked(out.x, out.z, p.y, 0.4, g.map)) continue;
      p.x = out.x;
      p.z = out.z;
      break;
    }
  }
}

/** Once a tick, before soldiers act: machines move, riders ride, sheds restock. */
export function advanceSidecars(g: Game) {
  const spots = g.map.motorcycles;
  if (!spots?.length) return;
  const state = g.sidecars;
  spots.forEach((_, i) => {
    if (state.list.some((b) => b.shed === i && alive(b))) return;
    state.due[i] ??= 0;
    if (g.tick < state.due[i]) return;
    // The wreck is cleared away as the new machine comes up.
    state.list = state.list.filter((b) => b.shed !== i);
    spawn(g, i);
  });
  for (const b of state.list) {
    b.previous = { x: b.x, y: b.y, z: b.z, yaw: b.yaw, pitch: b.pitch, roll: b.roll };
    for (const seat of seatNames) {
      const id = b.seats[seat];
      const q = id === undefined ? undefined : g.players[id];
      if (q && q.hp > 0 && q.sidecar === b.id && q.downed) leave(g, q);
      else if (!q || q.hp <= 0 || q.sidecar !== b.id) {
        delete b.seats[seat];
        if (q && q.sidecar === b.id) q.sidecar = undefined;
      }
    }
    if (!alive(b)) continue;
    if (b.seats.driver === undefined) b.input = { throttle: 0, turn: 0 };
    if (b.gun.reloadAt && g.tick >= b.gun.reloadAt) {
      const n = Math.min(sidecarRules.gunBelt - b.gun.ammo, b.gun.reserve);
      b.gun.ammo += n;
      b.gun.reserve -= n;
      b.gun.reloadAt = 0;
    }
    drive(g, b);
    // Held throttle going nowhere: caught on something it can't drive off,
    // it eases out to the nearest clear spot.
    const was = b.previous;
    if (!b.freeing && b.air === undefined && b.input.throttle && Math.hypot(b.x - was.x, b.z - was.z) < 0.02) {
      b.stuck = (b.stuck ?? 0) + 1;
      if (b.stuck >= sidecarRules.freeAfter * 30 && caughtInPlace(g, b)) {
        b.freeing = nearestFit(g, b);
        b.stuck = 0;
      }
    } else if (!b.freeing) b.stuck = 0;
    for (const seat of seatNames) {
      const id = b.seats[seat];
      if (id !== undefined) seatRider(b, g.players[id], seat);
    }
    // A flag carrier walking up to a free passenger seat climbs on.
    if (Math.abs(b.speed) < 3)
      for (const q of g.players) {
        if (q.team !== b.team || q.hp <= 0 || q.sidecar !== undefined || q.tank !== undefined || !carriedFlag(g, q)) continue;
        // Never at home: a carrier stepping off by its own drop would climb straight back on.
        const home = g.ctf?.drops[q.team];
        if (home && dist(q, home) < sidecarRules.carrierHomeClear) continue;
        const seat = (["pillion", "gunner"] as const).find(
          (s) => b.seats[s] === undefined && dist(seatAt(b, s), q) < sidecarRules.carrierBoard,
        );
        if (seat) board(g, b, q, seat);
      }
    // Left out in the field with nobody aboard: fetched back to the shed.
    const anyone = seatNames.some((s) => b.seats[s] !== undefined);
    if (!anyone && g.tick - b.riddenAt > sidecarRules.strandedSeconds * 30 && dist(b, b.home) > sidecarRules.strandedMetres) {
      state.list.splice(state.list.indexOf(b), 1);
      spawn(g, b.shed);
      break;
    }
  }
}

/** The engine as heard from a listener (src/tank-audio.ts beds): a quick
 *  twin's beat over a putter at idle, no tracks, a chain-and-belt whine. */
export function sidecarEngineVoice(b: Pick<Sidecar, "x" | "y" | "z" | "speed" | "effort" | "state">, ear: V3, own: boolean) {
  if (b.state === "wreck") return undefined;
  const distance = Math.hypot(b.x - ear.x, b.y - ear.y, b.z - ear.z);
  if (!own && distance > 140) return undefined;
  const speed = Math.min(1, Math.abs(b.speed) / sidecarRules.road),
    load = Math.max(0, Math.min(1, b.effort));
  const near = own ? 0.8 : Math.min(1, 6 / Math.max(6, distance)) ** 1.1;
  return {
    beat: 14 + 38 * Math.max(speed, load * 0.7),
    level: near * (0.45 + 0.55 * load),
    clank: 0,
    clatter: 900 + 1100 * load,
    whine: 220 + 380 * speed,
  };
}

export const sidecarLabel = (b: Sidecar) => (b.state === "wreck" ? "WRECKED" : b.hp < sidecarRules.hp * 0.35 ? "SMOKING" : "RUNNING");
export const seatLabel: Record<SeatName, string> = { driver: "DRIVER", gunner: "GUN", pillion: "PASSENGER" };
