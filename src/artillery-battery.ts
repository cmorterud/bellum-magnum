// Presentation only: each side's field battery, parked behind its spawn, and
// the shells it fires. The simulation owns a shell for its last 16 ticks
// (src/artillery.ts launchShell: 35 m up, 12 m out on the firing side,
// falling onto the target); this file works out, from what the simulation has already
// decided, when a gun has to fire for its shell to arrive at that hand-off
// point on time, and where the shell is in between. Nothing here changes a
// match: the timing, scatter and damage of every strike stay as they were.
//
// The flight is a real shell's: thrown up steeply, slowed by the air the whole
// way (drag in proportion to speed), so it climbs fast, tops out past the
// middle of its range and comes down steeper and slower than it went up, the
// lopsided arc of a howitzer shell rather than a thrown ball's.
import { artilleryRules, nextAmbientShell, shellDrop, shellStart } from "./artillery";
import { navalRules } from "./naval-gunfire";
import { backdropHeight, backdropScenery } from "./backdrop";
import { verdunBackdropScenery, verdunDeadZoneTrees } from "./verdun-backdrop";
import { gasShellOffsets, gasShellTarget, gasStrikeRules } from "./gas";
import { upcomingBarrageShells } from "./zero-hour";
import { upcomingOpeningShells } from "./opening-shelling";
import { upcomingPlanShells } from "./fire-plan-shells";
import { groundHeight, playArea, type MapDefinition } from "./map";
import type { Vec, V3 } from "./engine/vec";
import type { Game } from "./simulation";
import type { Team } from "./sim-types";
import { dressed } from "./map-traits";
export const batteryRules = {
  guns: 4,
  // Metres between guns along the battery's line.
  spacing: 13,
  // How far beyond the terrain edge the battery stands on maps that draw the
  // land out there: past the level band at the seam, 55 to 65 m behind the
  // soldiers deploying at the spawn.
  rear: 28,
  // A map bounded by the sea has no land to show a battery on: it fires from
  // out of sight this far beyond the edge, and only its flash over the water
  // and its shells climbing over the horizon are seen.
  hiddenRear: 90,
  hiddenHeight: 6,
  // Keep this far from the far scenery's ruins, parapets and trees.
  clearance: 3,
  // A shell's time of flight, muzzle to hand-off: about a second per this
  // many metres of range, within these bounds. The guns only learn of a fire
  // mission when it is called, so its first shells fly as long as the call
  // leaves them (the crew's reaction taken off) and no longer.
  metresPerSecond: 28,
  minFlightTicks: 30,
  maxFlightTicks: 270,
  reactionTicks: 12,
  // The shell sheds most of its speed along the range on the way: at the
  // hand-off it moves at the simulation's 22.5 m/s, never less than this share
  // of that gives the drag room to work.
  approachShare: 1.2,
  // A warship's gun fires flat and fast: its shell comes in on a shallow line
  // all the way to the burst (src/naval-gunfire.ts), at about this speed, a
  // few degrees steeper than the dead-ground rule's line so it clears what
  // that rule lets it reach, and slowed a little by the air.
  navalSpeed: 280,
  navalDescentMargin: 3,
  navalDrag: 0.25,
  // Trunnion height and barrel length (to the muzzle) of the field gun model.
  // Trunnion height and barrel length (to the muzzle) of the field gun model.
  trunnion: 1.15,
  barrel: 2.4,
  // How long a gun recoils after firing, in ticks.
  recoilTicks: 24,
};

export interface BatteryGun {
  team: Team;
  index: number;
  x: number;
  y: number;
  z: number;
  // Facing toward the enemy, as a yaw (0 looks along -z, the game's convention).
  yaw: number;
  // Out of sight beyond the horizon: no model is drawn.
  hidden: boolean;
}

// The far scenery a gun must not stand in.
function obstacles(map: MapDefinition): { x: number; z: number; r: number }[] {
  if (!map.backdrop) return [];
  const boxes: { x: number; z: number; w: number; d: number }[] = dressed(map, "verdun-backdrop")
    ? [...verdunBackdropScenery(map).boxes, ...verdunDeadZoneTrees(map).map((t) => ({ ...t, d: t.w }))]
    : backdropScenery(map).boxes;
  return boxes.map((b) => ({ x: b.x, z: b.z, r: Math.hypot(b.w, b.d) / 2 }));
}

const guns = new WeakMap<MapDefinition, BatteryGun[]>();
// The guns of both sides for a map: Blue's past the west edge, Red's past the
// east, centred on the spawn's line along the front, each stepped along the
// line clear of the far scenery.
export function batteryGuns(map: MapDefinition): BatteryGun[] {
  let list = guns.get(map);
  if (list) return list;
  list = [];
  // Where the sea closes the map the guns fire from out of sight; on a map
  // whose sea side is a fleet (navalGunfire), the land side's guns show.
  const hidden = !!map.coast && !map.navalGunfire,
    blocks = obstacles(map);
  const clear = (x: number, z: number) => blocks.every((b) => Math.hypot(b.x - x, b.z - z) > b.r + batteryRules.clearance);
  for (const team of ["blue", "red"] as const) {
    const side = team === "blue" ? -1 : 1,
      x = side * (map.width / 2 + (hidden ? batteryRules.hiddenRear : batteryRules.rear));
    // A fleet's guns are its warships' turrets offshore, drawn with the backdrop.
    if (map.navalGunfire?.team === team) {
      const turrets = map.navalGunfire.guns;
      for (let i = 0; i < batteryRules.guns; i++) {
        const gun = turrets[i % turrets.length];
        list.push({ team, index: i, x: gun.x, y: gun.y, z: gun.z, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2, hidden: true });
      }
      continue;
    }
    for (let i = 0; i < batteryRules.guns; i++) {
      const z0 = map.spawn[team].z + (i - (batteryRules.guns - 1) / 2) * batteryRules.spacing;
      let at = { x, z: z0 };
      search: for (const back of [0, 4, 8])
        for (const dz of [0, 2, -2, 4, -4]) {
          if (clear(x + side * back, z0 + dz)) {
            at = { x: x + side * back, z: z0 + dz };
            break search;
          }
        }
      const y = hidden ? groundHeight(at.x, at.z, map) + batteryRules.hiddenHeight : batteryGround(map, at.x, at.z);
      list.push({ team, index: i, ...at, y, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2, hidden });
    }
  }
  guns.set(map, list);
  return list;
}
// The land a gun stands on: the far ground's height for maps that draw it,
// otherwise the terrain at its edge.
export function batteryGround(map: MapDefinition, x: number, z: number) {
  return map.backdrop ? backdropHeight(map, x, z) : groundHeight(x, z, map);
}

export interface BatteryShot {
  key: string;
  team: Team;
  // Index into batteryGuns(map).
  gun: number;
  fireTick: number;
  handoffTick: number;
  // When the battery's shell stops being drawn: the hand-off for a field
  // gun's, the burst for a warship's (`toBurst`), which flies flat all the way
  // in while the simulation's steep last drop is not drawn. `handoff` is
  // where the simulation's shell starts, to tell which one this is.
  endTick: number;
  toBurst: boolean;
  handoff: V3;
  gas: boolean;
  muzzle: V3;
  // Velocity at the muzzle (the line the gun is laid on).
  v0: V3;
  // The flight: along the line of fire `u` (level, unit) under air drag `k`
  // (per second) and gravity `g`, with speeds `along` and `up` at the muzzle;
  // `side` and `sideAccel` carry it across from the gun's line to the
  // simulation's line of approach (which runs east-west), easing to nothing
  // by the hand-off, so a mark off to one flank is reached on a gentle curve. With k = 0 (the fallback) the shell
  // slows along the line at a constant `alongAccel` instead.
  u: Vec;
  k: number;
  g: number;
  along: number;
  alongAccel: number;
  up: number;
  side: number;
  sideAccel: number;
}

export type Flight = Omit<
  BatteryShot,
  "key" | "team" | "gun" | "fireTick" | "handoffTick" | "endTick" | "toBurst" | "handoff" | "gas" | "muzzle"
>;

// A shell under gravity and drag in proportion to its speed, from `from` to
// `to` in `seconds`, arriving moving at `v1` (the simulation's own velocity
// at the hand-off), so there is no kink in position or speed when it takes
// over. Along the line of fire and upward the motion is the closed form of
// linear drag: with E = e^(-k t),
//   along(t) = along0 (1 - E) / k
//   y(t)     = (up0 + g / k) (1 - E) / k - g t / k
// The drag k is what sheds the shell's speed along the range down to v1's;
// gravity g and the climb speed then follow from the drop and v1's fall.
// Returns null when no such flight exists (too short a range for the time).
export function ballisticFlight(from: V3, to: V3, v1: V3, seconds: number): Flight | null {
  const level = Math.hypot(v1.x, v1.z);
  if (level < 1e-6 || seconds <= 0) return null;
  const u = { x: v1.x / level, z: v1.z / level };
  const dx = to.x - from.x,
    dz = to.z - from.z,
    dy = to.y - from.y;
  const run = dx * u.x + dz * u.z,
    across = -dx * u.z + dz * u.x;
  if (run <= level * seconds * 1.0001) return null;
  // Range covered for a drag k: level (e^(kT) - 1) / k, rising with k.
  const covered = (k: number) => (level * Math.expm1(k * seconds)) / k;
  let low = 1e-6,
    high = 1;
  while (covered(high) < run && high < 64) high *= 2;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (covered(mid) < run) low = mid;
    else high = mid;
  }
  const k = (low + high) / 2,
    E = Math.exp(-k * seconds),
    f = -Math.expm1(-k * seconds) / k;
  // [E, -1/k; f, -T/k] [A; g] = [v1.y; dy], A = up0 + g/k.
  const det = (f - E * seconds) / k;
  const A = (dy - v1.y * seconds) / k / det,
    g = (E * dy - f * v1.y) / det;
  if (!(g > 0)) return null;
  const along = level / E,
    up = A - g / k;
  const side = (2 * across) / seconds,
    sideAccel = -side / seconds;
  return { v0: { x: u.x * along - u.z * side, y: up, z: u.z * along + u.x * side }, u, k, g, along, alongAccel: 0, up, side, sideAccel };
}

// A warship's flat shot from `from` to the burst at `to` in `seconds`, coming
// down at `descent` radians below level: the same drag and gravity closed
// form, straight down the line from the gun (no side drift).
export function flatFlight(from: V3, to: V3, seconds: number, descent: number, k: number): Flight | null {
  const dx = to.x - from.x,
    dz = to.z - from.z,
    dy = to.y - from.y,
    run = Math.hypot(dx, dz);
  if (run < 1 || seconds <= 0) return null;
  const u = { x: dx / run, z: dz / run },
    E = Math.exp(-k * seconds),
    f = -Math.expm1(-k * seconds) / k;
  const along = run / f,
    fall = -Math.tan(descent) * along * E;
  const det = (f - E * seconds) / k;
  const A = (dy - fall * seconds) / k / det,
    g = (E * dy - f * fall) / det;
  if (!(g > 0)) return null;
  const up = A - g / k;
  return { v0: { x: u.x * along, y: up, z: u.z * along }, u, k, g, along, alongAccel: 0, up, side: 0, sideAccel: 0 };
}

// How long a shell from `from` takes to the hand-off at `to`, arriving at
// level speed `level`: by range, kept short enough for drag to have work to do.
export function flightTicks(from: Vec, to: Vec, level = 22.5) {
  const range = Math.hypot(to.x - from.x, to.z - from.z);
  const ticks = Math.round((range / batteryRules.metresPerSecond) * 30);
  const room = Math.floor((range / (level * batteryRules.approachShare)) * 30);
  return Math.max(Math.min(batteryRules.minFlightTicks, room), Math.min(batteryRules.maxFlightTicks, ticks, room));
}

// The muzzle of a gun laid toward a hand-off point: aim from the trunnion,
// then measure the flight from the muzzle that aim puts it at. `earliest` is
// the first tick the gun can fire.
function plan(
  g: Game,
  key: string,
  gunIndex: number,
  team: Team,
  target: Vec,
  handoffTick: number,
  gas: boolean,
  earliest = -Infinity,
): BatteryShot {
  const gun = batteryGuns(g.map)[gunIndex];
  const start = shellStart(g, target, team);
  const to = { x: start.x, y: start.y, z: start.z },
    v1 = { x: start.vx, y: start.vy, z: start.vz };
  if (g.map.navalGunfire?.team === team) return navalPlan(key, gunIndex, team, gun, to, v1, handoffTick, gas, earliest);
  const level = Math.hypot(v1.x, v1.z);
  let ticks = Math.min(flightTicks(gun, to, level), Math.max(8, handoffTick - earliest));
  const trunnion = { x: gun.x, y: gun.y + batteryRules.trunnion, z: gun.z };
  // Shorten the flight until one exists (only for a mark almost under the guns).
  let laid = ballisticFlight(trunnion, to, v1, ticks / 30);
  while (!laid && ticks > 8) laid = ballisticFlight(trunnion, to, v1, (ticks = Math.round(ticks * 0.8)) / 30);
  const aim = laid?.v0 ?? { x: to.x - trunnion.x, y: Math.hypot(to.x - trunnion.x, to.z - trunnion.z), z: to.z - trunnion.z };
  const speed = Math.hypot(aim.x, aim.y, aim.z);
  const muzzle = {
    x: trunnion.x + (aim.x / speed) * batteryRules.barrel,
    y: trunnion.y + (aim.y / speed) * batteryRules.barrel,
    z: trunnion.z + (aim.z / speed) * batteryRules.barrel,
  };
  const flight = ballisticFlight(muzzle, to, v1, ticks / 30) ?? straight(muzzle, to, v1, ticks / 30);
  return {
    key,
    team,
    gun: gunIndex,
    fireTick: handoffTick - ticks,
    handoffTick,
    endTick: handoffTick,
    toBurst: false,
    handoff: to,
    gas,
    muzzle,
    ...flight,
  };
}
// A warship's turret: laid low on the burst, where the simulation's drop ends
// (its 16 ticks under the same pull), and fired to arrive at that tick.
function navalPlan(
  key: string,
  gunIndex: number,
  team: Team,
  gun: BatteryGun,
  to: V3,
  v1: V3,
  handoffTick: number,
  gas: boolean,
  earliest: number,
): BatteryShot {
  const drop = artilleryRules.flightTicks / 30,
    endTick = handoffTick + artilleryRules.flightTicks;
  const burst = { x: to.x + v1.x * drop, y: to.y + v1.y * drop - (shellDrop.gravity * drop * drop) / 2, z: to.z + v1.z * drop };
  const descent = ((navalRules.descent + batteryRules.navalDescentMargin) * Math.PI) / 180,
    k = batteryRules.navalDrag;
  const range = Math.hypot(burst.x - gun.x, burst.z - gun.z);
  const ticks = Math.max(8, Math.min(Math.round((range / batteryRules.navalSpeed) * 30), endTick - earliest));
  const trunnion = { x: gun.x, y: gun.y + batteryRules.trunnion, z: gun.z };
  const aim = flatFlight(trunnion, burst, ticks / 30, descent, k)?.v0 ?? { x: burst.x - gun.x, y: 0, z: burst.z - gun.z };
  const speed = Math.hypot(aim.x, aim.y, aim.z) || 1;
  const muzzle = {
    x: trunnion.x + (aim.x / speed) * batteryRules.barrel,
    y: trunnion.y + (aim.y / speed) * batteryRules.barrel,
    z: trunnion.z + (aim.z / speed) * batteryRules.barrel,
  };
  const flight = flatFlight(muzzle, burst, ticks / 30, descent, k) ?? straight(muzzle, burst, { x: aim.x, y: 0, z: aim.z }, ticks / 30);
  return { key, team, gun: gunIndex, fireTick: endTick - ticks, handoffTick, endTick, toBurst: true, handoff: to, gas, muzzle, ...flight };
}
// Whether `shell` is the simulation's own shell for `shot` (born at its
// hand-off, from its hand-off point; it has flown straight since, bar gravity).
export function isShotShell(
  shot: BatteryShot,
  shell: { x: number; z: number; vx: number; vz: number; team: Team; bornAt: number },
  tick: number,
) {
  if (shell.bornAt !== shot.handoffTick || shell.team !== shot.team) return false;
  const t = (tick - shell.bornAt) / 30;
  return Math.hypot(shell.x - shell.vx * t - shot.handoff.x, shell.z - shell.vz * t - shot.handoff.z) < 0.5;
}
// No drag flight fits (a mark almost under the guns): a constant pull in
// every axis, the old way, so the shell still reaches the hand-off on time.
function straight(from: V3, to: V3, v1: V3, seconds: number): Flight {
  const level = Math.hypot(v1.x, v1.z) || 1,
    u = { x: v1.x / level, z: v1.z / level };
  const dx = to.x - from.x,
    dz = to.z - from.z;
  const run = dx * u.x + dz * u.z,
    across = -dx * u.z + dz * u.x;
  const along = (2 * run) / seconds - level,
    up = (2 * (to.y - from.y)) / seconds - v1.y,
    side = (2 * across) / seconds;
  return {
    v0: { x: u.x * along - u.z * side, y: up, z: u.z * along + u.x * side },
    u,
    k: 0,
    g: (up - v1.y) / seconds,
    along,
    alongAccel: (level - along) / seconds,
    up,
    side,
    sideAccel: -side / seconds,
  };
}

// Where a shell is `seconds` after it left the muzzle.
export function shotPosition(shot: BatteryShot, seconds: number, out: V3 = { x: 0, y: 0, z: 0 }): V3 {
  let run: number, y: number;
  if (shot.k > 0) {
    const f = -Math.expm1(-shot.k * seconds) / shot.k;
    run = shot.along * f;
    y = (shot.up + shot.g / shot.k) * f - (shot.g * seconds) / shot.k;
  } else {
    const h = (seconds * seconds) / 2;
    run = shot.along * seconds + shot.alongAccel * h;
    y = shot.up * seconds - shot.g * h;
  }
  const side = shot.side * seconds + (shot.sideAccel * seconds * seconds) / 2;
  out.x = shot.muzzle.x + shot.u.x * run - shot.u.z * side;
  out.y = shot.muzzle.y + y;
  out.z = shot.muzzle.z + shot.u.z * run + shot.u.x * side;
  return out;
}
export function shotVelocity(shot: BatteryShot, seconds: number, out: V3 = { x: 0, y: 0, z: 0 }): V3 {
  let run: number, up: number;
  if (shot.k > 0) {
    const E = Math.exp(-shot.k * seconds);
    run = shot.along * E;
    up = (shot.up + shot.g / shot.k) * E - shot.g / shot.k;
  } else {
    run = shot.along + shot.alongAccel * seconds;
    up = shot.up - shot.g * seconds;
  }
  const side = shot.side + shot.sideAccel * seconds;
  out.x = shot.u.x * run - shot.u.z * side;
  out.y = up;
  out.z = shot.u.z * run + shot.u.x * side;
  return out;
}

const gunFor = (team: Team, i: number) => (team === "blue" ? 0 : batteryRules.guns) + (i % batteryRules.guns);

// Every shell the batteries fire for what the simulation has scheduled: each
// fire mission's eight shells, each gas strike's four and the next stray. A
// shot is planned once (it reads the ground under its target) and kept by key
// in `cache` until its hand-off has passed.
export class BatteryPlan {
  private cache = new Map<string, BatteryShot>();
  private seen = new Set<string>();
  shots: BatteryShot[] = [];
  private game?: Game;
  // The next stray, read again only when the stream moves on.
  private stray?: { nextAt: number; seed: number; shell: ReturnType<typeof nextAmbientShell> };

  update(g: Game): BatteryShot[] {
    if (g !== this.game) {
      this.cache.clear();
      this.stray = undefined;
      this.game = g;
    }
    this.shots.length = 0;
    this.seen.clear();
    if (!g.artillery.enabled) return this.shots;
    const drop = artilleryRules.flightTicks;
    const reaction = batteryRules.reactionTicks;
    const want = (key: string, team: Team, gun: number, target: Vec, handoff: number, gas = false, earliest = -Infinity) => {
      this.seen.add(key);
      let shot = this.cache.get(key);
      // Planned anew where the match brought its hand-off forward (a skipped intro).
      if (!shot || shot.handoffTick !== handoff) this.cache.set(key, (shot = plan(g, key, gun, team, target, handoff, gas, earliest)));
      this.shots.push(shot);
    };
    for (const m of g.artillery.missions)
      for (let i = 0; i < m.impacts.length; i++)
        want(
          `m${m.id}.${i}`,
          m.team,
          gunFor(m.team, i),
          m.impacts[i],
          m.firstImpactAt - drop + m.impactOffsets[i],
          false,
          m.calledAt + reaction,
        );
    for (const cloud of g.gas.clouds) {
      if (cloud.launched === undefined) continue;
      const offsets = gasShellOffsets(cloud),
        area = playArea(g.map);
      for (let i = 0; i < gasStrikeRules.shells; i++)
        want(
          `g${cloud.id}.${i}`,
          cloud.team,
          gunFor(cloud.team, i + cloud.id),
          gasShellTarget(cloud, i, area),
          cloud.landAt - drop + offsets[i],
          true,
          cloud.landAt - gasStrikeRules.flightTicks + reaction,
        );
    }
    // Zero hour's bombardment and barrages: every shell due to launch within
    // the longest flight, so each gun fires in time for its hand-off.
    for (const shot of upcomingBarrageShells(g, batteryRules.maxFlightTicks + 2))
      want(shot.key, shot.team, gunFor(shot.team, shot.index), shot.target, shot.launch);
    // The opening shelling while the intro plays, both sides' guns.
    for (const shot of upcomingOpeningShells(g, batteryRules.maxFlightTicks + 2))
      want(shot.key, shot.team, gunFor(shot.team, shot.index), shot.target, shot.launch);
    // SOS boxes and lifting barrages (src/fire-plans.ts), fired from the call.
    for (const shot of upcomingPlanShells(g, batteryRules.maxFlightTicks + 2))
      want(shot.key, shot.team, gunFor(shot.team, shot.index), shot.target, shot.launch, false, shot.calledAt + reaction);
    if (g.phase === "playing") {
      const { nextAt, seed } = g.artillery.ambient;
      if (this.stray?.nextAt !== nextAt || this.stray.seed !== seed) this.stray = { nextAt, seed, shell: nextAmbientShell(g) };
      const stray = this.stray.shell;
      if (stray) want(`a${stray.tick}`, stray.team, gunFor(stray.team, stray.tick), stray.target, stray.tick);
    }
    // A shot the match has handed off stays until the battery stops drawing
    // it (a warship's flies on to the burst).
    for (const [key, shot] of this.cache)
      if (!this.seen.has(key)) {
        if (g.tick < shot.endTick) this.shots.push(shot);
        else this.cache.delete(key);
      }
    return this.shots;
  }
}
