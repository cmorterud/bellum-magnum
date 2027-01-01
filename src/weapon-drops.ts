// Weapons that fall from the dead and lie on the battlefield until someone
// takes them up. Each dropped weapon is one rigid piece: three points held at
// fixed distances (muzzle, heel of the butt, foot of the grip), integrated
// with Verlet steps against the ground, floors and cover. Three points and
// three rigid links make a single solid body with no joints; it tumbles,
// lands and comes to rest on its side as a real rifle does.
//
// The bodies live in the simulation, so where a weapon lies is the same for
// every client and every replay, and the pickup reach is measured from where
// it is drawn. The toss is seeded from the soldier and the tick rather than
// the game's random stream, so dropping weapons changes no seeded battle.
import { foundWeapon, slungClub } from "./close-quarters";
import { mapTraits } from "./map-traits";
import { beginWeaponChange } from "./weapon-handling";
import { bodyBlocked, supportHeight, type MapDefinition } from "./map";
import { weaponDesign } from "./weapon-design";
import { weaponStats } from "./weapon-stats";
import { pistolOnly, type Loadout, type WeaponState, type FactionId } from "./loadouts";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";
import type { V3 } from "./engine/vec";
import { weaponProfile, type WeaponKind } from "./weapons";

export const weaponDropRules = {
  // Live dropped weapons per match; past it the oldest one is cleared away.
  max: 40,
  // A weapon nobody takes is cleared after three minutes.
  lifetimeTicks: 180 * 30,
  // Reach to take one up: horizontal, and how far above or below the feet.
  reach: 1.6,
  reachHeight: 1.1,
  gravity: 9.81,
  substeps: 2,
  // Points rest this far above the surface they lie on.
  radius: 0.018,
  // Ground contact keeps this share of a point's sliding motion each substep.
  friction: 0.55,
  bounce: 0.25,
  // A body moving less than this (m per tick) for `sleepTicks` stops simulating.
  sleepSpeed: 0.004,
  sleepTicks: 12,
};

export type DropPoints = [V3, V3, V3];
export interface DroppedWeapon {
  id: number;
  weapon: WeaponState;
  // The side and army it was issued to, for the prompt and the stand-in look.
  team: Team;
  faction?: FactionId;
  // Who carried it last.
  owner: number;
  droppedAt: number;
  // The three body points now and one tick ago, in world space.
  points: DropPoints;
  previous: DropPoints;
  // Each point's velocity, m/s.
  velocity: DropPoints;
  // The same points in the weapon's own frame (the frame its model is built
  // in: muzzle toward -z, top toward +y).
  local: DropPoints;
  resting: boolean;
  quiet: number;
  // Fell from a dead man, who lies by it: a spy can take his coat (src/spy.ts).
  fallen?: true;
  // A map's waiting weapon (src/map-armoury.ts): its spot, never cleared away.
  pickup?: string;
}
export interface WeaponDropState {
  list: DroppedWeapon[];
  sequence: number;
}
export const createWeaponDrops = (): WeaponDropState => ({ list: [], sequence: 0 });

const v = (x: number, y: number, z: number): V3 => ({ x, y, z });
const sub = (a: V3, b: V3) => v(a.x - b.x, a.y - b.y, a.z - b.z);
const len = (a: V3) => Math.hypot(a.x, a.y, a.z);
const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: V3, b: V3) => v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const scale = (a: V3, s: number) => v(a.x * s, a.y * s, a.z * s);
const norm = (a: V3) => {
  const l = len(a) || 1;
  return scale(a, 1 / l);
};

// Small seeded hash in [0, 1).
function hash(n: number) {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// The three body points in the weapon's own frame, from its drawn parts: the
// muzzle at the front of the barrel, the heel of the butt at the back, and
// the lowest point under the grip (trigger guard, magazine or pistol grip).
const localCache = new Map<string, DropPoints>();
export function dropShape(kind: WeaponKind, weaponId: string): DropPoints {
  const key = `${kind}:${weaponId}`;
  const cached = localCache.get(key);
  if (cached) return cached;
  const design = weaponDesign({ weapon: kind, weaponId });
  let front = kind === "pistol" ? -0.3 : -0.8,
    back = kind === "pistol" ? 0.1 : 0.42,
    bottom = kind === "pistol" ? -0.17 : -0.12;
  if (design) {
    front = Infinity;
    back = -Infinity;
    bottom = Infinity;
    for (const part of design.parts) {
      // Cylinders and stocks are built along y and turned 90° onto the z axis.
      const turned = Math.abs(Math.abs(part.rotation?.[0] ?? 0) - 90) < 1;
      const depth = turned ? part.size[1] : part.size[2],
        height = turned ? part.size[2] : part.size[1];
      front = Math.min(front, part.at[2] - depth / 2);
      back = Math.max(back, part.at[2] + depth / 2);
      bottom = Math.min(bottom, part.at[1] - height / 2);
    }
  }
  // Too straight a stick to be three points of a solid body.
  if (kind === "club") bottom = -0.1;
  const shape: DropPoints = [v(0, 0.02, front), v(0, -0.06, back), v(0, bottom, (front + back) * 0.15 + back * 0.2)];
  localCache.set(key, shape);
  return shape;
}

// An orthonormal basis for three points: along the first link, then toward
// the third point, then their cross product.
function basis(m: V3, b: V3, c: V3) {
  const z = norm(sub(b, m)),
    toC = sub(c, m);
  const y = norm(sub(toC, scale(z, dot(toC, z))));
  return { x: cross(y, z), y, z };
}
// Position and axes of the weapon's frame for a set of world points: the
// rotation takes the points' basis in the weapon's frame onto the same basis
// in the world.
export function dropFrame(points: DropPoints, local: DropPoints) {
  const w = basis(points[0], points[1], points[2]),
    l = basis(local[0], local[1], local[2]);
  const axis = (k: "x" | "y" | "z") =>
    v(
      w.x.x * l.x[k] + w.y.x * l.y[k] + w.z.x * l.z[k],
      w.x.y * l.x[k] + w.y.y * l.y[k] + w.z.y * l.z[k],
      w.x.z * l.x[k] + w.y.z * l.y[k] + w.z.z * l.z[k],
    );
  const x = axis("x"),
    y = axis("y"),
    z = axis("z"),
    m = points[0],
    o = local[0];
  const origin = v(
    m.x - (x.x * o.x + y.x * o.y + z.x * o.z),
    m.y - (x.y * o.x + y.y * o.y + z.y * o.z),
    m.z - (x.z * o.x + y.z * o.y + z.z * o.z),
  );
  return { origin, x, y, z };
}
export const dropCenter = (d: Pick<DroppedWeapon, "points">) =>
  v(
    (d.points[0].x + d.points[1].x + d.points[2].x) / 3,
    (d.points[0].y + d.points[1].y + d.points[2].y) / 3,
    (d.points[0].z + d.points[1].z + d.points[2].z) / 3,
  );

// Which kit the weapon belongs to, so its sights, periscope or armour-piercing
// rounds work for whoever picks it up.
export function loadoutForWeapon(kind: WeaponKind, weaponId: string): Loadout {
  if (kind === "machineGun") return "support";
  const role = weaponStats.find((w) => w.name === weaponId)?.role;
  return role === "scoped" ? "marksman" : role === "periscope" ? "periscope" : role === "antiTank" ? "antiTank" : "rifleman";
}

interface Toss {
  from?: V3;
  kind?: string;
}
// Place a weapon in the world: as held at the hip or chest, turned to the
// soldier's facing, then thrown by the killing hit with a little spin.
function spawn(g: Game, p: Soldier, held: WeaponState, toss: Toss, gentle: boolean) {
  // It falls as the plain gun (src/gun-fittings.ts): what a plain magazine can't hold goes with the spare rounds.
  const over = Math.max(0, held.ammo - weaponProfile({ weapon: held.kind, weaponId: held.id }).magazine),
    weapon = over ? { ...held, ammo: held.ammo - over, reserve: held.reserve + over } : held;
  const state = g.weaponDrops;
  const local = dropShape(weapon.kind, weapon.id);
  const seed = p.id * 7919 + g.tick * 104729 + state.sequence;
  const r = (i: number) => hash(seed + i * 977);
  const yaw = p.yaw,
    pitch = gentle ? -0.15 : (p.pitch ?? 0) * 0.5 - 0.2;
  const fwd = v(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  const side = v(Math.cos(yaw), 0, Math.sin(yaw));
  const roll = (r(1) - 0.5) * 1.4;
  // The weapon's frame: muzzle (-z) toward the facing, top (+y) mostly up.
  const z = scale(fwd, -1);
  const up0 = norm(cross(side, fwd));
  const up = norm(
    v(
      up0.x * Math.cos(roll) + side.x * Math.sin(roll),
      up0.y * Math.cos(roll) + side.y * Math.sin(roll),
      up0.z * Math.cos(roll) + side.z * Math.sin(roll),
    ),
  );
  const x = cross(up, z);
  const height = gentle ? 0.55 : p.crouched ? 0.85 : 1.2;
  const origin = v(p.x + Math.sin(yaw) * 0.3 + side.x * 0.12, p.y + height, p.z - Math.cos(yaw) * 0.3 + side.z * 0.12);
  const place = (l: V3) =>
    v(
      origin.x + x.x * l.x + up.x * l.y + z.x * l.z,
      origin.y + x.y * l.x + up.y * l.y + z.y * l.z,
      origin.z + x.z * l.x + up.z * l.y + z.z * l.z,
    );
  const points = local.map(place) as DropPoints;
  // Velocity: the soldier's own motion, a push away from what killed them,
  // a blast's throw, and a spin about the grip.
  let push = v(0, 0, 0);
  const blast = toss.kind === "grenade" || toss.kind === "artillery" || toss.kind === "collapse";
  if (toss.from) {
    const away = sub(v(p.x, p.y + 1, p.z), toss.from);
    const flat = norm(v(away.x, 0, away.z));
    push = blast
      ? v(flat.x * (3 + 2 * r(2)), 3 + 2.5 * r(3), flat.z * (3 + 2 * r(2)))
      : v(flat.x * (0.6 + 0.6 * r(2)), 0.3 * r(3), flat.z * (0.6 + 0.6 * r(2)));
  }
  const sideways = gentle ? 0.4 : 0.5 + r(4);
  const lift = gentle ? 0.6 : 0.4 + 1.2 * r(5);
  const velocity = v(
    p.vx * 0.7 + side.x * sideways * (r(6) < 0.5 ? -1 : 1) + push.x,
    lift + push.y,
    p.vz * 0.7 + side.z * sideways * (r(6) < 0.5 ? -1 : 1) + push.z,
  );
  const spin = (gentle ? 0.8 : 1.5 + 3 * r(7)) * (r(8) < 0.5 ? -1 : 1) * (blast ? 2 : 1);
  const tumble = gentle ? 0 : (r(9) - 0.5) * 3;
  const velocity3 = points.map((_, i) => {
    // Ends move opposite ways about the grip for spin (yaw) and tumble (pitch).
    const s = i === 0 ? 1 : i === 1 ? -1 : 0;
    return v(velocity.x + side.x * spin * s, velocity.y + tumble * s, velocity.z + side.z * spin * s);
  }) as DropPoints;
  const drop: DroppedWeapon = {
    id: ++state.sequence,
    weapon: { ...weapon, nextShot: 0, lastShotAt: -1000 },
    team: p.team,
    faction: p.faction,
    owner: p.id,
    droppedAt: g.tick,
    points,
    previous: points.map((q) => ({ ...q })) as DropPoints,
    velocity: velocity3,
    local,
    resting: false,
    quiet: 0,
  };
  state.list.push(drop);
  // Past the cap, clear the oldest at rest first, else the oldest.
  while (state.list.length > weaponDropRules.max) {
    const index = state.list.findIndex((d) => d.resting && !d.pickup);
    state.list.splice(index >= 0 ? index : state.list.findIndex((d) => !d.pickup), 1);
  }
  return drop;
}

function primaryToDrop(p: Soldier) {
  if (!p.inventory || p.unarmed || p.tank !== undefined) return;
  if (pistolOnly(p)) return;
  const primary = p.flamePrimary ?? p.inventory.primary;
  return !primary || primary.kind === "flamethrower" || primary.kind === "pistol" ? undefined : primary;
}
/** Whether the weapon in his hands would fall from them if he died now. */
export function dropsHeldWeapon(p: Soldier) {
  const primary = primaryToDrop(p);
  return !!primary && p.equippedSlot !== "sidearm" && p.weapon === primary.kind && p.weaponId === primary.id;
}

// What a soldier lets fall at death: the primary weapon, live ammunition and
// all. The set-up kits (emplacement, mortar) carry only a pistol; a tank's crew
// die inside it; the flame kit drops itself (src/flamethrower.ts), with the
// rifle it replaced.
export function dropOnDeath(g: Game, p: Soldier, toss: Toss = {}) {
  p.weaponDropped = false;
  const club = p.club;
  p.club = p.slung = undefined;
  if (club) spawn(g, p, foundWeapon("club"), toss, false);
  else if (p.id !== 0 && !g.humanPlayerIds.includes(p.id) && !mapTraits(g.map).practice && !mapTraits(g.map).testRange) {
    if (slungClub(p.id, g.tick)) spawn(g, p, foundWeapon("club"), toss, false);
  }
  const primary = primaryToDrop(p);
  if (!primary) return;
  const live = dropsHeldWeapon(p);
  const weapon: WeaponState = live ? { ...primary, ammo: p.ammo, reserve: p.reserve } : { ...primary };
  spawn(g, p, weapon, toss, false).fallen = true;
  p.weaponDropped = live;
  g.emit({ type: "weaponDrop", actor: p.id, weaponId: weapon.id });
}

/** A man who gives up throws down what he holds. Whether anything fell. */
export function layDown(g: Game, p: Soldier): boolean {
  const primary = primaryToDrop(p);
  if (!primary || !dropsHeldWeapon(p)) return false;
  spawn(g, p, { ...primary, ammo: p.ammo, reserve: p.reserve }, {}, true);
  g.emit({ type: "weaponDrop", actor: p.id, weaponId: primary.id });
  return true;
}

const surface = (map: MapDefinition, q: V3) => supportHeight(q.x, q.z, map, q.y + 0.25) + weaponDropRules.radius;
const blockedAt = (map: MapDefinition, q: V3) => bodyBlocked(q.x, q.z, q.y - 0.02, 0.02, map, 0.04);

// One tick of the rigid body: substeps of move, keep the three links rigid,
// stop at walls, rest on the ground with friction and a small bounce.
// Returns the fastest point's speed in metres per tick.
function stepBody(map: MapDefinition, d: DroppedWeapon) {
  const n = weaponDropRules.substeps,
    h = 1 / 30 / n;
  const rest = d.local.map((a, i) => len(sub(a, d.local[(i + 1) % 3])));
  d.previous = d.points.map((q) => ({ ...q })) as DropPoints;
  let fastest = 0;
  for (let s = 0; s < n; s++) {
    const before = d.points.map((q) => ({ ...q }));
    for (let i = 0; i < 3; i++) {
      const q = d.points[i],
        u = d.velocity[i];
      u.y -= weaponDropRules.gravity * h;
      d.points[i] = v(q.x + u.x * h, q.y + u.y * h, q.z + u.z * h);
    }
    const grounded = [false, false, false];
    for (let k = 0; k < 4; k++) {
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3,
          a = d.points[i],
          b = d.points[j];
        const delta = sub(b, a),
          l = len(delta) || 1e-6,
          diff = (l - rest[i]) / l / 2;
        d.points[i] = v(a.x + delta.x * diff, a.y + delta.y * diff, a.z + delta.z * diff);
        d.points[j] = v(b.x - delta.x * diff, b.y - delta.y * diff, b.z - delta.z * diff);
      }
      for (let i = 0; i < 3; i++) {
        const q = d.points[i],
          o = before[i];
        if (blockedAt(map, q) && !blockedAt(map, v(o.x, q.y, o.z))) d.points[i] = v(o.x, q.y, o.z);
        const floor = surface(map, d.points[i]);
        if (d.points[i].y < floor) {
          d.points[i] = v(d.points[i].x, floor, d.points[i].z);
          grounded[i] = true;
        }
      }
    }
    for (let i = 0; i < 3; i++) {
      const q = d.points[i],
        o = before[i],
        u = d.velocity[i];
      const fallSpeed = u.y;
      u.x = (q.x - o.x) / h;
      u.y = (q.y - o.y) / h;
      u.z = (q.z - o.z) / h;
      if (grounded[i]) {
        u.x *= weaponDropRules.friction;
        u.z *= weaponDropRules.friction;
        u.y = fallSpeed < -1.5 ? -fallSpeed * weaponDropRules.bounce : Math.max(0, u.y);
      }
      fastest = Math.max(fastest, len(u) / 30);
    }
  }
  return fastest;
}

export function advanceWeaponDrops(g: Game) {
  const state = g.weaponDrops;
  if (!state.list.length) return;
  state.list = state.list.filter((d) => g.tick - d.droppedAt < weaponDropRules.lifetimeTicks);
  for (const d of state.list) {
    if (d.resting) continue;
    const moved = stepBody(g.map, d);
    d.quiet = moved < weaponDropRules.sleepSpeed ? d.quiet + 1 : 0;
    // Anything that falls out of the world is gone.
    if (d.points[0].y < -50) d.droppedAt = -Infinity;
    if (d.quiet >= weaponDropRules.sleepTicks) {
      d.resting = true;
      d.previous = d.points.map((q) => ({ ...q })) as DropPoints;
      for (const u of d.velocity) u.x = u.y = u.z = 0;
    }
  }
}

// The ground under a resting weapon can be blown away; wake bodies near a blast.
export function wakeWeaponDrops(g: Game, at: V3, radius: number, power = 0) {
  for (const d of g.weaponDrops.list) {
    const c = dropCenter(d),
      dx = c.x - at.x,
      dy = c.y - at.y,
      dz = c.z - at.z,
      distance = Math.hypot(dx, dy, dz);
    if (distance > radius) continue;
    d.resting = false;
    d.quiet = 0;
    if (!power) continue;
    const k = power * (1 - distance / radius),
      l = distance || 1;
    d.velocity = d.points.map((_, i) =>
      v((dx / l) * k * (1 + 0.3 * (i - 1)), k * 1.2 * (1 + 0.2 * i), (dz / l) * k * (1 - 0.3 * (i - 1))),
    ) as DropPoints;
  }
}

export function canTakeWeapons(g: Game, p: Soldier) {
  return (
    p.hp > 0 &&
    !!p.inventory &&
    !p.unarmed &&
    !p.downed &&
    p.tank === undefined &&
    p.mountedGun === undefined &&
    p.flameKit === undefined &&
    p.loadout !== "emplacement" &&
    p.loadout !== "mortar" &&
    // In an enemy's coat he keeps the rifle that came with it (src/spy.ts).
    !p.coat &&
    !p.melee &&
    !p.mantle &&
    g.tick >= p.throwUntil &&
    !g.ctf?.flags.some((f) => f.carrier === p.id)
  );
}
// The nearest dropped weapon within reach that differs from the one carried.
export function nearestDrop(g: Game, p: Soldier) {
  if (!g.weaponDrops.list.length || !canTakeWeapons(g, p)) return undefined;
  const carried = p.equippedSlot === "sidearm" ? p.inventory!.primary.id : p.weaponId;
  let best: DroppedWeapon | undefined,
    bestDistance = weaponDropRules.reach;
  for (const d of g.weaponDrops.list) {
    // A club hangs from the belt: one is enough.
    if (d.weapon.kind === "club" && p.club) continue;
    if (d.weapon.id === carried && d.weapon.ammo + d.weapon.reserve === 0) continue;
    const c = dropCenter(d),
      distance = Math.hypot(c.x - p.x, c.z - p.z);
    if (distance < bestDistance && Math.abs(c.y - p.y) < weaponDropRules.reachHeight) {
      best = d;
      bestDistance = distance;
    }
  }
  return best;
}

// Take up a dropped weapon in place of the carried primary, which is laid
// down where the soldier stands. The new weapon comes with the rounds left in
// it; the soldier's kit follows it, so a scoped rifle has its sights and an
// anti-tank rifle its armour-piercing rounds, until the next life.
export function pickUpWeapon(g: Game, p: Soldier) {
  const drop = nearestDrop(g, p);
  if (!drop || !p.inventory) return false;
  if (drop.weapon.kind === "club") {
    g.weaponDrops.list.splice(g.weaponDrops.list.indexOf(drop), 1);
    p.club = true;
    g.emit({ type: "weaponPickup", actor: p.id, weaponId: drop.weapon.id, ammo: 0, reserve: 0, owner: drop.owner });
    return true;
  }
  g.weaponDrops.list.splice(g.weaponDrops.list.indexOf(drop), 1);
  armWith(g, p, drop.weapon);
  const { id, ammo, reserve } = drop.weapon;
  g.emit({ type: "weaponPickup", actor: p.id, weaponId: id, ammo, reserve, owner: drop.owner });
  return true;
}

/** Puts a weapon in a soldier's hands in place of his primary, which is laid down where he stands. */
export function armWith(g: Game, p: Soldier, weapon: WeaponState) {
  if (!p.inventory) return;
  p.slung = undefined;
  beginWeaponChange(p, g.tick);
  g.emit({ type: "weaponAction", actor: p.id, action: "holster", weaponId: p.weaponId });
  const inHand = p.equippedSlot !== "sidearm";
  const old: WeaponState = inHand
    ? { kind: p.weapon, id: p.weaponId ?? p.weapon, ammo: p.ammo, reserve: p.reserve, nextShot: p.nextShot, lastShotAt: p.lastShotAt }
    : { ...p.inventory.primary };
  p.fitting = undefined;
  if (old.kind !== "pistol" && old.kind !== "flamethrower" && !pistolOnly(p)) {
    const laid = spawn(g, p, old, {}, true);
    laid.team = p.team;
    laid.faction = p.faction;
    g.emit({ type: "weaponDrop", actor: p.id, weaponId: old.id });
  }
  const next: WeaponState = { ...weapon, nextShot: g.tick + 15, lastShotAt: -1000 };
  p.inventory.primary = next;
  p.equippedSlot = "primary";
  p.weapon = next.kind;
  p.weaponId = next.id;
  p.ammo = next.ammo;
  p.reserve = next.reserve;
  p.nextShot = next.nextShot;
  p.lastShotAt = next.lastShotAt;
  p.reloadAt = 0;
  p.aimSince = -1;
  p.aimMotion = undefined;
  p.triggerHeld = true;
  p.triggerPressed = false;
  p.recoilPitch = p.recoilYaw = p.recoilShots = 0;
  const kit = loadoutForWeapon(next.kind, next.id);
  // A spy with a plain rifle is still a spy.
  if (p.loadout !== "spy" || kit !== "rifleman") p.loadout = kit;
  p.scavenged = true;
}

// Lay a weapon at rest on a surface, as on a range table: on its side, muzzle
// along `yaw` (0 = toward -z), its lowest point `at.y` up. It stays until
// someone takes it (`keep`), or for the usual lifetime.
export function layWeapon(g: Game, weapon: WeaponState, at: V3, yaw: number, owner: { team: Team; faction?: FactionId }, keep = true) {
  const state = g.weaponDrops;
  const local = dropShape(weapon.kind, weapon.id);
  // Muzzle (-z) along the facing; the weapon's top (+y) turned sideways.
  const z = v(-Math.sin(yaw), 0, Math.cos(yaw)),
    up = v(Math.cos(yaw), 0, Math.sin(yaw)),
    x = cross(up, z);
  const place = (l: V3) =>
    v(x.x * l.x + up.x * l.y + z.x * l.z, x.y * l.x + up.y * l.y + z.y * l.z + 0.05, x.z * l.x + up.z * l.y + z.z * l.z);
  const raw = local.map(place);
  const centre = v((raw[0].x + raw[1].x + raw[2].x) / 3, 0, (raw[0].z + raw[1].z + raw[2].z) / 3);
  const points = raw.map((q) => v(q.x - centre.x + at.x, q.y + at.y + weaponDropRules.radius, q.z - centre.z + at.z)) as DropPoints;
  const drop: DroppedWeapon = {
    id: ++state.sequence,
    weapon: { ...weapon, nextShot: 0, lastShotAt: -1000 },
    team: owner.team,
    faction: owner.faction,
    owner: -1,
    droppedAt: keep ? Infinity : g.tick,
    points,
    previous: points.map((q) => ({ ...q })) as DropPoints,
    velocity: points.map(() => v(0, 0, 0)) as DropPoints,
    local,
    resting: true,
    quiet: weaponDropRules.sleepTicks,
  };
  state.list.push(drop);
  return drop;
}
