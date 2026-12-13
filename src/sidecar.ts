// The sidecar motorcycle (Sawmill Valley's run vehicle): a solo machine with
// a sidecar bolted on its right, three aboard. The driver steers and can't
// shoot; the sidecar man works a light machine gun on a pintle with an arc
// to the front and right; the pillion rides behind the driver with his own
// rifle. A flag carrier may ride either passenger seat but never drives.
//
// Each side keeps one at its shed (MapDefinition.motorcycles). It is fast on
// the road, slower off it, crawls through water, and can't climb steep
// slopes. Rounds that hit the machine wear it down and a grenade at its
// wheels wrecks it; riders sit in the open and are shot like anyone else.
// A wreck, or a machine left alone away from its shed, is back at the shed
// after a while.
//
// The machine's frame: f forward, s to the right, as src/tanks.ts. Its
// position is the solo machine's centre between the wheels, on the ground.
import { carriedFlag } from "./ctf";
import type { ExplosionProfile } from "./destruction";
import { factionFor, factions } from "./loadouts";
import { bodyBlocked, dist, groundHeight, supportHeight, type MapDefinition, type Vec } from "./map";
import type { DamageDetails } from "./combat-history";
import { idle, projectileRange, type Command, type Game, type Projectile, type Soldier, type Team, type V3 } from "./simulation";
import { streamWater } from "./streams";
import { weaponProfile } from "./weapons";

export const sidecarRules = {
  // Top speeds, m/s: on a road, across country, in water, in reverse.
  road: 13,
  field: 9.5,
  water: 3,
  reverse: 3.5,
  accel: 4.2,
  brake: 9,
  coast: 1.6,
  // Wheelbase and the steering lock, radians.
  wheelbase: 1.45,
  steer: 0.5,
  steerRate: 3,
  maxYawRate: 2.1,
  // Gravity's pull along a slope, and the steepest grade it climbs at all.
  slopePull: 8,
  maxGrade: 0.55,
  // The outline, from the solo machine's centre.
  front: 1.1, back: 1.15, left: 0.4, right: 1.45,
  // Low walls and logs it rolls over, metres.
  clearance: 0.28,
  hp: 200,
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
  // The sidecar gun: its arc either side of dead ahead turned 40 degrees right.
  gunBearing: 0.7,
  gunArc: 1.4,
  gunBelt: 97,
  gunReserve: 388,
  gunShotTicks: 3,
  gunReloadTicks: 3.5 * 30,
};

export type SeatName = "driver" | "gunner" | "pillion";
export const seatNames: SeatName[] = ["driver", "gunner", "pillion"];
// Where each rider sits (his feet, in the machine's frame and above its ground point).
export const seatPlaces: Record<SeatName, { f: number; s: number; y: number }> = {
  driver: { f: -0.05, s: 0, y: 0.32 },
  pillion: { f: -0.62, s: 0, y: 0.38 },
  gunner: { f: -0.4, s: 1.05, y: 0.02 },
};
// The gun's pivot on the sidecar's nose.
export const gunPivot = { f: 0.5, s: 1.05, y: 1.0 };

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
  phase: "spawn" | "board" | "exit" | "crash" | "wreck" | "runDown" | "hit";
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
  const fw = forwardOf(b.yaw), r = rightOf(b.yaw);
  return { x: b.x + fw.x * f + r.x * s, z: b.z + fw.z * f + r.z * s };
}
export function toLocal(b: { x: number; z: number; yaw: number }, p: Vec) {
  const dx = p.x - b.x, dz = p.z - b.z, fw = forwardOf(b.yaw), r = rightOf(b.yaw);
  return { f: dx * fw.x + dz * fw.z, s: dx * r.x + dz * r.z };
}
/** A rider's seat in the world, his feet. */
export function seatAt(b: Sidecar, seat: SeatName): V3 {
  const place = seatPlaces[seat], at = toWorld(b, place.f, place.s);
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
/** Ground height, pitch and roll of the machine standing at a pose. */
export function sidecarPose(map: MapDefinition, x: number, z: number, yaw: number, near = groundHeight(x, z, map)) {
  const r = sidecarRules, at = (f: number, s: number) => { const w = toWorld({ x, z, yaw }, f, s); return heightAt(map, w.x, w.z, near); };
  const front = at(r.front * 0.85, 0), back = at(-r.back * 0.85, 0), side = at(0, 1.05);
  const y = heightAt(map, x, z, near);
  return { y, pitch: Math.atan2(front - back, r.front * 0.85 + r.back * 0.85), roll: Math.atan2(side - y, 1.05) };
}

// The outline's sample points: corners and the middle of each edge.
function outline(x: number, z: number, yaw: number) {
  const r = sidecarRules, pts: Vec[] = [];
  for (const f of [-r.back, 0, r.front]) for (const s of [-r.left, (r.right - r.left) / 2, r.right])
    if (f !== 0 || s !== (r.right - r.left) / 2) pts.push(toWorld({ x, z, yaw }, f, s));
  return pts;
}
function obstructed(g: Game, self: Sidecar, x: number, z: number, yaw: number, y: number) {
  for (const p of outline(x, z, yaw)) {
    // A ledge too high to roll up: a deck or slab standing well proud of
    // the turf there (slopes are the pitch's business, not this).
    const top = heightAt(g.map, p.x, p.z, y), turf = groundHeight(p.x, p.z, g.map);
    if (top - turf > 0.5 && top - y > 0.5) return true;
    if (bodyBlocked(p.x, p.z, y + sidecarRules.clearance, 0.12, g.map, 1.1)) return true;
  }
  for (const o of g.sidecars.list) if (o !== self && Math.hypot(o.x - x, o.z - z) < 2.3) return true;
  for (const t of g.tanks?.list ?? []) if (Math.hypot(t.x - x, t.z - z) < 5.5) return true;
  return false;
}

function lineDistance(p: Vec, points: Vec[]) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], dx = b.x - a.x, dz = b.z - a.z;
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
    id: ++g.sidecars.sequence, shed: index, team: spot.team, name: spot.team === "blue" ? "Blue motorcycle" : "Red motorcycle",
    x: spot.x, y: pose.y, z: spot.z, yaw: spot.yaw, pitch: pose.pitch, roll: pose.roll,
    previous: { x: spot.x, y: pose.y, z: spot.z, yaw: spot.yaw, pitch: pose.pitch, roll: pose.roll },
    speed: 0, steer: 0, travel: 0, hp: sidecarRules.hp, state: "ready", riddenAt: g.tick, seats: {},
    input: { throttle: 0, turn: 0 }, home: { x: spot.x, z: spot.z, yaw: spot.yaw },
    aimYaw: spot.yaw + sidecarRules.gunBearing, aimPitch: 0,
    gun: { ammo: sidecarRules.gunBelt, reserve: sidecarRules.gunReserve, nextShot: 0, reloadAt: 0, weaponId, firedAt: -1000 },
    effort: 0, hitAt: -1000,
  };
  g.sidecars.list.push(b);
  g.emit({ type: "sidecar", sidecar: b.id, team: b.team, phase: "spawn", at: { x: b.x, y: b.y, z: b.z } });
  return b;
}

// ---- Riders ----------------------------------------------------------------

function seatRider(b: Sidecar, p: Soldier, seat: SeatName) {
  Object.assign(p, seatAt(b, seat));
  p.vx = p.vz = 0;
  p.crouched = true;
  p.prone = false;
  p.fall = null;
  p.hop = null;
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
  p.mode = seat === "driver" ? "Driving" : seat === "gunner" ? "Sidecar gun" : "Riding pillion";
  p.protectedUntil = 0;
  if (seat === "gunner") { b.aimYaw = p.yaw; b.aimPitch = 0; }
  seatRider(b, p, seat);
  b.riddenAt = g.tick;
  g.emit({ type: "sidecar", sidecar: b.id, team: b.team, phase: "board", actor: p.id, seat, at: { x: b.x, y: b.y, z: b.z } });
}

// Off by the nearest clear side: left of the driver, right of the sidecar, behind, in front.
function exitPoint(g: Game, b: Sidecar, seat: SeatName): V3 {
  const r = sidecarRules;
  const sides: [number, number][] = seat === "gunner"
    ? [[0, r.right + 0.6], [-r.back - 0.6, 1], [0, -r.left - 0.7], [r.front + 0.6, 1]]
    : [[0, -r.left - 0.7], [-r.back - 0.6, 0], [0, r.right + 0.6], [r.front + 0.6, 0]];
  for (const [f, s] of sides) {
    const at = toWorld(b, f, s), y = supportHeight(at.x, at.z, g.map, b.y + 1.2, 0.45);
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
    if (fast > 0 && alive(b)) g.sidecars.hurt(p, fast * 7, -1, null, { kind: "fall", weapon: "Jumped off a motorcycle" });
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
  let best: { bike: Sidecar; seat: SeatName } | undefined, distance = sidecarRules.boardRange;
  for (const b of g.sidecars.list) {
    if (!alive(b) || b.team !== p.team || Math.abs(b.y - p.y) > 1.2) continue;
    for (const seat of seatNames) {
      const taken = b.seats[seat];
      // A human may take a bot's seat: the bot moves over or climbs off.
      const open = taken === undefined || (g.humanPlayerIds.includes(p.id) && !g.humanPlayerIds.includes(taken));
      if (!open || (seat === "driver" && carriedFlag(g, p))) continue;
      const at = seatAt(b, seat), d = Math.hypot(at.x - p.x, at.z - p.z);
      if (d < distance) { best = { bike: b, seat }; distance = d; }
    }
  }
  return best;
}

/** Interact beside or aboard a machine. Returns whether the press was used. */
export function sidecarInteraction(g: Game, p: Soldier, pressed: boolean): boolean {
  if (!pressed || p.hp <= 0 || !g.sidecars.list.length) return false;
  if (p.sidecar !== undefined) { leave(g, p); return true; }
  const near = nearbySidecar(g, p);
  if (!near) return false;
  // A bot sent to a seat takes that one if it's free (src/bot-sidecar.ts).
  const ordered = g.ctf?.roles[p.id];
  if (ordered?.kind === "ride" && ordered.bike === near.bike.id && ordered.seat && near.bike.seats[ordered.seat] === undefined &&
      seatsFor(g, near.bike, p).includes(ordered.seat)) near.seat = ordered.seat;
  const taken = near.bike.seats[near.seat];
  if (taken !== undefined) {
    const bot = g.players[taken], other = seatsFor(g, near.bike, bot)[0];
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
  b.input = { throttle: 0, turn: 0 };
  const killer = g.players.find((q) => q.id === actor);
  if (killer && team !== null && team !== b.team) killer.kills++;
  g.emit({ type: "sidecar", sidecar: b.id, team: b.team, phase: "wreck", actor, at: { x: b.x, y: b.y, z: b.z } });
  for (const seat of seatNames) {
    const id = b.seats[seat];
    if (id === undefined) continue;
    const q = g.players[id];
    leave(g, q);
    g.sidecars.hurt(q, 40, actor, team, { kind: "burn", weapon: "Motorcycle wrecked", from: { x: b.x, y: b.y + 0.8, z: b.z } });
  }
  g.sidecars.due[b.shed] = g.tick + sidecarRules.respawnSeconds * 30;
}

export function explosionOnSidecars(g: Game, at: V3, actor: number, team: Team | null, profile: ExplosionProfile) {
  if (!g.sidecars.list.length || !profile.structuralRadius) return;
  for (const b of g.sidecars.list) {
    if (!alive(b)) continue;
    const d = Math.max(0, Math.hypot(b.x - at.x, b.y + 0.5 - at.y, b.z - at.z) - 0.8);
    if (d >= profile.structuralRadius) continue;
    damageSidecar(g, b, profile.structuralDamage * sidecarRules.blastWeight * (1 - d / profile.structuralRadius) ** 2, actor, team);
  }
}

// The machine's hard parts as one low box: engine, tank, wheels and the tub.
export function raySidecar(b: Sidecar, a: V3, c: V3): number {
  const r = sidecarRules;
  const la = toLocal(b, a), lc = toLocal(b, c);
  const ya = a.y - b.y, yc = c.y - b.y;
  const lo = [-r.back, -r.left, 0.05], hi = [r.front, r.right, 0.85];
  const from = [la.f, la.s, ya], to = [lc.f, lc.s, yc];
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    const d = to[i] - from[i];
    if (Math.abs(d) < 1e-9) { if (from[i] < lo[i] || from[i] > hi[i]) return 1; continue; }
    let u = (lo[i] - from[i]) / d, v = (hi[i] - from[i]) / d;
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
    if (Math.min(a.x, c.x) > b.x + 2 || Math.max(a.x, c.x) < b.x - 2 || Math.min(a.z, c.z) > b.z + 2 || Math.max(a.z, c.z) < b.z - 2) continue;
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

/**
 * A rider's tick. The driver and the sidecar gunner are done here (true);
 * the pillion goes on through the usual soldier step with his feet held on
 * the machine (false), so he aims, fires and reloads his own weapon.
 */
export function operateSidecar(g: Game, p: Soldier, b: Sidecar, seat: SeatName, c: Command): boolean {
  b.riddenAt = g.tick;
  p.yaw = c.yaw;
  p.pitch = Math.max(-0.9, Math.min(0.9, c.pitch));
  seatRider(b, p, seat);
  if (seat === "driver") {
    b.input = alive(b) ? { throttle: c.drive?.throttle ?? 0, turn: c.drive?.turn ?? 0 } : { throttle: 0, turn: 0 };
    p.triggerHeld = !!c.fire;
    p.triggerPressed = false;
    return true;
  }
  if (seat === "gunner") {
    const rel = angle(p.yaw - (b.yaw + sidecarRules.gunBearing));
    b.aimYaw = b.yaw + sidecarRules.gunBearing + Math.max(-sidecarRules.gunArc, Math.min(sidecarRules.gunArc, rel));
    b.aimPitch = Math.max(-0.35, Math.min(0.45, p.pitch));
    const gun = b.gun;
    if ((c.reload || (c.fire && gun.ammo === 0)) && !gun.reloadAt && gun.reserve > 0 && gun.ammo < sidecarRules.gunBelt)
      gun.reloadAt = g.tick + sidecarRules.gunReloadTicks;
    if (c.fire && alive(b) && Math.abs(rel) <= sidecarRules.gunArc) fireGun(g, b, p);
    p.triggerHeld = !!c.fire;
    p.triggerPressed = false;
    return true;
  }
  // The pillion: no walking, jumping, prone or bayonet from the back seat.
  Object.assign(c, { x: 0, z: 0, sprint: false, prone: false, crouch: true, mantle: false, melee: false });
  return false;
}
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function fireGun(g: Game, b: Sidecar, p: Soldier) {
  const gun = b.gun;
  if (gun.reloadAt || gun.ammo <= 0 || g.tick < gun.nextShot) return;
  const profile = weaponProfile({ weapon: "machineGun", weaponId: gun.weaponId });
  const from = gunAt(b);
  // Bumping along, the gun throws its rounds about.
  const spread = 0.014 + Math.min(1, Math.abs(b.speed) / sidecarRules.road) * 0.03;
  const cp = Math.cos(b.aimPitch);
  let d = { x: Math.sin(b.aimYaw) * cp, y: Math.sin(b.aimPitch), z: -Math.cos(b.aimYaw) * cp };
  d = { x: d.x + (g.random() - 0.5) * spread, y: d.y + (g.random() - 0.5) * spread, z: d.z + (g.random() - 0.5) * spread };
  const n = Math.hypot(d.x, d.y, d.z), speed = profile.projectileSpeed;
  const muzzle = { x: from.x + (d.x / n) * 0.7, y: from.y + (d.y / n) * 0.7, z: from.z + (d.z / n) * 0.7 };
  const shot: Projectile = {
    origin: { ...muzzle }, weapon: "machineGun", weaponId: gun.weaponId,
    id: ++g.projectileSequence, damage: profile.damage, actor: p.id, team: p.team, ...muzzle,
    vx: (d.x / n) * speed, vy: (d.y / n) * speed, vz: (d.z / n) * speed,
    remaining: projectileRange, bornAt: g.tick,
  };
  gun.ammo--;
  gun.nextShot = g.tick + sidecarRules.gunShotTicks;
  gun.firedAt = g.tick;
  if (!gun.ammo && gun.reserve) gun.reloadAt = g.tick + sidecarRules.gunReloadTicks;
  p.lastShotAt = g.tick;
  p.protectedUntil = 0;
  g.projectiles.push(shot);
  g.emit({
    type: "fire", weapon: "machineGun", weaponId: gun.weaponId, actor: p.id, projectile: shot.id,
    recoil: { pitch: 0, yaw: 0 }, from: muzzle,
    to: { x: muzzle.x + (shot.vx / speed) * projectileRange, y: muzzle.y + (shot.vy / speed) * projectileRange, z: muzzle.z + (shot.vz / speed) * projectileRange },
  });
}

// ---- Movement ----------------------------------------------------------------

function topSpeed(g: Game, b: Sidecar) {
  const water = streamWater(b.x, b.z, g.map);
  if (water !== undefined && water - b.y > 0.15) return sidecarRules.water;
  return onRoad(g.map, b.x, b.z) ? sidecarRules.road : sidecarRules.field;
}

function drive(g: Game, b: Sidecar) {
  const r = sidecarRules, dt = 1 / 30;
  const { throttle, turn } = b.input;
  const top = topSpeed(g, b);
  // Uphill pulls back, downhill runs on.
  const grade = Math.sin(b.pitch);
  let a = -grade * r.slopePull * (Math.abs(b.speed) > 0.2 || throttle ? 1 : 0);
  if (throttle > 0) a += b.speed < 0 ? r.brake : r.accel * throttle * Math.max(0, 1 - b.speed / top) * 1.6;
  else if (throttle < 0) a += b.speed > 0 ? -r.brake : -r.accel * 0.6 * Math.max(0, 1 + b.speed / r.reverse);
  else a -= Math.sign(b.speed) * Math.min(Math.abs(b.speed) / dt, r.coast);
  // Too steep to climb: it stalls and rolls back.
  if (grade > r.maxGrade && throttle > 0) a = -grade * r.slopePull;
  b.speed += a * dt;
  if (b.speed > top) b.speed = Math.max(top, b.speed - r.brake * dt);
  if (b.speed < -r.reverse) b.speed = -r.reverse;
  if (!throttle && Math.abs(b.speed) < 0.05 && Math.abs(grade) < 0.2) b.speed = 0;
  b.effort = Math.min(1, Math.abs(throttle) * (0.4 + 0.6 * Math.abs(b.speed) / r.road));
  // Steering eases to the bars' lock; the turn tightens with speed up to a limit.
  const want = turn * r.steer * (1 - 0.45 * Math.min(1, Math.abs(b.speed) / r.road));
  b.steer += Math.max(-r.steerRate * dt, Math.min(r.steerRate * dt, want - b.steer));
  let yawRate = (b.speed * Math.tan(b.steer)) / r.wheelbase;
  yawRate = Math.max(-r.maxYawRate, Math.min(r.maxYawRate, yawRate));
  if (Math.abs(b.speed) < 0.01) return;
  const yaw = b.yaw + yawRate * dt, fw = forwardOf(yaw);
  const x = b.x + fw.x * b.speed * dt, z = b.z + fw.z * b.speed * dt;
  const pose = sidecarPose(g.map, x, z, yaw, b.y);
  if (pose.y - b.y > 0.45 || obstructed(g, b, x, z, yaw, pose.y)) {
    crash(g, b);
    return;
  }
  Object.assign(b, { x, z, yaw, y: pose.y, pitch: pose.pitch, roll: pose.roll });
  b.travel += b.speed * dt;
  runDown(g, b);
}

function crash(g: Game, b: Sidecar) {
  const hit = Math.abs(b.speed);
  b.speed = -b.speed * 0.2;
  if (hit < 2) return;
  g.emit({ type: "sidecar", sidecar: b.id, team: b.team, phase: "crash", at: { x: b.x, y: b.y, z: b.z }, speed: hit });
  if (hit > sidecarRules.hurtRidersAbove)
    for (const seat of seatNames) {
      const id = b.seats[seat];
      if (id !== undefined) g.sidecars.hurt(g.players[id], (hit - sidecarRules.hurtRidersAbove) * 9, -1, null, { kind: "fall", weapon: "Motorcycle crash" });
    }
  if (hit > sidecarRules.crashSpeed) damageSidecar(g, b, (hit - sidecarRules.crashSpeed) * 14, -1, null);
}

// Soldiers in the machine's way: friends are shouldered aside, enemies hit
// at speed are run down.
function runDown(g: Game, b: Sidecar) {
  const r = sidecarRules, driver = b.seats.driver;
  for (const q of g.players) {
    if (q.hp <= 0 || q.sidecar !== undefined || q.tank !== undefined || Math.abs(q.y - b.y) > 1.2) continue;
    if (Math.abs(q.x - b.x) > 2.5 || Math.abs(q.z - b.z) > 2.5) continue;
    const l = toLocal(b, q), m = 0.35;
    if (l.f < -r.back - m || l.f > r.front + m || l.s < -r.left - m || l.s > r.right + m) continue;
    if (q.team !== b.team && Math.abs(b.speed) >= r.runDownSpeed && !q.downed) {
      g.emit({ type: "sidecar", sidecar: b.id, team: b.team, phase: "runDown", actor: q.id, at: { x: q.x, y: q.y, z: q.z }, speed: Math.abs(b.speed) });
      g.sidecars.hurt(q, Math.abs(b.speed) * r.runDownDamage, driver ?? -1, driver === undefined ? null : b.team,
        { kind: "collapse", weapon: "Run down by a motorcycle", from: { x: b.x, y: b.y + 0.8, z: b.z } });
    }
    // Out to the nearer side.
    const s = l.s < (r.right - r.left) / 2 ? -r.left - m - 0.05 : r.right + m + 0.05;
    const out = toWorld(b, l.f, s), y = supportHeight(out.x, out.z, g.map, q.y + 0.6, 0.45);
    if (!bodyBlocked(out.x, out.z, y, 0.4, g.map) && Math.abs(y - q.y) < 0.6) Object.assign(q, { x: out.x, z: out.z, y });
  }
}

/** Keeps soldiers on foot out of standing machines (called after each one moves). */
export function keepClearOfSidecars(g: Game, p: Soldier) {
  if (!g.sidecars.list.length || p.sidecar !== undefined) return;
  const r = sidecarRules;
  for (const b of g.sidecars.list) {
    if (Math.abs(b.x - p.x) > 2.5 || Math.abs(b.z - p.z) > 2.5 || Math.abs(p.y - b.y) > 1) continue;
    const l = toLocal(b, p), m = 0.3;
    if (l.f < -r.back - m || l.f > r.front + m || l.s < -r.left - m || l.s > r.right + m) continue;
    const pushes: [number, number][] = [[l.f, -r.left - m], [l.f, r.right + m], [-r.back - m, l.s], [r.front + m, l.s]];
    pushes.sort((a, c) => Math.hypot(a[0] - l.f, a[1] - l.s) - Math.hypot(c[0] - l.f, c[1] - l.s));
    for (const [f, s] of pushes) {
      const out = toWorld(b, f, s);
      if (bodyBlocked(out.x, out.z, p.y, 0.4, g.map)) continue;
      p.x = out.x; p.z = out.z;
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
      else if (!q || q.hp <= 0 || q.sidecar !== b.id) { delete b.seats[seat]; if (q && q.sidecar === b.id) q.sidecar = undefined; }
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
        const seat = (["pillion", "gunner"] as const).find((s) => b.seats[s] === undefined && dist(seatAt(b, s), q) < sidecarRules.carrierBoard);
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
  const speed = Math.min(1, Math.abs(b.speed) / sidecarRules.road), load = Math.max(0, Math.min(1, b.effort));
  const near = own ? 0.8 : Math.min(1, 6 / Math.max(6, distance)) ** 1.1;
  return { beat: 18 + 52 * Math.max(speed, load * 0.7), level: near * (0.4 + 0.6 * load), clank: 0, clatter: 1400 + 1600 * load, whine: 300 + 500 * speed };
}

export const sidecarLabel = (b: Sidecar) => b.state === "wreck" ? "WRECKED" : b.hp < sidecarRules.hp * 0.35 ? "SMOKING" : "RUNNING";
export const seatLabel: Record<SeatName, string> = { driver: "DRIVER", gunner: "SIDECAR GUN", pillion: "PILLION" };
