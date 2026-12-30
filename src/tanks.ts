// Tanks on Ypres (briefing toggle, or ?tanks=1).
//
// One tank a side at a time. A bot crews it by default; a human who climbs in
// takes command and the bot climbs out. Tanks are slow, cross ordinary
// trenches, flatten wire and push over shattered trees.
//
// Ordinary bullets never wear a tank down. They "splash" it: rounds striking
// the plates blur the crew's view, spoil their aim and slow a bot driver. Hull
// damage comes from explosions (grenades on or against the plates, the
// period's bundled charges; artillery; other tanks' guns) and from Support's
// anti-tank kit, whose rounds go through the plate (src/anti-tank.ts). A badly hurt
// tank throws a track and becomes a pillbox; a destroyed one leaves a wreck
// that stops bullets, and its crew bail out. Tanks also ditch in gaps too
// wide to bridge, such as shell-widened trenches, and now and then stall.
import { tankWaits } from "./lull";
import { sceneHolds } from "./phase-scenes";
import { smokeHides } from "./smoke";
import { objectiveOpen } from "./offensive";
import { angleDelta } from "./awareness";
import { carriedFlag } from "./ctf";
import { crushWire, damageVegetation, type DestructionChange, type ExplosionProfile } from "./destruction";
import type { DamageDetails } from "./combat-history";
import { factionFor, type FactionId } from "./loadouts";
import { beyondPlayArea, bodyBlocked, dist, groundHeight, outOfBounds, supportHeight, type MapDefinition } from "./map";
import type { Game } from "./simulation";
import { projectileRange } from "./combat-rules";
import type { Projectile, Soldier, Team } from "./sim-types";
import { idle, type Command } from "./command";
import { raySphere, type Vec, type V3 } from "./engine/vec";
import { hitCentres, hitRadius } from "./crouch";
import { tankHullPoints, tankImmobilizedBelow, weaponStats } from "./weapon-stats";
import { equippedStats, weaponProfile } from "./weapons";
import {
  fieldGunApProfile,
  fieldGunArmour,
  fieldGunHeOnArmour,
  fieldGunHeProfile,
  fieldGunSpecs,
  type FieldGunModel,
  type FieldGunShell,
} from "./field-gun-stats";
import { rayShields } from "./field-guns";
import { botWorkRules, dueOn } from "./ai/scheduler";
import { blockRouteNear, continueTankPlan, routeRules, startTankPlan, type TankPlan, type TankRoute } from "./tank-routes";
import { mapTraits } from "./map-traits";
import { fogSight } from "./morning-fog";

export const tankRules = {
  length: 8,
  width: 3.4,
  height: 2.45,
  // Walking pace is 4.5 m/s. A Mark IV managed about 6 km/h on good ground;
  // these make about 4.7 km/h and turn slowly.
  maxSpeed: 1.3,
  reverseSpeed: 0.55,
  acceleration: 0.35,
  turnRate: 0.2,
  hp: tankHullPoints,
  // Below this share of its hull points a tank has thrown a track.
  immobilizedBelow: tankImmobilizedBelow,
  // Obstacles up to this high are climbed or crushed.
  climb: 1.25,
  maxSlope: 0.6,
  // Gaps at least this wide under both tracks ditch the tank. The maps' fire
  // trenches, firing step included, are about 4.5 m across; a shell-widened
  // stretch or a long junction bay is wider.
  ditchGap: 5.5,
  // The hull stays level until its middle is this far past a lip.
  overhang: 1.5,
  ditchTicks: 20 * 30,
  stallTicks: 8 * 30,
  boardRange: 1.6,
  respawnTicks: 90 * 30,
  // Asked to move this long without moving, a tank with no move open in any
  // direction is wedged, and the crew work her free.
  wedgedTicks: 45,
  // Metres a second while grinding free, and the farthest it will look.
  freeingSpeed: 1.3,
  freeingReach: 9,
  // A bot driver that has got no closer to its objective in this long
  // closes the stretch it is on and plans another way.
  closerWithin: 10 * 30,
  refillTicks: 15 * 30,
  wrecksPerTeam: 2,
  mgShotTicks: 4,
  mgBelt: 250,
  mgReserve: 1500,
  mgReloadTicks: 4 * 30,
  cannonReloadTicks: Math.round(3.5 * 30),
  cannonAmmo: 40,
  cannonRange: 90,
  // Metres a second: fast, but slow enough to see the shell cross the field.
  shellSpeed: 330,
  splashPerHit: 0.05,
  slitSplash: 0.15,
  splashDecayPerTick: 0.3 / 30,
  // Bot drivers stop this far short of the flag they are taking.
  standoff: 9,
  sight: 60,
};

// A tank gun's high-explosive shell: well short of a field gun's. It bursts
// on contact and barely marks the ground, so it leaves terrain (and the bots'
// routes over it) alone; it still knocks cover about.
export const tankShellProfile: ExplosionProfile = {
  kind: "tank-shell",
  radius: 5,
  damage: 150,
  structuralRadius: 3,
  structuralDamage: 140,
  craterRadius: 0,
  craterDepth: 0,
  terrainReach: 0,
};

export type TankModel = "mark-iv" | "a7v" | "saint-chamond";
export type TankCondition = "mobile" | "ditched" | "stalled" | "immobilized" | "wreck" | "freeing";
// A wedged tank grinding free: from one pose to the next over a few seconds.
export interface TankFreeing {
  from: { x: number; z: number; yaw: number };
  to: { x: number; z: number; yaw: number };
  start: number;
  end: number;
}
export interface Tank extends V3 {
  id: number;
  team: Team;
  model: TankModel;
  name: string;
  yaw: number;
  pitch: number;
  roll: number;
  // Last tick's pose, for drawing between ticks.
  previous: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };
  speed: number;
  // Metres travelled, for the track animation.
  travel: number;
  hp: number;
  state: TankCondition;
  until: number;
  gap: number;
  driver?: number;
  splash: number;
  aimYaw: number;
  aimPitch: number;
  // Where the commander's crosshair rests, and which machine-gun mount
  // (an index into machineGunMounts) can bear on it, or -1 when none can.
  aim: V3;
  mg: { ammo: number; reserve: number; nextShot: number; reloadAt: number; weaponId: string; mount: number };
  // refused: the last tick the trigger was held while the gun could not fire.
  // firedAt and muzzle: the last shot, for the smoke drawn at the barrel.
  // clear: whether the gun has a line to the crosshair (a gun low in the hull
  // cannot see down into a trench the commander's raised view looks into).
  cannon: { ammo: number; nextShot: number; held: boolean; refused: number; firedAt: number; muzzle: V3; clear: boolean };
  knockedOutAt?: number;
  // Ticks the driver has asked to move without the hull moving, and the
  // glide that frees a wedged tank (src/tanks.ts freeTank).
  stuck?: number;
  freeing?: TankFreeing;
  // How hard the engine works, 0 idle to 1 flat out: presentation only
  // (engine note, exhaust).
  effort?: number;
  bot: {
    objective?: Vec;
    nextPlan: number;
    target: number;
    nextScan: number;
    check: Vec & { tick: number; yaw?: number };
    reverseUntil: number;
    turn: number;
    heading?: number;
    nextSteer: number;
    strikes?: number;
    best?: { d: number; tick: number };
  };
}
export type TankEvent = {
  type: "tank";
  tank: number;
  team: Team;
  phase:
    | "spawn"
    | "board"
    | "exit"
    | "cannon"
    | "ditched"
    | "unditched"
    | "stalled"
    | "restarted"
    | "immobilized"
    | "knockedOut"
    | "crush"
    | "pierced"
    | "freeing"
    | "freed";
  actor?: number;
  at: V3;
  to?: V3;
  // "pierced": hull points the round took, the round, whether it went in at
  // the vision slits and whether it wounded the crew.
  damage?: number;
  projectile?: number;
  slit?: boolean;
  crew?: boolean;
};
type Hurt = (p: Soldier, amount: number, source: number, team: Team | null, details: DamageDetails) => void;
// A main-gun shell in flight: flat and fast, it bursts on whatever it meets
// or where its range runs out.
export interface TankShell extends V3 {
  id: number;
  tank: number;
  actor: number;
  team: Team;
  vx: number;
  vy: number;
  vz: number;
  remaining: number;
  previous: V3;
  // A field gun's round (src/field-guns.ts); `tank` is then the gun's owner.
  shell?: FieldGunShell;
  gun?: FieldGunModel;
}
export interface TankState {
  enabled: boolean;
  list: Tank[];
  shells: TankShell[];
  sequence: number;
  nextSpawn: Record<Team, number>;
  fillAt: Record<Team, number>;
  hurt: Hurt;
  destroy: (actor: number, change: DestructionChange) => void;
  // Bot drivers' planned routes (src/tank-routes.ts), kept off the tank so
  // co-op snapshots do not carry them.
  routes?: Map<number, TankRoute>;
  plannedAt?: number;
}

// Not on Verdun: no tanks fought there. It is set in June 1916, and the French
// Saint-Chamond first fought in May 1917. The model stays for a later map.
// Spring Offensive (March 1918) fields the Mark IV and the A7V.
export const supportsTanks = (map: Pick<MapDefinition, "id">) => !!mapTraits(map).tanks;

/** Whether a side brings tanks up on a map that has them (OffensivePlan.defenderTanks). */
export const fieldsTanks = (map: Pick<MapDefinition, "id" | "offensive">, team: Team) =>
  supportsTanks(map) && !(map.offensive?.defenderTanks === false && team !== map.offensive.attacker);

const models: Record<FactionId, { model: TankModel; name: string }> = {
  british: { model: "mark-iv", name: "Mark IV" },
  german: { model: "a7v", name: "A7V" },
  french: { model: "saint-chamond", name: "Saint-Chamond" },
  // No tanks fought at Gallipoli; these only answer if a debug override puts
  // the Gallipoli armies on a tank map.
  anzac: { model: "mark-iv", name: "Mark IV" },
  ottoman: { model: "a7v", name: "A7V" },
  trainingBlue: { model: "mark-iv", name: "Mark IV" },
  trainingRed: { model: "a7v", name: "A7V" },
};
export const tankModelFor = (map: Pick<MapDefinition, "id">, team: Team) => models[factionFor(map, team)];
export const tankGun = (model: TankModel) => (model === "mark-iv" ? "6-pounder" : model === "a7v" ? "57 mm gun" : "75 mm gun");

// The machine guns each tank carries, in its own frame: f metres forward of
// the centre, s to the right, y above the tracks' bottom. Each swings `arc`
// radians either side of its rest `bearing` (0 ahead, positive to the right).
// Whichever mount can bear on the crosshair and is nearest to it fires, so
// the gun the player sees firing is a real one, and a target no mount can
// reach (dead astern of the Mark IV, dead ahead of nothing) needs the hull
// turned. The renderer draws the same mounts.
export interface GunMount {
  name: string;
  f: number;
  s: number;
  y: number;
  bearing: number;
  arc: number;
}
const side = (name: string, f: number, s: number, y: number, bearing: number, arc: number): GunMount[] => [
  { name: `left ${name}`, f, s: -s, y, bearing: -bearing, arc },
  { name: `right ${name}`, f, s, y, bearing, arc },
];
export const machineGunMounts: Record<TankModel, GunMount[]> = {
  // A male Mark IV: a gun in the front plate, one at the back of each
  // sponson and one in the rear door.
  "mark-iv": [
    { name: "front gun", f: 3.25, s: 0, y: 1.3, bearing: 0, arc: 0.65 },
    ...side("sponson gun", -0.1, 2.05, 1.25, Math.PI / 2 + 0.25, 1.3),
    { name: "rear gun", f: -3.3, s: 0, y: 1.45, bearing: Math.PI, arc: 0.6 },
  ],
  // The A7V: six Maxims, two down each side and two in the rear plate.
  a7v: [
    ...side("bow gun", 1.6, 1.62, 1.45, 1.05, 1.2),
    ...side("waist gun", -0.8, 1.62, 1.45, Math.PI / 2 + 0.2, 0.9),
    ...side("stern gun", -3.35, 0.8, 1.6, Math.PI, 0.75),
  ],
  // The Saint-Chamond: a bow gun beside the 75, one each side and one astern.
  "saint-chamond": [
    { name: "bow gun", f: 3.6, s: 0.75, y: 1.6, bearing: 0, arc: 0.8 },
    ...side("side gun", 0.5, 1.4, 1.6, Math.PI / 2, 1.1),
    { name: "stern gun", f: -3.85, s: 0, y: 1.6, bearing: Math.PI, arc: 0.85 },
  ],
};

export function createTanks(g: Game, enabled: boolean, hurt: Hurt, destroy: TankState["destroy"]): TankState {
  const state: TankState = {
    enabled: (enabled || !!g.map.hold) && (supportsTanks(g.map) || !!mapTraits(g.map).practice),
    list: [],
    shells: [],
    sequence: 0,
    nextSpawn: { blue: 0, red: 0 },
    fillAt: { blue: 0, red: 0 },
    hurt,
    destroy,
  };
  return state;
}

// ---- Geometry -----------------------------------------------------------

const forwardOf = (yaw: number) => ({ x: Math.sin(yaw), z: -Math.cos(yaw) });
const rightOf = (yaw: number) => ({ x: Math.cos(yaw), z: Math.sin(yaw) });
// A world point in the hull's frame: f forward, s to the right.
export function toLocal(t: { x: number; z: number; yaw: number }, p: Vec) {
  const dx = p.x - t.x,
    dz = p.z - t.z;
  return { f: dx * Math.sin(t.yaw) - dz * Math.cos(t.yaw), s: dx * Math.cos(t.yaw) + dz * Math.sin(t.yaw) };
}
export function toWorld(t: { x: number; z: number; yaw: number }, f: number, s: number): Vec {
  const fw = forwardOf(t.yaw),
    r = rightOf(t.yaw);
  return { x: t.x + fw.x * f + r.x * s, z: t.z + fw.z * f + r.z * s };
}
const halfL = tankRules.length / 2,
  halfW = tankRules.width / 2;

export function insideTank(t: Tank, p: V3, margin = 0) {
  const l = toLocal(t, p);
  return Math.abs(l.f) < halfL + margin && Math.abs(l.s) < halfW + margin && p.y > t.y - margin && p.y < t.y + tankRules.height + margin;
}

// Distance from a point to the hull box (0 inside).
export function hullDistance(t: Tank, p: V3) {
  const l = toLocal(t, p);
  const df = Math.max(0, Math.abs(l.f) - halfL),
    ds = Math.max(0, Math.abs(l.s) - halfW);
  const dy = Math.max(0, t.y - p.y, p.y - (t.y + tankRules.height));
  return Math.hypot(df, ds, dy);
}

// First hit of segment a→b on the hull box, as a fraction (1 = no hit).
export function rayHull(t: Tank, a: V3, b: V3): number {
  const la = toLocal(t, a),
    lb = toLocal(t, b);
  const o = [la.f, la.s, a.y],
    d = [lb.f - la.f, lb.s - la.s, b.y - a.y];
  const lo = [-halfL, -halfW, t.y],
    hi = [halfL, halfW, t.y + tankRules.height];
  let t0 = 0,
    t1 = 1;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < lo[i] || o[i] > hi[i]) return 1;
      continue;
    }
    let u = (lo[i] - o[i]) / d[i],
      v = (hi[i] - o[i]) / d[i];
    if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u);
    t1 = Math.min(t1, v);
    if (t0 > t1) return 1;
  }
  return t0;
}

export function rayTanks(g: Partial<Pick<Game, "tanks">>, a: V3, b: V3, ignore?: Tank): { t: number; tank?: Tank } {
  let best = 1,
    hit: Tank | undefined;
  for (const tank of g.tanks?.list ?? []) {
    if (tank === ignore) continue;
    // Cheap reject: segment far from the hull.
    const mx = (a.x + b.x) / 2,
      mz = (a.z + b.z) / 2,
      half = Math.hypot(b.x - a.x, b.z - a.z) / 2;
    if (Math.hypot(mx - tank.x, mz - tank.z) > half + 5) continue;
    const t = rayHull(tank, a, b);
    if (t < best) {
      best = t;
      hit = tank;
    }
  }
  return { t: best, tank: hit };
}

// Scratch rows for tankPose: route planning calls it some thousands of times
// a tick, and fresh arrays, slices and spreads there fed the collector.
const poseLeft = new Float64Array(17),
  poseRight = new Float64Array(17);
const rowMax = (list: Float64Array, from: number, to: number) => {
  let m = -Infinity;
  for (let i = from; i <= to; i++) if (list[i] > m) m = list[i];
  return m;
};
// Sample the ground under both tracks. The hull rests on the highest support
// front and back, so it bridges an ordinary trench without dropping into it.
export function tankPose(map: MapDefinition, x: number, z: number, yaw: number) {
  const fw = forwardOf(yaw),
    r = rightOf(yaw),
    track = halfW - 0.45,
    n = 17;
  const left = poseLeft,
    right = poseRight;
  for (let i = 0; i < n; i++) {
    const f = -halfL + (i * tankRules.length) / (n - 1);
    left[i] = groundHeight(x + fw.x * f + r.x * -track, z + fw.z * f + r.z * -track, map);
    right[i] = groundHeight(x + fw.x * f + r.x * track, z + fw.z * f + r.z * track, map);
  }
  // Front and rear supports overlap about the middle, so a hull whose centre
  // of gravity is still close to a lip stays level instead of nosing in.
  const mid = (n - 1) / 2,
    overlap = Math.round((tankRules.overhang / tankRules.length) * (n - 1));
  const front = Math.max(rowMax(left, mid - overlap, n - 1), rowMax(right, mid - overlap, n - 1));
  const rear = Math.max(rowMax(left, 0, mid + overlap), rowMax(right, 0, mid + overlap));
  const l = rowMax(left, 0, n - 1),
    rt = rowMax(right, 0, n - 1);
  const y = (front + rear) / 2;
  const pitch = Math.atan2(front - rear, halfL);
  const roll = Math.atan2(l - rt, track * 2);
  // The widest stretch where the ground under both tracks falls more than a
  // metre below the hull. Its ends are found between samples, so the width
  // does not jump as the hull creeps over a lip.
  const step = tankRules.length / (n - 1);
  const margin = (i: number) => Math.max(left[i], right[i]) - (y + (((-halfL + i * step) / halfL) * (front - rear)) / 2 - 1);
  let gap = 0,
    start = -1;
  for (let i = 0; i <= n; i++) {
    const m = i < n ? margin(i) : 1;
    if (m < 0 && start < 0) {
      const before = i > 0 ? margin(i - 1) : 0;
      start = i > 0 ? i - 1 + before / (before - m) : 0;
    } else if (m >= 0 && start >= 0) {
      const inside = margin(i - 1);
      const end = i < n ? i - 1 + inside / (inside - m) : n - 1;
      gap = Math.max(gap, (end - start) * step);
      start = -1;
    }
  }
  return { y, pitch, roll, gap };
}

// Broad phase for hull tests: boxes bucketed in 8 m cells, each widened by
// the hull's reach, so a pose looks at a few dozen boxes, not the whole map.
const bucketSize = 8;
const boxBuckets = new WeakMap<
  MapDefinition,
  { boxes: MapDefinition["boxes"]; length: number; revision: number; cells: Map<number, MapDefinition["boxes"]> }
>();
const noBoxes: MapDefinition["boxes"] = [];
const bucketKey = (ix: number, iz: number) => (ix + 4096) * 8192 + iz + 4096;
function boxesNear(map: MapDefinition, x: number, z: number) {
  const revision = map.destruction?.revision ?? 0;
  let lookup = boxBuckets.get(map);
  if (!lookup || lookup.boxes !== map.boxes || lookup.length !== map.boxes.length || lookup.revision !== revision) {
    const cells = new Map<number, MapDefinition["boxes"]>(),
      reach = Math.hypot(tankRules.length / 2, tankRules.width / 2) + 0.1;
    for (const b of map.boxes)
      for (let ix = Math.floor((b.x - b.w / 2 - reach) / bucketSize); ix <= Math.floor((b.x + b.w / 2 + reach) / bucketSize); ix++)
        for (let iz = Math.floor((b.z - b.d / 2 - reach) / bucketSize); iz <= Math.floor((b.z + b.d / 2 + reach) / bucketSize); iz++) {
          const key = bucketKey(ix, iz),
            bucket = cells.get(key);
          if (bucket) bucket.push(b);
          else cells.set(key, [b]);
        }
    boxBuckets.set(map, (lookup = { boxes: map.boxes, length: map.boxes.length, revision, cells }));
  }
  return lookup.cells.get(bucketKey(Math.floor(x / bucketSize), Math.floor(z / bucketSize))) ?? noBoxes;
}

const crushable = new Set(["sandbag", "wire", "log", "stump", "rubble", "brush"]);
// How far the hull's worst corner pokes past the play area (positive: too far).
function edgeScore(g: Game, pose: { x: number; z: number; yaw: number }) {
  let worst = -Infinity;
  for (const [f, s] of [
    [halfL, halfW],
    [halfL, -halfW],
    [-halfL, halfW],
    [-halfL, -halfW],
  ]) {
    const corner = toWorld(pose, f, s);
    worst = Math.max(worst, beyondPlayArea(corner.x, corner.z, g.map) + 0.5 + (outOfBounds(corner.x, corner.z, 1, g.map) ? 10 : 0));
  }
  return worst;
}
type Obstacle =
  | { kind: "solid"; edge?: boolean; box?: MapDefinition["boxes"][number]; tank?: Tank }
  | { kind: "tree"; at: V3; box?: MapDefinition["boxes"][number] }
  | null;
// The first obstacle the hull would overlap at this pose.
function obstacle(g: Game, self: Tank | undefined, x: number, z: number, yaw: number, y: number, ignore?: Set<unknown>): Obstacle {
  const pose = { x, z, yaw };
  // A hull already over the edge may still back away from it.
  const edge = edgeScore(g, pose);
  if (edge > 0 && !(ignore?.has("edge") && edge <= edgeScore(g, self ?? pose) + 1e-6)) return { kind: "solid", edge: true };
  const reach = Math.hypot(halfL, halfW);
  const fw = forwardOf(yaw),
    r = rightOf(yaw);
  for (const b of boxesNear(g.map, x, z)) {
    if (ignore?.has(b)) continue;
    if (Math.abs(b.x - x) > reach + b.w / 2 || Math.abs(b.z - z) > reach + b.d / 2) continue;
    const base = b.baseY ?? 0,
      top = base + b.h;
    if (top <= y + tankRules.climb || base >= y + tankRules.height) continue;
    if (crushable.has(b.kind) && top <= y + 1.6) continue;
    if (b.kind === "wood" && Math.max(b.w, b.d) <= 0.3) continue;
    // Separating axes: the box's two and the hull's two.
    const dx = b.x - x,
      dz = b.z - z;
    const hullOnX = halfL * Math.abs(fw.x) + halfW * Math.abs(r.x),
      hullOnZ = halfL * Math.abs(fw.z) + halfW * Math.abs(r.z);
    if (Math.abs(dx) > b.w / 2 + hullOnX || Math.abs(dz) > b.d / 2 + hullOnZ) continue;
    const boxOnF = (b.w / 2) * Math.abs(fw.x) + (b.d / 2) * Math.abs(fw.z),
      boxOnS = (b.w / 2) * Math.abs(r.x) + (b.d / 2) * Math.abs(r.z);
    if (Math.abs(dx * fw.x + dz * fw.z) > halfL + boxOnF || Math.abs(dx * r.x + dz * r.z) > halfW + boxOnS) continue;
    if (b.kind === "tree") return { kind: "tree", at: { x: b.x, y: base + 1, z: b.z }, box: b };
    return { kind: "solid", box: b };
  }
  for (const other of g.tanks.list) {
    if (other === self || ignore?.has(other)) continue;
    if (Math.hypot(other.x - x, other.z - z) > tankRules.length + 0.2) continue;
    // Approximate the other hull with five points along its spine.
    for (let f = -halfL; f <= halfL; f += 2) {
      const p = toWorld(other, f, 0),
        l = toLocal(pose, p);
      if (Math.abs(l.f) < halfL + halfW && Math.abs(l.s) < halfW * 2) return { kind: "solid", tank: other };
    }
  }
  return null;
}

// ---- Life cycle ------------------------------------------------------------

/** `near`: where to bring it up, instead of the side's own depot. */
export function spawnTank(g: Game, team: Team, near?: Vec) {
  const spot = spawnSpot(g, team, near);
  return spot && deployTank(g, team, spot.c, spot.yaw, spot.pose);
}

// Where a team's next tank arrives, as things stand.
function spawnSpot(g: Game, team: Team, near?: Vec) {
  // A map's tank depot, else beside the infantry's formation and a few metres behind it.
  const depot = g.map.tankDepot?.[team],
    spawn = near ? { x: near.x, z: near.z - 14 } : depot ? { x: depot.x, z: depot.z - 14 } : g.map.spawn[team],
    ahead = team === "blue" ? 1 : -1;
  const yaw = team === "blue" ? Math.PI / 2 : -Math.PI / 2;
  // Beside the infantry's formation and a few metres behind it.
  const candidates: Vec[] = [];
  for (let dz = 0; dz <= 30; dz += 2)
    for (const side of dz ? [1, -1] : [1])
      for (const dx of [-3, 0, -6, 3, -9]) candidates.push({ x: spawn.x + dx * ahead, z: spawn.z + 14 + side * dz });
  for (const c of candidates) {
    const pose = tankPose(g.map, c.x, c.z, yaw);
    if (Math.abs(pose.pitch) > 0.15 || Math.abs(pose.roll) > 0.15 || pose.gap > 0.6) continue;
    if (obstacle(g, undefined, c.x, c.z, yaw, pose.y)) continue;
    return { c, yaw, pose };
  }
  return undefined;
}

export function deployTank(g: Game, team: Team, c: Vec, yaw: number, pose = tankPose(g.map, c.x, c.z, yaw)) {
  const { model, name } = tankModelFor(g.map, team);
  const weaponId = weaponStats.find((w) => w.role === "emplaced" && w.faction === factionFor(g.map, team))?.name ?? "Vickers";
  const tank: Tank = {
    id: ++g.tanks.sequence,
    team,
    model,
    name,
    x: c.x,
    y: pose.y,
    z: c.z,
    yaw,
    pitch: pose.pitch,
    roll: pose.roll,
    previous: { x: c.x, y: pose.y, z: c.z, yaw, pitch: pose.pitch, roll: pose.roll },
    speed: 0,
    travel: 0,
    hp: tankRules.hp,
    state: "mobile",
    until: 0,
    gap: 0,
    splash: 0,
    aimYaw: yaw,
    aimPitch: 0,
    aim: { ...toWorld({ x: c.x, z: c.z, yaw }, 30, 0), y: pose.y + 1.3 },
    mg: { ammo: tankRules.mgBelt, reserve: tankRules.mgReserve, nextShot: 0, reloadAt: 0, weaponId, mount: -1 },
    cannon: {
      ammo: tankRules.cannonAmmo,
      nextShot: 0,
      held: false,
      refused: -1,
      firedAt: -1,
      muzzle: { x: c.x, y: pose.y, z: c.z },
      clear: true,
    },
    bot: { nextPlan: 0, target: -1, nextScan: 0, check: { x: c.x, z: c.z, tick: g.tick }, reverseUntil: 0, turn: 1, nextSteer: 0 },
  };
  g.tanks.list.push(tank);
  g.tanks.fillAt[team] = g.tick;
  g.emit({ type: "tank", tank: tank.id, team, phase: "spawn", at: { x: tank.x, y: tank.y, z: tank.z } });
  // Clear soldiers standing where it arrived.
  for (const p of g.players) if (p.hp > 0 && p.tank === undefined) pushOut(g, tank, p, false);
  return tank;
}

export const crewTank = (g: Game, p: Soldier) => (p.tank === undefined ? undefined : g.tanks?.list.find((t) => t.id === p.tank));
export const activeTank = (g: Game, team: Team) => g.tanks?.list.find((t) => t.team === team && t.state !== "wreck");
const alive = (t: Tank) => t.state !== "wreck";
const mobile = (t: Tank) => t.state === "mobile";

function seat(t: Tank, p: Soldier) {
  p.x = t.x;
  p.z = t.z;
  p.y = t.y + 0.4;
  p.vx = p.vz = 0;
}

function board(g: Game, t: Tank, p: Soldier) {
  const previous = t.driver === undefined ? undefined : g.players[t.driver];
  if (previous && previous !== p) leave(g, previous, true);
  t.driver = p.id;
  p.tank = t.id;
  p.mantle = null;
  p.hop = null;
  p.fall = null;
  p.dash = undefined;
  p.crouched = p.prone = false;
  p.reloadAt = 0;
  p.throwAction = null;
  p.throwUntil = 0;
  p.path = [];
  p.mode = "Tank";
  t.aimYaw = p.yaw;
  t.aimPitch = 0;
  seat(t, p);
  g.emit({ type: "tank", tank: t.id, team: t.team, phase: "board", actor: p.id, at: { x: t.x, y: t.y, z: t.z } });
}

// Out by the nearest free door: either side, then behind, then in front.
function exitPoint(g: Game, t: Tank, p: Soldier): V3 {
  for (const [f, s] of [
    [0, halfW + 0.8],
    [0, -halfW - 0.8],
    [-halfL - 0.8, 0],
    [halfL + 0.8, 0],
    [-2, halfW + 0.8],
    [2, -halfW - 0.8],
  ]) {
    const at = toWorld(t, f, s);
    const y = supportHeight(at.x, at.z, g.map, t.y + 1.5, 0.45);
    if (bodyBlocked(at.x, at.z, y, 0.45, g.map) || g.tanks.list.some((o) => insideTank(o, { ...at, y: y + 1 }, 0.4))) continue;
    return { ...at, y };
  }
  const at = toWorld(t, 0, halfW + 0.8);
  return { ...at, y: groundHeight(at.x, at.z, g.map) };
}

// The crew member climbs out. Used on dismounting, being bumped by a human,
// bailing out and dying.
export function leave(g: Game, p: Soldier, kicked = false) {
  const t = crewTank(g, p);
  p.tank = undefined;
  if (!t) return;
  if (t.driver === p.id) t.driver = undefined;
  if (p.hp > 0) Object.assign(p, exitPoint(g, t, p));
  p.path = [];
  p.nextThink = g.tick;
  p.mode = "Navigate";
  p.command = idle();
  // A bot bumped out by a human goes back to the fight; anyone else leaving
  // an empty tank leaves it for a bot to crew a little later.
  if (alive(t) && !kicked) g.tanks.fillAt[t.team] = g.tick + tankRules.refillTicks;
  g.emit({ type: "tank", tank: t.id, team: t.team, phase: "exit", actor: p.id, at: { x: p.x, y: p.y, z: p.z } });
}

// The interact key next to or inside a tank. Only humans take command; a
// bot already inside climbs out for them.
export function tankInteraction(g: Game, p: Soldier, pressed: boolean): boolean {
  if (!pressed || !g.tanks?.enabled || p.hp <= 0) return false;
  if (p.tank !== undefined) {
    leave(g, p);
    return true;
  }
  if (!g.humanPlayerIds.includes(p.id) || p.mountedGun !== undefined || carriedFlag(g, p)) return false;
  const t = nearbyTank(g, p);
  if (!t) return false;
  board(g, t, p);
  return true;
}

// ?tank=1 starts a match in command of your side's tank.
export function takeCommand(g: Game, p: Soldier) {
  const t = activeTank(g, p.team);
  if (!t || p.hp <= 0 || p.tank !== undefined) return false;
  board(g, t, p);
  return true;
}

export function nearbyTank(g: Game, p: Soldier) {
  if (!g.tanks?.enabled || p.tank !== undefined || p.hp <= 0) return undefined;
  return g.tanks.list.find(
    (t) =>
      t.team === p.team &&
      alive(t) &&
      hullDistance(t, { x: p.x, y: p.y + 1, z: p.z }) < tankRules.boardRange &&
      (t.driver === undefined || !g.humanPlayerIds.includes(t.driver)),
  );
}

// A respawning bot takes an empty tank's seat.
export function crewOnRespawn(g: Game, p: Soldier) {
  if (!g.tanks?.enabled || g.humanPlayerIds.includes(p.id)) return;
  const t = activeTank(g, p.team);
  if (t && t.driver === undefined && g.tick >= g.tanks.fillAt[t.team]) board(g, t, p);
}

function fill(g: Game, t: Tank) {
  if (t.driver !== undefined || g.tick < g.tanks.fillAt[t.team]) return;
  // A bot already close by climbs in; otherwise the next one to respawn does.
  const near = g.players
    .filter(
      (q) =>
        q.team === t.team &&
        q.hp > 0 &&
        q.tank === undefined &&
        !g.humanPlayerIds.includes(q.id) &&
        q.mountedGun === undefined &&
        !q.charge &&
        !q.mantle &&
        !carriedFlag(g, q) &&
        dist(q, t) < 25,
    )
    .sort((a, b) => dist(a, t) - dist(b, t))[0];
  if (near) board(g, t, near);
  else if (g.tick === g.tanks.fillAt[t.team] && g.tick < 30) {
    // At the start of a match the side's last soldier crews it.
    const first = [...g.players]
      .reverse()
      .find((q) => q.team === t.team && q.hp > 0 && !g.humanPlayerIds.includes(q.id) && q.tank === undefined);
    if (first) board(g, t, first);
  }
}

export function damageTank(g: Game, t: Tank, amount: number, actor: number, team: Team | null) {
  if (!alive(t) || amount <= 0 || sceneHolds(g) || g.phase === "ending") return;
  t.hp = Math.max(0, t.hp - amount);
  if (t.hp <= 0) {
    t.state = "wreck";
    t.speed = 0;
    t.knockedOutAt = g.tick;
    g.tanks.nextSpawn[t.team] = g.tick + tankRules.respawnTicks;
    const killer = g.players.find((q) => q.id === actor);
    if (killer && team !== null && team !== t.team) killer.kills++;
    g.emit({ type: "tank", tank: t.id, team: t.team, phase: "knockedOut", actor, at: { x: t.x, y: t.y, z: t.z } });
    const crew = t.driver === undefined ? undefined : g.players[t.driver];
    if (crew) {
      leave(g, crew);
      // Bailing out of a burning tank.
      g.tanks.hurt(crew, 35, actor, team, { kind: "burn", weapon: `${t.name} knocked out`, from: { x: t.x, y: t.y + 1, z: t.z } });
    }
    const wrecks = g.tanks.list.filter((o) => o.team === t.team && o.state === "wreck");
    if (wrecks.length > tankRules.wrecksPerTeam) g.tanks.list.splice(g.tanks.list.indexOf(wrecks[0]), 1);
  } else if (t.hp < tankRules.hp * tankRules.immobilizedBelow && t.state !== "immobilized") {
    t.state = "immobilized";
    t.speed = 0;
    g.emit({ type: "tank", tank: t.id, team: t.team, phase: "immobilized", actor, at: { x: t.x, y: t.y, z: t.z } });
  }
}

// Blasts against the plates. Close and contact charges count for far more
// than shells landing nearby.
export function explosionOnTanks(g: Game, at: V3, actor: number, team: Team | null, profile: ExplosionProfile) {
  if (!g.tanks?.list.length) return;
  const weight = profile.kind.startsWith("artillery")
    ? 1.15
    : profile.kind === "tank-shell"
      ? 0.9
      : profile.kind === "grenade"
        ? 1
        : profile.kind === "mortar"
          ? 0.8
          : profile.kind === "field-gun-he"
            ? fieldGunHeOnArmour
            : 0;
  if (!weight) return;
  for (const t of g.tanks.list) {
    if (!alive(t) || (team !== null && t.team === team)) continue;
    const d = hullDistance(t, at);
    if (d >= profile.structuralRadius) continue;
    damageTank(g, t, profile.structuralDamage * weight * (1 - d / profile.structuralRadius) ** 2, actor, team);
  }
}

// A rifle or machine-gun round striking the plates. Ordinary rounds only
// splash the crew's view; an anti-tank round (src/weapon-stats.ts armour)
// also goes through, taking hull points and sometimes wounding the crewman.
export function bulletOnTank(g: Game, t: Tank, shot: Projectile) {
  const l = toLocal(t, shot);
  // Vision slits and the driver's cab sit high at the front.
  const slit = l.f > halfL - 1.6 && shot.y > t.y + 1.4;
  const armour = shot.weapon ? equippedStats({ weapon: shot.weapon, weaponId: shot.weaponId })?.armour : undefined;
  t.splash = Math.min(1, t.splash + (slit ? tankRules.slitSplash : tankRules.splashPerHit) * (armour ? 2 : 1));
  if (!armour || !alive(t) || shot.team === t.team) return;
  const crew = t.driver === undefined ? undefined : g.players[t.driver];
  const wounds = !!crew && crew.hp > 0 && g.random() < armour.crew * (slit ? 2 : 1);
  const damage = Math.min(t.hp, armour.hull * (slit ? armour.slit : 1));
  g.emit({
    type: "tank",
    tank: t.id,
    team: t.team,
    phase: "pierced",
    actor: shot.actor,
    at: { x: shot.x, y: shot.y, z: shot.z },
    damage,
    projectile: shot.id,
    slit,
    crew: wounds,
  });
  if (wounds)
    g.tanks.hurt(crew, armour.crewDamage, shot.actor, shot.team, {
      kind: "bullet",
      weapon: shot.weaponId ?? "Armour-piercing round",
      from: shot.origin ? { ...shot.origin } : { x: shot.x, y: shot.y, z: shot.z },
    });
  damageTank(g, t, damage, shot.actor, shot.team);
}

// ---- Movement ------------------------------------------------------------

// Push a soldier out of the hull. A tank on the move crushes one it cannot push.
function pushOut(g: Game, t: Tank, p: Soldier, moving: boolean, actor?: number): "clear" | "blocked" {
  if (p.hp <= 0 || p.tank !== undefined) return "clear";
  // Men down in a trench the tank is bridging are below its belly.
  if (p.y + 1.6 < t.y + 0.9 || p.y > t.y + tankRules.height) return "clear";
  const margin = 0.45;
  const l = toLocal(t, p);
  const pf = halfL + margin - Math.abs(l.f),
    ps = halfW + margin - Math.abs(l.s);
  if (pf <= 0 || ps <= 0) return "clear";
  // The nearest way out first, then the other side, then round the ends:
  // a crowd of men round the hull is shouldered aside, not left blocking it.
  const sideOut = Math.sign(l.s || 1) * (halfW + margin + 0.02),
    endOut = Math.sign(l.f || 1) * (halfL + margin + 0.02);
  const options: [number, number][] =
    ps < pf
      ? [
          [l.f, sideOut],
          [endOut, l.s],
          [l.f + 1.2, sideOut],
          [l.f - 1.2, sideOut],
          [l.f, -sideOut],
        ]
      : [
          [endOut, l.s],
          [l.f, sideOut],
          [endOut, l.s + 1],
          [endOut, l.s - 1],
          [l.f, -sideOut],
        ];
  for (const [f, s] of options) {
    const out = toWorld(t, f, s);
    const y = supportHeight(out.x, out.z, g.map, p.y + 0.6, 0.45);
    const free =
      !bodyBlocked(out.x, out.z, y, 0.45, g.map) &&
      Math.abs(y - p.y) < 1.2 &&
      !g.tanks.list.some((o) => o !== t && insideTank(o, { ...out, y: y + 1 }, margin));
    if (!free) continue;
    p.x = out.x;
    p.z = out.z;
    if (Math.abs(y - p.y) < 0.4) p.y = y;
    return "clear";
  }
  // A tank never runs down its own side's soldiers: it stops for them.
  if (!moving || p.team === t.team) return "blocked";
  g.emit({ type: "tank", tank: t.id, team: t.team, phase: "crush", actor: p.id, at: { x: p.x, y: p.y, z: p.z } });
  g.tanks.hurt(p, p.hp, actor ?? -1, actor === undefined ? null : t.team, {
    kind: "collapse",
    weapon: `Crushed by ${t.name}`,
    from: { x: t.x, y: t.y + 1, z: t.z },
  });
  return "clear";
}

export function keepClearOfTanks(g: Game, p: Soldier) {
  if (!g.tanks?.list.length || p.tank !== undefined) return;
  for (const t of g.tanks.list) if (Math.abs(t.x - p.x) < 6 && Math.abs(t.z - p.z) < 6) pushOut(g, t, p, false);
}

// Whether the hull can stand at a pose. A tank already caught on something
// (a box it overlaps, a slope too steep since a shell cratered the ground
// under it) may still move as long as that does not make things worse, so
// nothing that happens around a tank can pin it in place.
function settle(g: Game, t: Tank, x: number, z: number, yaw: number) {
  const pose = tankPose(g.map, x, z, yaw);
  const tilt = Math.max(Math.abs(pose.pitch), Math.abs(pose.roll));
  if (tilt > tankRules.maxSlope && tilt > Math.max(Math.abs(t.pitch), Math.abs(t.roll)) + 0.002) return { ok: false as const };
  const y = Math.min(pose.y, t.y + 0.5);
  let hit = obstacle(g, t, x, z, yaw, y);
  if (hit) {
    // Anything the hull already overlaps where it stands does not hold it.
    const caught = new Set<unknown>();
    for (
      let here = obstacle(g, t, t.x, t.z, t.yaw, t.y, caught);
      here && caught.size < 8;
      here = obstacle(g, t, t.x, t.z, t.yaw, t.y, caught)
    )
      caught.add(here.kind === "solid" && here.edge ? "edge" : (here.box ?? (here.kind === "solid" ? here.tank : undefined) ?? here));
    if (caught.size) hit = obstacle(g, t, x, z, yaw, y, caught);
  }
  if (hit) return { ok: false as const, hit };
  return { ok: true as const, pose };
}

// A pose a tank could stand at from scratch: within its slope, clear of
// everything and not over a gap it would ditch in. Bots plan routes with it.
export function tankFits(g: Game, self: Tank | undefined, x: number, z: number, yaw: number, gapMargin = 1) {
  const pose = tankPose(g.map, x, z, yaw);
  if (Math.abs(pose.pitch) > tankRules.maxSlope * 0.9 || Math.abs(pose.roll) > tankRules.maxSlope * 0.9) return false;
  if (pose.gap >= tankRules.ditchGap - gapMargin) return false;
  const hit = obstacle(g, self, x, z, yaw, pose.y);
  return !hit || hit.kind === "tree";
}

function drive(g: Game, t: Tank, throttle: number, turn: number, careful = false) {
  throttle = Math.max(-1, Math.min(1, throttle));
  turn = Math.max(-1, Math.min(1, turn));
  const effort = Math.max(Math.abs(throttle), Math.abs(turn) * 0.7);
  t.effort = (t.effort ?? 0) + (effort - (t.effort ?? 0)) * 0.12;
  if (!mobile(t)) {
    t.speed = 0;
    t.stuck = 0;
    return;
  }
  const was = { x: t.x, z: t.z, yaw: t.yaw };
  moveHull(g, t, throttle, turn, careful);
  // Asked to move but did not: once that has gone on a while and no small
  // move in any direction is open, the crew work her free.
  const moved = Math.hypot(t.x - was.x, t.z - was.z) > 0.004 || Math.abs(angleDelta(was.yaw, t.yaw)) > 0.0005;
  if (moved || effort < 0.15 || !mobile(t)) t.stuck = 0;
  else if ((t.stuck = (t.stuck ?? 0) + 1) >= tankRules.wedgedTicks && wedged(g, t)) freeTank(g, t, throttle < -0.1 ? -1 : 1);
}

function moveHull(g: Game, t: Tank, throttle: number, turn: number, careful: boolean) {
  const target = throttle >= 0 ? throttle * tankRules.maxSpeed : throttle * tankRules.reverseSpeed;
  const step = tankRules.acceleration / 30;
  t.speed += Math.max(-step, Math.min(step, target - t.speed));
  if (Math.abs(target) < 0.01 && Math.abs(t.speed) < step) t.speed = 0;
  const yaw = t.yaw + turn * (tankRules.turnRate / 30) * (Math.abs(t.speed) < 0.2 ? 0.7 : 1);
  if (!t.speed && !turn) return;
  const fw = forwardOf(yaw);
  const x = t.x + (fw.x * t.speed) / 30,
    z = t.z + (fw.z * t.speed) / 30;
  let next = settle(g, t, x, z, yaw);
  let pose = { x, z, yaw };
  if (!next.ok && turn) {
    const straight = forwardOf(t.yaw);
    pose = { x: t.x + (straight.x * t.speed) / 30, z: t.z + (straight.z * t.speed) / 30, yaw: t.yaw };
    const alt = settle(g, t, pose.x, pose.z, pose.yaw);
    if (alt.ok || !next.hit || next.hit.kind !== "tree") next = alt;
  }
  // A bot driver stops short of a gap it would ditch in and finds another way.
  if (careful && next.ok && next.pose.gap >= tankRules.ditchGap - 0.2 && next.pose.gap > t.gap) next = { ok: false as const };
  if (!next.ok) {
    // Leaning on a shattered tree pushes it over in a few seconds.
    if (next.hit?.kind === "tree" && Math.abs(t.speed) > 0.1) {
      const change = damageVegetation(g.map, next.hit.at, 6);
      if (change) g.tanks.destroy(t.driver ?? -1, change);
    }
    t.speed = 0;
    return;
  }
  const before = { x: t.x, z: t.z, yaw: t.yaw, y: t.y, pitch: t.pitch, roll: t.roll, gap: t.gap };
  Object.assign(t, {
    x: pose.x,
    z: pose.z,
    yaw: pose.yaw,
    y: next.pose.y,
    pitch: next.pose.pitch,
    roll: next.pose.roll,
    gap: next.pose.gap,
  });
  let held = false;
  for (const p of g.players)
    if (Math.abs(p.x - t.x) < 6 && Math.abs(p.z - t.z) < 6 && pushOut(g, t, p, Math.abs(t.speed) > 0.2, t.driver) === "blocked")
      held = true;
  if (held) {
    Object.assign(t, before);
    t.speed = 0;
    return;
  }
  t.travel += Math.hypot(pose.x - before.x, pose.z - before.z) * Math.sign(t.speed || 1);
  // Flatten any wire under the tracks.
  const wire = (g.map.wireBelts ?? []).filter(
    (b) => !g.map.destruction?.wire?.[b.id] && hullDistance(t, { x: b.x, y: t.y + 0.5, z: b.z }) < Math.max(b.w, b.d) / 2,
  );
  if (wire.length) {
    const change = crushWire(
      g.map,
      wire.map((b) => b.id),
      { x: t.x, y: t.y, z: t.z },
    );
    if (change) g.tanks.destroy(t.driver ?? -1, change);
  }
  if (t.gap >= tankRules.ditchGap) {
    t.state = "ditched";
    t.until = g.tick + tankRules.ditchTicks;
    t.speed = 0;
    g.emit({ type: "tank", tank: t.id, team: t.team, phase: "ditched", at: { x: t.x, y: t.y, z: t.z } });
    return;
  }
  // Mechanical trouble: rare, likelier once hurt.
  if (dueOn(g.tick, t.id, 30) && Math.abs(t.speed) > 0.3) {
    const chance = 1 / 600 + (1 - t.hp / tankRules.hp) / 200;
    if (g.random() < chance) {
      t.state = "stalled";
      t.until = g.tick + tankRules.stallTicks;
      t.speed = 0;
      g.emit({ type: "tank", tank: t.id, team: t.team, phase: "stalled", at: { x: t.x, y: t.y, z: t.z } });
    }
  }
}

// Whether no short move is open: forward, back, or turning on the spot.
export function wedged(g: Game, t: Tank) {
  const fw = forwardOf(t.yaw);
  for (const d of [0.25, -0.25]) if (settle(g, t, t.x + fw.x * d, t.z + fw.z * d, t.yaw).ok) return false;
  for (const turn of [0.04, -0.04]) if (settle(g, t, t.x, t.z, t.yaw + turn).ok) return false;
  return true;
}

// The nearest pose a wedged tank can stand at, looking first the way it was
// trying to go, then aside and back. A tank that could not turn on the spot
// (`turning`, the sign of the turn it wanted) looks for a pose already swung
// that way first: one at its old heading only puts it back where it stuck.
export function freePose(g: Game, t: Tank, direction = 1, turning = 0): { x: number; z: number; yaw: number } | undefined {
  // Swung, and with room to go on swinging there, so it does not catch on
  // the same corner again at the next step of the turn.
  if (turning) {
    const swung = posesWithin(g, t, direction, [turning * 0.3, turning * 0.7, turning * 1.2], turning * 0.3);
    if (swung) return swung;
  }
  return posesWithin(g, t, direction, [0, 0.3, -0.3, 0.7, -0.7]);
}
function posesWithin(g: Game, t: Tank, direction: number, turns: number[], onward = 0) {
  const fw = forwardOf(t.yaw),
    r = rightOf(t.yaw);
  for (let d = 1; d <= tankRules.freeingReach; d += 1)
    for (const [f, s] of [
      [direction, 0],
      [-direction, 0],
      [direction * 0.7, 0.7],
      [direction * 0.7, -0.7],
      [0, 1],
      [0, -1],
      [-direction * 0.7, 0.7],
      [-direction * 0.7, -0.7],
    ])
      for (const turn of turns) {
        const x = t.x + (fw.x * f + r.x * s) * d,
          z = t.z + (fw.z * f + r.z * s) * d,
          yaw = t.yaw + turn;
        if (tankFits(g, t, x, z, yaw, 0.5) && (!onward || tankFits(g, t, x, z, yaw + onward, 0.5))) return { x, z, yaw };
      }
  return undefined;
}

// For a bot: the farthest pose along its planned route, within reach, where
// the hull fits facing along the route, so working free also gets it on.
function alongRoute(g: Game, t: Tank, points: Vec[]) {
  let from: Vec = t,
    travelled = 0,
    best: { x: number; z: number; yaw: number } | undefined;
  for (const point of points) {
    const length = dist(from, point),
      yaw = Math.atan2(point.x - from.x, from.z - point.z);
    for (let d = 1.5; d <= length && travelled + d <= tankRules.freeingReach; d += 1.5) {
      const x = from.x + ((point.x - from.x) * d) / length,
        z = from.z + ((point.z - from.z) * d) / length;
      if (tankFits(g, t, x, z, yaw, 0.5)) best = { x, z, yaw };
    }
    travelled += length;
    if (travelled >= tankRules.freeingReach) break;
    from = point;
  }
  return best && Math.hypot(best.x - t.x, best.z - t.z) >= 2.5 ? best : undefined;
}

// The way a driver is trying to swing the hull without rolling (0 if not).
function turningOnSpot(g: Game, t: Tank) {
  const drive = t.driver === undefined ? undefined : g.players[t.driver].command.drive;
  return drive && Math.abs(drive.throttle) < 0.1 && Math.abs(drive.turn) > 0.1 ? Math.sign(drive.turn) : 0;
}

// Start the glide out of a wedge. The hull grinds across to the free pose
// over a few seconds; nothing stops it on the way.
export function freeTank(g: Game, t: Tank, direction = 1, along?: Vec[], turning = 0) {
  const to = (along && alongRoute(g, t, along)) ?? freePose(g, t, direction, turning);
  t.stuck = 0;
  if (!to) return false;
  const distance = Math.hypot(to.x - t.x, to.z - t.z);
  t.speed = 0;
  t.state = "freeing";
  t.freeing = {
    from: { x: t.x, z: t.z, yaw: t.yaw },
    to,
    start: g.tick,
    end: g.tick + Math.max(30, Math.round((distance / tankRules.freeingSpeed) * 30)),
  };
  g.emit({ type: "tank", tank: t.id, team: t.team, phase: "freeing", at: { x: t.x, y: t.y, z: t.z }, to: { x: to.x, y: t.y, z: to.z } });
  return true;
}

function advanceFreeing(g: Game, t: Tank) {
  const f = t.freeing;
  if (!f) {
    t.state = "mobile";
    return;
  }
  const k = Math.min(1, (g.tick - f.start) / Math.max(1, f.end - f.start)),
    ease = k * k * (3 - 2 * k);
  const x = f.from.x + (f.to.x - f.from.x) * ease,
    z = f.from.z + (f.to.z - f.from.z) * ease;
  const yaw = f.from.yaw + angleDelta(f.from.yaw, f.to.yaw) * ease;
  const pose = tankPose(g.map, x, z, yaw);
  const before = Math.hypot(x - t.x, z - t.z);
  Object.assign(t, {
    x,
    z,
    yaw,
    y: pose.y,
    pitch: Math.max(-tankRules.maxSlope, Math.min(tankRules.maxSlope, pose.pitch)),
    roll: Math.max(-tankRules.maxSlope, Math.min(tankRules.maxSlope, pose.roll)),
    gap: Math.min(pose.gap, tankRules.ditchGap - 0.5),
  });
  t.travel += before;
  t.effort = 1;
  for (const p of g.players) if (Math.abs(p.x - t.x) < 6 && Math.abs(p.z - t.z) < 6) pushOut(g, t, p, false);
  if (k >= 1) {
    t.state = "mobile";
    t.freeing = undefined;
    t.bot.check = { x: t.x, z: t.z, tick: g.tick, yaw: t.yaw };
    g.tanks.routes?.delete(t.id);
    g.emit({ type: "tank", tank: t.id, team: t.team, phase: "freed", at: { x: t.x, y: t.y, z: t.z } });
  }
}

// After the crew have worked it free, the tank lurches across the gap, or
// back out of it if the far side is blocked.
function unditch(g: Game, t: Tank) {
  for (const distance of [t.gap + 1, t.gap + 2, -(t.gap + 1), -(halfL + 1)]) {
    const fw = forwardOf(t.yaw);
    const x = t.x + fw.x * distance,
      z = t.z + fw.z * distance;
    const next = settle(g, t, x, z, t.yaw);
    if (!next.ok || next.pose.gap >= tankRules.ditchGap) continue;
    Object.assign(t, { x, z, y: next.pose.y, pitch: next.pose.pitch, roll: next.pose.roll, gap: next.pose.gap });
    t.previous = { x, y: t.y, z, yaw: t.yaw, pitch: t.pitch, roll: t.roll };
    for (const p of g.players) pushOut(g, t, p, false);
    t.state = "mobile";
    g.emit({ type: "tank", tank: t.id, team: t.team, phase: "unditched", at: { x: t.x, y: t.y, z: t.z } });
    return;
  }
  // Neither across nor back: the crew dig and lever her out to the nearest
  // firm ground instead of leaving her in the gap to ditch again.
  t.state = "mobile";
  g.emit({ type: "tank", tank: t.id, team: t.team, phase: "unditched", at: { x: t.x, y: t.y, z: t.z } });
  freeTank(g, t, -1);
}

// ---- Weapons -------------------------------------------------------------

const lookDir = (yaw: number, pitch: number): V3 => ({
  x: Math.sin(yaw) * Math.cos(pitch),
  y: Math.sin(pitch),
  z: -Math.cos(yaw) * Math.cos(pitch),
});

// The third-person view a commander sees, also used to find what the
// crosshair rests on.
export function tankCamera(t: Pick<Tank, "x" | "y" | "z">, yaw: number, pitch: number) {
  const dir = lookDir(yaw, pitch),
    distance = 10;
  const pivot = { x: t.x, y: t.y + 3.4, z: t.z };
  return { pivot, dir, desired: { x: pivot.x - dir.x * distance, y: pivot.y + 1 - dir.y * distance, z: pivot.z - dir.z * distance } };
}

// A gun can bear on a bearing relative to the hull: the Mark IV's 6-pounders
// sit in side sponsons, the A7V's and Saint-Chamond's guns in the nose.
export function cannonBears(t: Tank, yaw: number) {
  const rel = Math.abs(angleDelta(t.yaw, yaw));
  return t.model === "mark-iv" ? rel > 0.35 && rel < 2.75 : rel < (t.model === "a7v" ? 0.8 : 0.55);
}

function cannonMuzzle(t: Tank, yaw: number, pitch: number): V3 {
  const rel = angleDelta(t.yaw, yaw);
  const mount =
    t.model === "mark-iv"
      ? toWorld(t, 0.6, Math.sign(rel) * (halfW + 0.15))
      : toWorld(t, halfL + 0.15, t.model === "saint-chamond" ? 0 : 0.3);
  const d = lookDir(yaw, pitch);
  return { x: mount.x + d.x * 0.6, y: t.y + 1.25 + d.y * 0.6, z: mount.z + d.z * 0.6 };
}

// A mount's position in the world.
export function mountAt(t: Tank, m: GunMount): V3 {
  const at = toWorld(t, m.f, m.s);
  return { x: at.x, y: t.y + m.y, z: at.z };
}

// The machine gun that fires at a point: of the mounts whose arc covers it
// with a clear line past the hull, the nearest. -1 when none can bear.
export function bearingMount(t: Tank, target: V3) {
  let best = -1,
    nearest = Infinity;
  machineGunMounts[t.model].forEach((m, i) => {
    const at = mountAt(t, m);
    const d = Math.hypot(target.x - at.x, target.z - at.z);
    if (d < 0.5 || d >= nearest) return;
    const bearing = Math.atan2(target.x - at.x, at.z - target.z);
    if (Math.abs(angleDelta(t.yaw + m.bearing, bearing)) > m.arc) return;
    if (rayHull(t, mgMuzzle(t, m, target), target) < 1) return;
    best = i;
    nearest = d;
  });
  return best;
}

// Where a machine gun's bullets start: just outside the plates along its line.
function mgMuzzle(t: Tank, m: GunMount, target: V3): V3 {
  const at = mountAt(t, m);
  const len = Math.max(0.001, Math.hypot(target.x - at.x, target.y - at.y, target.z - at.z));
  const d = { x: (target.x - at.x) / len, y: (target.y - at.y) / len, z: (target.z - at.z) / len };
  const reach = 6;
  const out = { x: at.x + d.x * reach, y: at.y + d.y * reach, z: at.z + d.z * reach };
  // rayHull from outside back in finds where the line leaves the hull.
  const exit = reach * (1 - rayHull(t, out, at)) + 0.2;
  return { x: at.x + d.x * exit, y: at.y + d.y * exit, z: at.z + d.z * exit };
}

// What lies first along a ray: the world, a soldier outside a tank, or a tank.
function firstHit(g: Game, from: V3, to: V3, self?: Tank, ignoreGun?: number) {
  let t = g.collision.ray(from, to),
    victim: Soldier | undefined,
    tank: Tank | undefined;
  for (const q of g.players) {
    if (q.hp <= 0 || q.tank !== undefined) continue;
    if (Math.abs(q.x - from.x) > Math.abs(to.x - from.x) + 1 && Math.abs(q.z - from.z) > Math.abs(to.z - from.z) + 1) continue;
    for (const centre of hitCentres(q)) {
      const s = raySphere(from, to, centre, hitRadius(q));
      if (s < t) {
        t = s;
        victim = q;
      }
    }
  }
  const armour = rayTanks(g, from, to, self);
  if (armour.t < t) {
    t = armour.t;
    tank = armour.tank;
    victim = undefined;
  }
  // A field gun's shield (not the firing gun's own).
  const plate = g.emplacements?.size ? rayShields(g, from, to, ignoreGun) : { t: 1 };
  if (plate.t < t) {
    t = plate.t;
    tank = undefined;
    victim = undefined;
  }
  return { t, victim, tank, at: { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t } };
}

function aimPoint(g: Game, t: Tank, p: Soldier, yaw: number, pitch: number, range: number): V3 {
  if (!g.humanPlayerIds.includes(p.id)) {
    const d = lookDir(yaw, pitch),
      from = { x: t.x, y: t.y + 1.35, z: t.z };
    return { x: from.x + d.x * range, y: from.y + d.y * range, z: from.z + d.z * range };
  }
  const view = tankCamera(t, yaw, pitch);
  const f = g.collision.ray(view.pivot, view.desired) * 0.95;
  const camera = {
    x: view.pivot.x + (view.desired.x - view.pivot.x) * f,
    y: view.pivot.y + (view.desired.y - view.pivot.y) * f,
    z: view.pivot.z + (view.desired.z - view.pivot.z) * f,
  };
  const far = { x: camera.x + view.dir.x * (range + 10), y: camera.y + view.dir.y * (range + 10), z: camera.z + view.dir.z * (range + 10) };
  // Skip past the commander's own hull.
  const start = rayHull(t, far, camera);
  const near = { x: far.x + (camera.x - far.x) * start, y: far.y + (camera.y - far.y) * start, z: far.z + (camera.z - far.z) * start };
  return firstHit(g, near, far, t).at;
}

function fireMachineGun(g: Game, t: Tank, p: Soldier) {
  const gun = t.mg;
  if (gun.reloadAt || gun.ammo <= 0 || g.tick < gun.nextShot || gun.mount < 0) return;
  const profile = weaponProfile({ weapon: "machineGun", weaponId: gun.weaponId });
  const spread = 0.012 + t.splash * 0.05;
  const target = t.aim;
  const from = mgMuzzle(t, machineGunMounts[t.model][gun.mount], target);
  const len = Math.max(0.001, Math.hypot(target.x - from.x, target.y - from.y, target.z - from.z));
  let d = { x: (target.x - from.x) / len, y: (target.y - from.y) / len, z: (target.z - from.z) / len };
  d = { x: d.x + (g.random() - 0.5) * spread, y: d.y + (g.random() - 0.5) * spread, z: d.z + (g.random() - 0.5) * spread };
  const n = Math.hypot(d.x, d.y, d.z),
    speed = profile.projectileSpeed;
  const shot: Projectile = {
    origin: { ...from },
    weapon: "machineGun",
    weaponId: gun.weaponId,
    id: ++g.projectileSequence,
    damage: profile.damage,
    actor: p.id,
    team: p.team,
    ...from,
    vx: (d.x / n) * speed,
    vy: (d.y / n) * speed,
    vz: (d.z / n) * speed,
    remaining: projectileRange,
    bornAt: g.tick,
  };
  gun.ammo--;
  gun.nextShot = g.tick + tankRules.mgShotTicks;
  if (!gun.ammo && gun.reserve) gun.reloadAt = g.tick + tankRules.mgReloadTicks;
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
    from,
    to: {
      x: from.x + (shot.vx / speed) * projectileRange,
      y: from.y + (shot.vy / speed) * projectileRange,
      z: from.z + (shot.vz / speed) * projectileRange,
    },
  });
}

// Whether the main gun can reach where the crosshair rests: ground, a
// parapet or sandbags stopping the shell more than a few metres short means
// the gun, sitting low in the hull, cannot see what the commander sees.
export const cannonBlockedShort = 3;
function cannonLine(g: Game, t: Tank, p: Soldier, yaw: number, pitch: number) {
  const target = aimPoint(g, t, p, yaw, pitch, tankRules.cannonRange);
  const from = cannonMuzzle(t, yaw, pitch);
  const len = Math.hypot(target.x - from.x, target.y - from.y, target.z - from.z);
  return { target, from, clear: (1 - g.collision.ray(from, target)) * len <= cannonBlockedShort };
}

function fireCannon(g: Game, t: Tank, p: Soldier, line?: ReturnType<typeof cannonLine>) {
  const gun = t.cannon;
  if (gun.ammo <= 0 || g.tick < gun.nextShot || !line?.clear) return false;
  const { target, from } = line;
  const spread = 0.006 + t.splash * 0.03;
  const len = Math.max(0.001, Math.hypot(target.x - from.x, target.y - from.y, target.z - from.z));
  const range = Math.min(tankRules.cannonRange, len + 2);
  const d = {
    x: (target.x - from.x) / len + (g.random() - 0.5) * spread,
    y: (target.y - from.y) / len + (g.random() - 0.5) * spread,
    z: (target.z - from.z) / len + (g.random() - 0.5) * spread,
  };
  const n = Math.hypot(d.x, d.y, d.z);
  const speed = tankRules.shellSpeed;
  gun.ammo--;
  gun.nextShot = g.tick + tankRules.cannonReloadTicks;
  gun.firedAt = g.tick;
  gun.muzzle = from;
  p.protectedUntil = 0;
  g.tanks.shells.push({
    id: ++g.tanks.sequence,
    tank: t.id,
    actor: p.id,
    team: p.team,
    ...from,
    previous: { ...from },
    vx: (d.x / n) * speed,
    vy: (d.y / n) * speed,
    vz: (d.z / n) * speed,
    remaining: range,
  });
  g.emit({
    type: "tank",
    tank: t.id,
    team: t.team,
    phase: "cannon",
    actor: p.id,
    at: from,
    to: { x: from.x + (d.x / n) * range, y: from.y + (d.y / n) * range, z: from.z + (d.z / n) * range },
  });
  return true;
}

/** A shell from this tank to there, for one a script drives (src/missions/eye/host.ts). */
export function lobShell(g: Game, t: Tank, actor: number, to: V3) {
  const flat = Math.hypot(to.x - t.x, to.z - t.z),
    from = cannonMuzzle(t, Math.atan2(to.x - t.x, t.z - to.z), Math.atan2(to.y - t.y - 1.25, flat)),
    len = Math.max(0.001, Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)),
    k = tankRules.shellSpeed / len;
  t.cannon.firedAt = g.tick;
  t.cannon.muzzle = from;
  g.tanks.shells.push({
    id: ++g.tanks.sequence,
    tank: t.id,
    actor,
    team: t.team,
    ...from,
    previous: { ...from },
    vx: (to.x - from.x) * k,
    vy: (to.y - from.y) * k,
    vz: (to.z - from.z) * k,
    remaining: len + 4,
  });
  g.emit({ type: "tank", tank: t.id, team: t.team, phase: "cannon", actor, at: from, to: { ...to } });
}

// Shells move one tick's flight and burst on the first thing in their way.
function advanceShells(g: Game) {
  const shells = g.tanks.shells;
  for (let i = shells.length - 1; i >= 0; i--) {
    const s = shells[i];
    s.previous = { x: s.x, y: s.y, z: s.z };
    const speed = Math.hypot(s.vx, s.vy, s.vz),
      step = Math.min(s.remaining, speed / 30);
    const to = { x: s.x + (s.vx / speed) * step, y: s.y + (s.vy / speed) * step, z: s.z + (s.vz / speed) * step };
    const hit = firstHit(g, s, to, s.shell ? undefined : g.tanks.list.find((t) => t.id === s.tank), s.shell ? s.tank : undefined);
    s.remaining -= step;
    if (hit.t >= 1 && s.remaining > 1e-6) {
      Object.assign(s, to);
      continue;
    }
    shells.splice(i, 1);
    // A shell that flies its full range bursts where it comes down.
    const at = hit.t < 1 ? hit.at : { ...to, y: Math.max(to.y, groundHeight(to.x, to.z, g.map)) };
    if (s.shell) {
      fieldShellStrikes(g, s, at, hit.tank, hit.victim);
      continue;
    }
    const hits = g.explode(at, s.actor, s.team, tankShellProfile);
    g.emit({ type: "grenadeExplosion", actor: s.actor, grenade: -s.tank, at, radius: tankShellProfile.radius, hits });
  }
}

// A field gun's round arriving. Armour-piercing shot goes through a tank's
// plates (src/field-gun-stats.ts fieldGunArmour), or through a man it meets,
// and only splinters anything else; high explosive bursts.
function fieldShellStrikes(g: Game, s: TankShell, at: V3, tank?: Tank, victim?: Soldier) {
  const spec = fieldGunSpecs[s.gun ?? "qf18"],
    round = spec.rounds[s.shell ?? "he"];
  if (s.shell === "ap" && tank) {
    const crew = tank.driver === undefined ? undefined : g.players[tank.driver];
    const wounds = !!crew && crew.hp > 0 && alive(tank) && tank.team !== s.team && g.random() < fieldGunArmour.crew;
    const damage = tank.team === s.team || !alive(tank) ? 0 : Math.min(tank.hp, fieldGunArmour.hull);
    tank.splash = 1;
    g.emit({ type: "tank", tank: tank.id, team: tank.team, phase: "pierced", actor: s.actor, at, damage, projectile: s.id, crew: wounds });
    if (wounds)
      g.tanks.hurt(crew, fieldGunArmour.crewDamage, s.actor, s.team, {
        kind: "bullet",
        weapon: round,
        from: { x: s.previous.x, y: s.previous.y, z: s.previous.z },
      });
    damageTank(g, tank, damage, s.actor, s.team);
    return;
  }
  if (s.shell === "ap" && victim && victim.team !== s.team)
    g.tanks.hurt(victim, fieldGunArmour.soldier, s.actor, s.team, {
      kind: "bullet",
      weapon: round,
      from: { x: s.previous.x, y: s.previous.y, z: s.previous.z },
    });
  const profile = { ...(s.shell === "ap" ? fieldGunApProfile : fieldGunHeProfile), label: round };
  const hits = g.explode(at, s.actor, s.team, profile);
  g.emit({ type: "grenadeExplosion", actor: s.actor, grenade: s.tank, at, radius: profile.radius, hits });
}

// ---- Crew ----------------------------------------------------------------

// One crew member drives and fights the tank: W/S throttle, A/D steer, the
// mouse lays the guns, left button the machine guns, right button the main gun.
export function operateTank(g: Game, p: Soldier, t: Tank, c: Command) {
  p.yaw = c.yaw;
  p.pitch = Math.max(-0.5, Math.min(0.5, c.pitch));
  t.aimYaw = p.yaw;
  t.aimPitch = p.pitch;
  const human = g.humanPlayerIds.includes(p.id);
  const slowed = human ? 1 : 1 - 0.5 * t.splash;
  drive(g, t, (c.drive?.throttle ?? 0) * slowed, c.drive?.turn ?? 0, !human);
  seat(t, p);
  // A player's guns meet the crosshair at whatever it rests on, however far.
  t.aim = aimPoint(g, t, p, p.yaw, p.pitch, human ? projectileRange : 70);
  t.mg.mount = bearingMount(t, t.aim);
  if (c.fire) fireMachineGun(g, t, p);
  // Holding the right button keeps the main gun firing each time it is
  // loaded and bears, so a press during the reload is not lost.
  const line = cannonBears(t, p.yaw) ? cannonLine(g, t, p, p.yaw, p.pitch) : undefined;
  t.cannon.clear = line?.clear ?? true;
  t.cannon.held = !!c.aim;
  if (t.cannon.held && !fireCannon(g, t, p, line)) t.cannon.refused = g.tick;
}

// Whether the tank could drive a few metres along a heading without being
// blocked or ditched. Trees count as clear: the tank pushes them over.
function clearAhead(g: Game, t: Tank, heading: number) {
  const fw = forwardOf(heading);
  for (const d of [1.5, 3, 4.5, 6]) {
    const x = t.x + fw.x * d,
      z = t.z + fw.z * d;
    const next = settle(g, t, x, z, heading);
    if (!next.ok && next.hit?.kind !== "tree") return false;
    if (next.ok && next.pose.gap >= tankRules.ditchGap - 0.5) return false;
  }
  return true;
}

// A bot commander: make for the nearest flag not yet held, stop short of it,
// and shoot whatever enemy it can see.
export function tankObjective(g: Game, team: Team, from: Vec): Vec | undefined {
  const ctf = g.scoring === "ctf";
  const sectors = g.sectors.filter((s) => (ctf ? s.home !== team : (s.owner !== team || s.contested) && objectiveOpen(g, s)));
  // A tank can't take a flag itself, so it goes where the fight is: an
  // enemy-held or contested flag before a quiet neutral one its infantry
  // may never come to (the Spring Offensive's rear flags behind the spawn).
  const fought = ctf ? sectors : sectors.filter((s) => (s.owner && s.owner !== team) || s.contested);
  const pick =
    (fought.length ? fought : sectors.length ? sectors : g.sectors.filter((s) => s.home !== team)).sort(
      (a, b) => dist(a, from) - dist(b, from),
    )[0] ?? g.sectors[0];
  return pick ? { x: pick.x, z: pick.z } : undefined;
}

export function tankBotCommand(g: Game, p: Soldier, t: Tank): Command {
  const c = idle();
  c.yaw = p.yaw;
  c.pitch = 0;
  c.drive = { throttle: 0, turn: 0 };
  const bot = t.bot;
  if (g.tick >= bot.nextPlan) {
    bot.nextPlan = g.tick + 150 + (t.id % 30);
    bot.objective = tankObjective(g, t.team, t);
  }
  // Targets: the nearest enemy soldier or tank in sight.
  if (g.tick >= bot.nextScan) {
    bot.nextScan = g.tick + 10;
    bot.target = -1;
    const eye = { x: t.x, y: t.y + tankRules.height + 0.2, z: t.z };
    // No farther than morning fog lets a crew see.
    const sight = Math.min(tankRules.sight, fogSight(g.map, g.tick, undefined, g.mission?.fog));
    let best = sight;
    for (const q of g.players) {
      if (q.hp <= 0 || q.aloft || q.team === t.team || q.tank !== undefined || g.tick < q.protectedUntil) continue;
      const d = dist(q, t);
      if (d >= best) continue;
      const at = { x: q.x, y: q.y + 1.2, z: q.z };
      if (smokeHides(g, eye, at) || g.collision.ray(eye, at) < 0.99) continue;
      best = d;
      bot.target = q.id;
    }
    if (bot.target < 0) {
      const enemy = g.tanks.list.find((o) => {
        if (o.team === t.team || !alive(o) || dist(o, t) >= sight) return false;
        const at = { x: o.x, y: o.y + 1.5, z: o.z };
        return !smokeHides(g, eye, at) && g.collision.ray(eye, at) > 0.99;
      });
      if (enemy) bot.target = -1000 - enemy.id;
    }
  }
  const enemyTank = bot.target <= -1000 ? g.tanks.list.find((o) => o.id === -1000 - bot.target && alive(o)) : undefined;
  const target = bot.target >= 0 ? g.players[bot.target] : undefined;
  const aimAt =
    target && target.hp > 0 && target.tank === undefined
      ? { x: target.x, y: target.y + 1.1, z: target.z }
      : enemyTank
        ? { x: enemyTank.x, y: enemyTank.y + 1.2, z: enemyTank.z }
        : undefined;
  if (aimAt) {
    const from = { x: t.x, y: t.y + 1.35, z: t.z };
    const error = g.settingsOf(t.team).aimError * (1 + 3 * t.splash);
    c.yaw = Math.atan2(aimAt.x - from.x, from.z - aimAt.z) + (g.random() - 0.5) * error;
    c.pitch = Math.atan2(aimAt.y - from.y, Math.hypot(aimAt.x - from.x, aimAt.z - from.z)) + (g.random() - 0.5) * error;
    const range = dist(aimAt, t);
    c.fire = !!target && (g.tick + t.id * 7) % 24 < 14;
    // The main gun for tanks, knots of men and machine-gun posts.
    const knot = target ? g.players.filter((q) => q.hp > 0 && q.team === target.team && dist(q, target) < 4).length >= 2 : false;
    const post = target ? [...g.emplacements.values()].some((e) => e.team === target.team && dist(e.at, target) < 3) : false;
    c.aim = range > 12 && range < 80 && (!!enemyTank || knot || post) && g.tick >= t.cannon.nextShot && cannonBears(t, c.yaw);
  }
  const goal = bot.objective;
  if (!goal || !mobile(t)) return c;
  if (tankWaits(g, t)) {
    // Standing still on purpose is not being stuck.
    bot.best = undefined;
    bot.check = { x: t.x, z: t.z, tick: g.tick, yaw: t.yaw };
    return c;
  }
  const d = dist(goal, t);
  // Rocking back and forth without getting closer counts as stuck too.
  // Distance left along the planned route, so a detour is not mistaken for it.
  const route = g.tanks.routes?.get(t.id);
  let left = d;
  if (route?.points.length) {
    left = dist(route.points[0], t);
    for (let i = 1; i < route.points.length; i++) left += dist(route.points[i], route.points[i - 1]);
  }
  if (!bot.best || left < bot.best.d - 2 || d < tankRules.standoff + 2) bot.best = { d: left, tick: g.tick };
  else if (g.tick - bot.best.tick > tankRules.closerWithin) {
    bot.best = { d: left, tick: g.tick };
    blockRouteNear(g.tanks, toWorld(t, halfL + routeRules.cell / 2, 0), g.tick);
    g.tanks.routes?.delete(t.id);
    bot.strikes = (bot.strikes ?? 0) + 1;
    if (bot.strikes >= 2 && freeTank(g, t, 1, route?.points, turningOnSpot(g, t))) {
      bot.strikes = 0;
      return c;
    }
  }
  // No progress: back off and swing round, close the step it stuck on and
  // plan again. If that keeps failing the crew work her free.
  if (g.tick - bot.check.tick >= 60) {
    const progress = Math.hypot(t.x - bot.check.x, t.z - bot.check.z);
    const holding = (() => {
      const r = g.tanks.routes?.get(t.id);
      return !!r && !r.complete && !r.exhausted && !r.points.length;
    })();
    if (d > tankRules.standoff + 2 && !holding && progress < 0.4 && g.tick >= bot.reverseUntil) {
      // Neither rolled nor turned at all (a turn on the spot the hull's
      // corner can't swing through): no use backing and filling first.
      const frozen = bot.check.yaw !== undefined && Math.abs(angleDelta(bot.check.yaw, t.yaw)) < 0.01;
      bot.strikes = (bot.strikes ?? 0) + (frozen ? 2 : 1);
      const ahead = toWorld(t, halfL + routeRules.cell / 2, 0),
        along = g.tanks.routes?.get(t.id)?.points;
      blockRouteNear(g.tanks, ahead, g.tick);
      g.tanks.routes?.delete(t.id);
      if (bot.strikes >= 2 && freeTank(g, t, 1, along, frozen ? turningOnSpot(g, t) : 0)) {
        bot.strikes = 0;
        return c;
      }
      bot.reverseUntil = g.tick + 60;
      bot.turn = g.random() < 0.5 ? -1 : 1;
      bot.heading = undefined;
    } else if (progress >= 1.5) bot.strikes = 0;
    bot.check = { x: t.x, z: t.z, tick: g.tick, yaw: t.yaw };
  }
  if (g.tick < bot.reverseUntil) {
    warmRoute(g, `tank ${t.id}`, t, goal, t);
    // Back out only where the hull can go; otherwise turn on the spot.
    const back = forwardOf(t.yaw);
    const open = settle(g, t, t.x - back.x * 0.5, t.z - back.z * 0.5, t.yaw).ok;
    c.drive = { throttle: open ? -1 : 0, turn: bot.turn };
    return c;
  }
  // Close enough to cover the flag: hold and fight.
  if (d < tankRules.standoff + 2) return c;
  forgetWarmRoute(g, `tank ${t.id}`);
  const want = routeHeading(g, t, goal);
  if (want === undefined) return c;
  const off = angleDelta(t.yaw, want);
  c.drive = {
    turn: Math.max(-1, Math.min(1, off * 2.5)),
    throttle: Math.abs(off) > 0.6 ? 0 : Math.min(1, (d - tankRules.standoff) / 6 + 0.3) * (1 - Math.abs(off) * 0.6),
  };
  return c;
}

// Plans part-way through, per tank, beside the tank state (never in a snapshot).
// `routed`: tanks that have had a route, so are past their first plan.
type TankPlans = Map<number, TankPlan> & { routed: Set<number> };
const plansInProgress = new WeakMap<object, TankPlans>();
function tankPlans(owner: object) {
  let plans = plansInProgress.get(owner);
  if (!plans) plansInProgress.set(owner, (plans = Object.assign(new Map<number, TankPlan>(), { routed: new Set<number>() })));
  return plans;
}

// The heading a bot driver steers for: along its planned route, with a
// local swerve round anything new in the way (another tank, a fresh wreck).
function routeHeading(g: Game, t: Tank, goal: Vec): number | undefined {
  const routes = (g.tanks.routes ??= new Map());
  let route = routes.get(t.id);
  const stale = !route || g.tick >= route.until || dist(route.goal, goal) > 4 || !route.points.length;
  // One tank plans a tick, within a budget of hull checks; a long search goes
  // on next tick where it stopped, and the tank drives its old route meanwhile.
  if (stale && g.tanks.plannedAt !== g.tick) {
    g.tanks.plannedAt = g.tick;
    const plans = tankPlans(g.tanks);
    let plan = plans.get(t.id);
    // A plan for a goal that has since moved, or one going on so long the
    // tank has driven far from where it began, starts again.
    if (plan && (dist(plan.goal, goal) > 4 || g.tick - plan.started > routeRules.planTicks)) plan = undefined;
    plan ??= startTankPlan(t, goal, g.tick, tankRules.standoff - 1);
    // A tank fresh from its spawn with no route still plans at once: holding
    // it in the spawn, or letting it drive blind out of it, changes where the
    // infantry leaving the spawn can get past it. One that lost its route by
    // getting stuck plans within the budget and holds still meanwhile (below).
    // A budgeted replan also leaves the tick under the bots' work ceiling:
    // on top of a tick the soldiers had nearly filled, a full replan made a
    // stall of its own (Ypres capture the flag, 2 to 5 of them in ten
    // minutes). It gets what room the tick has left, never less than
    // floorChecksPerTick, and goes on next tick as it does anyway.
    const room = Math.floor((botWorkRules.ceiling * g.scheduler.pace - g.scheduler.usedAll(g.tick)) / botWorkRules.unitsPerTankCheck);
    const budget =
      route || tankPlans(g.tanks).routed.has(t.id)
        ? Math.min(routeRules.checksPerTick, Math.max(routeRules.floorChecksPerTick, room))
        : Infinity;
    let checks = 0;
    const done = continueTankPlan(g.tanks, plan, g.tick, (x, z, yaw) => (checks++, tankFits(g, t, x, z, yaw, 0.5)), budget);
    g.scheduler.charge(g.tick, "tankRoute", checks * botWorkRules.unitsPerTankCheck);
    if (done) {
      plans.delete(t.id);
      plans.routed.add(t.id);
      routes.set(t.id, (route = done));
    } else plans.set(t.id, plan);
  }
  // Stuck and still planning its way out: no blind drive at the goal.
  if (!route && tankPlans(g.tanks).has(t.id)) return undefined;
  const points = route?.points ?? [];
  while (points.length > 1 && dist(points[0], t) < routeRules.reach) points.shift();
  if (points.length === 1 && dist(points[0], t) < routeRules.reach && !route?.complete) points.shift();
  // As close as the ground allows: hold there and fight from it.
  if (route && !route.complete && !points.length) {
    if (!route.exhausted) return undefined;
    route.until = g.tick;
  }
  const next = points[0] ?? goal;
  const direct = Math.atan2(next.x - t.x, t.z - next.z);
  const bot = t.bot;
  if (g.tick >= bot.nextSteer || bot.heading === undefined) {
    bot.nextSteer = g.tick + 15;
    bot.heading = direct;
    if (!clearAhead(g, t, direct))
      for (const offset of [0.35, -0.35, 0.7, -0.7, 1.05, -1.05])
        if (clearAhead(g, t, direct + offset * bot.turn)) {
          bot.heading = direct + offset * bot.turn;
          break;
        }
  }
  return Math.abs(angleDelta(direct, bot.heading)) < 1.2 ? bot.heading : direct;
}

// A tank with no route plans its next one at once and in full: holding a
// fresh tank in its spawn, or letting it drive blind, changes where the
// infantry can get past it. A cold plan makes some 1,600 hull checks, 30-140
// ms (2026-12-09), so the same plan is run beforehand a slice a tick while
// the tank has nothing else to plan for: in the last seconds of the respawn
// wait, from where it will arrive to the flag it will pick, and while a stuck
// tank backs off. Its checks fill the route cache; the real plan finds them.
const warmPlans = new WeakMap<object, Map<string, TankPlan>>();
function warmRoute(g: Game, key: string, from: Vec | undefined, goal: Vec | undefined, self: Tank | undefined) {
  let plans = warmPlans.get(g.tanks);
  if (!plans) warmPlans.set(g.tanks, (plans = new Map()));
  let plan = plans.get(key);
  if (plan && goal && dist(plan.goal, goal) > 4) plan = undefined;
  if (!plan) {
    if (!from || !goal || dist(goal, from) < tankRules.standoff + 2) return;
    plans.set(key, (plan = startTankPlan(from, goal, g.tick, tankRules.standoff - 1)));
  }
  if (plan.expansions < 0) return;
  let checks = 0;
  const done = continueTankPlan(
    g.tanks,
    plan,
    g.tick,
    (x, z, yaw) => (checks++, tankFits(g, self, x, z, yaw, 0.5)),
    routeRules.warmChecksPerTick,
  );
  g.scheduler.charge(g.tick, "tankRoute", checks * botWorkRules.unitsPerTankCheck);
  if (done) plan.expansions = -1;
}
const forgetWarmRoute = (g: Game, key: string) => warmPlans.get(g.tanks)?.delete(key);

// Before the first tick, while the map loads: the opening tanks' first
// routes, so the plans they make at once on tick one find their hull checks
// cached (30-110 ms each otherwise, the round's first server stall).
export function warmTankRoutes(g: Game) {
  if (!g.tanks?.enabled || mapTraits(g.map).practice) return;
  for (const team of ["blue", "red"] as const) {
    if (activeTank(g, team)) continue;
    const spot = spawnSpot(g, team),
      goal = spot && tankObjective(g, team, spot.c);
    if (!spot || !goal || dist(goal, spot.c) < tankRules.standoff + 2) continue;
    continueTankPlan(g.tanks, startTankPlan(spot.c, goal, g.tick, tankRules.standoff - 1), g.tick, (x, z, yaw) =>
      tankFits(g, undefined, x, z, yaw, 0.5),
    );
  }
}

function warmSpawnRoute(g: Game, team: Team) {
  const key = `spawn ${team}`;
  if (g.tanks.nextSpawn[team] - g.tick > routeRules.warmTicks) {
    forgetWarmRoute(g, key);
    return;
  }
  const spot = warmPlans.get(g.tanks)?.has(key) ? undefined : spawnSpot(g, team);
  warmRoute(g, key, spot?.c, spot && tankObjective(g, team, spot.c), undefined);
}

// Once a tick, before soldiers act.
export function advanceTanks(g: Game) {
  const state = g.tanks;
  if (!state) return;
  // A mission brings on and drives its own (src/missions/eye/host.ts).
  const scripted = !!g.map.mission && state.list.length > 0;
  if (!state.enabled && !scripted) return;
  // In Hold the Line one comes with the waves that have one (src/hold-waves.ts).
  for (const team of ["blue", "red"] as const)
    if (!scripted && !mapTraits(g.map).practice && !g.hold && fieldsTanks(g.map, team) && !activeTank(g, team)) {
      if (g.tick >= state.nextSpawn[team]) {
        state.nextSpawn[team] = g.tick + 150;
        spawnTank(g, team);
      } else warmSpawnRoute(g, team);
    }
  advanceShells(g);
  for (const t of state.list) {
    t.previous = { x: t.x, y: t.y, z: t.z, yaw: t.yaw, pitch: t.pitch, roll: t.roll };
    t.splash = Math.max(0, t.splash - tankRules.splashDecayPerTick);
    if (!alive(t)) continue;
    if (t.mg.reloadAt && g.tick >= t.mg.reloadAt) {
      const n = Math.min(tankRules.mgBelt - t.mg.ammo, t.mg.reserve);
      t.mg.ammo += n;
      t.mg.reserve -= n;
      t.mg.reloadAt = 0;
    }
    if (t.state === "freeing") advanceFreeing(g, t);
    if (t.state === "ditched" && g.tick >= t.until) unditch(g, t);
    if (t.state === "stalled" && g.tick >= t.until) {
      t.state = "mobile";
      g.emit({ type: "tank", tank: t.id, team: t.team, phase: "restarted", at: { x: t.x, y: t.y, z: t.z } });
    }
    const driver = t.driver === undefined ? undefined : g.players[t.driver];
    if (driver && (driver.hp <= 0 || driver.tank !== t.id)) t.driver = undefined;
    if (!scripted) fill(g, t);
  }
}

export const tankLabel = (t: Tank) =>
  t.state === "wreck"
    ? "DESTROYED"
    : t.state === "immobilized"
      ? "CAN'T MOVE · GUNS STILL WORK"
      : t.state === "ditched"
        ? "DITCHED · CREW UNDITCHING"
        : t.state === "freeing"
          ? "WEDGED · CREW WORKING HER FREE"
          : t.state === "stalled"
            ? "ENGINE STALLED"
            : "UNDER WAY";
