// Zero hour: how an attack and defend match opens, and the barrages that
// carry the attack forward (MapDefinition.offensive.zeroHour).
//
// The match opens with the attacker's guns on the defender's first line. The
// attacking bots wait in their jump-off trench; the defending bots go to
// ground out of it (they read the shells like any others, src/artillery.ts
// evadeArtillery). When the bombardment lifts, whistles blow all along the
// attacker's line and the whole line goes over the top together.
//
// On a map with `creep` (the Spring Offensive's Feuerwalze), the guns then
// walk a band of shells ahead of the attack in lifts on a timetable. Attacking
// bots follow it at a fixed distance and never pass it; a soldier who runs on
// into it is killed by his own side's shells, since a barrage hurts everyone.
// When a phase falls the guns lift onto the next line after a short pause and
// walk in again from just ahead of the leading attackers.
//
// Every shell is a pure function of the barrage and its index: no random
// draws from the match, so presentation (the batteries' guns firing ahead of
// each hand-off, src/artillery-battery.ts) can read the next shells before
// they launch, and the barrage plays the same on every peer.
//
// Positions along the attack are measured as `u`: metres in the direction the
// attacker moves (both attack and defend maps attack along x).
import { beyondPlayArea, playArea, type MapDefinition } from "./map";
import type { Vec, V3 } from "./engine/vec";
import { phaseSpawn } from "./offensive";
import { spawnLineDistance } from "./spawn-front";
import { launchShell } from "./artillery";
import type { Game } from "./simulation";
import type { Sector, Soldier, Team } from "./sim-types";
import type { Command } from "./command";
import { formColumns, type ColumnState } from "./grey-columns";

export const zeroHourRules = {
  // The bombardment's band: from this far in front of the first phase's
  // nearest flag to this far beyond its furthest.
  bombardAhead: 4,
  bombardBeyond: 25,
  // A later phase's bombardment falls this far either side of each flag
  // (across the attack).
  bombardLane: 18,
  // A creeping barrage starts this far in front of the attacker's spawn line.
  creepStart: 22,
  // It walks on to this far beyond the phase's furthest flag.
  creepBeyond: 18,
  // Depth of the band of bursts.
  depth: 12,
  // Shells fall this often while a barrage fires.
  bombardInterval: 12,
  // 18 rather than 15 since 2026-12-13: Cody found the creep a little heavy.
  creepInterval: 18,
  boxInterval: 10,
  // A box barrage falls this far either side of each flag under attack along
  // its line, leaving the lane to the flag clear for the attack.
  boxLane: 20,
  boxReach: 26,
  // A creeping barrage stands on its last line this long before it stops.
  // This, the lift delay and each map's creep are kept short: the attack is
  // held behind the guns, and players felt the wait (Cody, 2026-12-23).
  holdTicks: 6 * 30,
  // After a phase falls, the guns need this long to lift onto the next line.
  liftDelay: 3 * 30,
  // A bombardment that ends a lull lasts this many seconds, where the map gives none.
  lullBombard: 6,
  // How far behind the barrage attacking bots keep.
  followGap: 15,
  // No shell falls this close to a side's current spawn line.
  spawnClearance: 22,
  // Before zero hour attacking bots stay within this far ahead of their spawn line.
  jumpOff: 3,
};

export interface Barrage {
  // The artillery mission id its shells carry.
  id: number;
  kind: "bombard" | "creep" | "box";
  // The offensive phase it opens.
  phase: number;
  // First launch, and the tick after which no more shells launch.
  start: number;
  end: number;
  // Along the attack (u): a bombardment's band; a creeping barrage's first
  // and last line (the near edge of its band).
  from: number;
  to: number;
  liftMetres: number;
  liftTicks: number;
  interval: number;
  seed: number;
  // Shells handed to the simulation so far: the index of the next.
  fired: number;
  // A later phase's opening bombardment blows the whistles when it lifts.
  whistle?: boolean;
}

export interface ZeroHourState {
  // The whistle's tick.
  at: number;
  whistled: boolean;
  barrages: Barrage[];
  // The attack's close-order columns, formed at the whistle (src/grey-columns.ts).
  columns?: ColumnState;
}

export type ZeroHourEvent =
  | { type: "zeroHour"; phase: "whistle"; team: Team; at: V3[] }
  | { type: "zeroHour"; phase: "barrage"; barrage: number; kind: Barrage["kind"]; team: Team; start: number }
  | { type: "zeroHour"; phase: "barrageEnd"; barrage: number };

// How close to a spawn line the guns may fire on this map.
export const spawnClearanceOf = (map: Pick<MapDefinition, "offensive">) =>
  map.offensive?.zeroHour?.spawnClearance ?? zeroHourRules.spawnClearance;

// +1 when the attacker moves toward +x.
export const attackSign = (attacker: Team) => (attacker === "blue" ? 1 : -1);

function flagSpan(map: MapDefinition, phase: number, d: number) {
  const ids = map.offensive!.phases[phase]?.flags ?? [];
  const us = ids
    .map((id) => map.sectors.find((s) => s.id === id))
    .filter((s): s is MapDefinition["sectors"][number] => !!s)
    .map((s) => s.x * d);
  return { near: Math.min(...us), far: Math.max(...us) };
}

// The furthest a creeping barrage may walk in a phase: past its flags, but
// never with its band inside the defender's spawn clearance (and 12 m more
// unless the map measured its own clearance to the band's far edge).
function creepEnd(map: MapDefinition, phase: number, attacker: Team) {
  const d = attackSign(attacker),
    defender: Team = attacker === "blue" ? "red" : "blue";
  const spawn = phaseSpawn(map, phase, defender).x * d,
    margin = map.offensive?.zeroHour?.spawnClearance === undefined ? 12 : 0;
  return Math.min(flagSpan(map, phase, d).far + zeroHourRules.creepBeyond, spawn - spawnClearanceOf(map) - zeroHourRules.depth - margin);
}

function creepBarrage(map: MapDefinition, id: number, phase: number, attacker: Team, start: number, from: number, seed: number): Barrage {
  const creep = map.offensive!.zeroHour!.creep!;
  const to = Math.max(from, creepEnd(map, phase, attacker));
  const liftTicks = Math.round(creep.liftSeconds * 30);
  const lifts = Math.ceil((to - from) / creep.liftMetres);
  return {
    id,
    kind: "creep",
    phase,
    start,
    end: start + lifts * liftTicks + zeroHourRules.holdTicks,
    from,
    to,
    liftMetres: creep.liftMetres,
    liftTicks,
    interval: shellInterval(map, zeroHourRules.creepInterval),
    seed,
    fired: 0,
  };
}

// Ticks between a barrage's shells on this map: the rule's spacing, opened
// out on a map whose plan fires a lighter weight of shell (zeroHour.rate).
export function shellInterval(map: MapDefinition, base: number) {
  return Math.max(1, Math.round(base / (map.offensive?.zeroHour?.rate ?? 1)));
}

// The box round the flags of a phase, from `start` for the map's box seconds.
function boxBarrage(map: MapDefinition, id: number, phase: number, attacker: Team, start: number, seed: number): Barrage | undefined {
  const seconds = map.offensive?.zeroHour?.box;
  if (!seconds || phase >= map.offensive!.phases.length) return undefined;
  const span = flagSpan(map, phase, attackSign(attacker));
  return {
    id,
    kind: "box",
    phase,
    start,
    end: start + Math.round(seconds * 30),
    from: span.near - 6,
    to: span.far + 8,
    liftMetres: 0,
    liftTicks: 1,
    interval: shellInterval(map, zeroHourRules.boxInterval),
    seed,
    fired: 0,
  };
}

// The opening, set up with the match. Mission ids are taken from the
// artillery's own sequence so they never clash with fire missions.
export function createZeroHour(g: Pick<Game, "map" | "artillery" | "seed">, attacker: Team): ZeroHourState | undefined {
  const plan = g.map.offensive?.zeroHour;
  if (!plan || !g.artillery.enabled) return undefined;
  const d = attackSign(attacker),
    defender: Team = attacker === "blue" ? "red" : "blue";
  const at = Math.round(plan.bombardSeconds * 30);
  const span = flagSpan(g.map, 0, d);
  const spawn = phaseSpawn(g.map, 0, defender).x * d;
  const bombard: Barrage = {
    id: ++g.artillery.missionSequence,
    kind: "bombard",
    phase: 0,
    start: Math.max(30, Math.round((plan.quietSeconds ?? 0) * 30)),
    end: at,
    from: span.near - zeroHourRules.bombardAhead,
    to: Math.min(span.far + zeroHourRules.bombardBeyond, spawn - spawnClearanceOf(g.map)),
    liftMetres: 0,
    liftTicks: 1,
    interval: shellInterval(g.map, zeroHourRules.bombardInterval),
    seed: (g.seed ^ 0x2e40b0) >>> 0,
    fired: 0,
  };
  const barrages = [bombard];
  if (plan.creep) {
    const from = phaseSpawn(g.map, 0, attacker).x * d + zeroHourRules.creepStart;
    const creep = creepBarrage(g.map, ++g.artillery.missionSequence, 0, attacker, at, from, (g.seed ^ 0x7c3e11) >>> 0);
    barrages.push(creep);
    // The box goes down once the creep stands on the first line.
    const box = boxBarrage(
      g.map,
      ++g.artillery.missionSequence,
      0,
      attacker,
      creep.end - zeroHourRules.holdTicks,
      (g.seed ^ 0x3b0c5) >>> 0,
    );
    if (box) barrages.push(box);
  }
  return { at, whistled: false, barrages };
}

/** Brings the whistle forward to `left` ticks from now, and every barrage and clock timed from it. */
export function hastenZeroHour(g: Game, left: number) {
  const z = g.offensive?.zeroHour;
  if (!z || z.whistled) return;
  // Whole ticks only, as in Game.shortenStandTo.
  const cut = z.at - Math.max(Math.ceil(g.tick), 0) - Math.max(0, Math.round(left));
  if (cut <= 0) return;
  for (const b of z.barrages) {
    // The bombardment stops short; whatever follows it moves up whole.
    if (b.start >= z.at) b.start -= cut;
    b.end -= cut;
  }
  z.at -= cut;
  g.duration -= cut;
  g.offensive!.deadline -= cut;
  if (g.mine) g.mine.at -= cut;
  if (g.moment) g.moment.opens -= cut;
  for (const team of ["blue", "red"] as const) g.artillery.readyAt[team] -= cut;
}

// A later phase's opening bombardment, on a map without a creeping barrage
// (1915 at Gallipoli): the guns shell the newly opened flags for `seconds`
// while the attack forms up behind them, then lift and the whistles blow.
function phaseBombardment(
  g: Pick<Game, "map" | "artillery" | "seed">,
  phase: number,
  attacker: Team,
  start: number,
  seconds: number,
): Barrage {
  const d = attackSign(attacker),
    defender: Team = attacker === "blue" ? "red" : "blue";
  const span = flagSpan(g.map, phase, d),
    spawn = phaseSpawn(g.map, phase, defender).x * d;
  return {
    id: ++g.artillery.missionSequence,
    kind: "bombard",
    phase,
    start,
    end: start + Math.round(seconds * 30),
    from: span.near - zeroHourRules.bombardAhead,
    to: Math.max(span.far + 4, Math.min(span.far + zeroHourRules.bombardBeyond, spawn - spawnClearanceOf(g.map))),
    liftMetres: 0,
    liftTicks: 1,
    interval: shellInterval(g.map, zeroHourRules.bombardInterval),
    seed: (g.seed ^ (0x2e40b0 + phase * 104729)) >>> 0,
    fired: 0,
    whistle: true,
  };
}

// After a phase falls (called from advanceOffensive with the new phase open):
// on a creeping map the guns lift onto the next line, starting just ahead of
// the leading attackers, and walk in again. With a lull first (`quiet`, its
// ticks; src/lull.ts) the attack forms its line close to the next flags, so the
// guns fall on those for the last of the quiet and the whistles blow as they lift.
export function liftBarrage(g: Game, quiet = 0) {
  const o = g.offensive,
    z = o?.zeroHour,
    plan = g.map.offensive?.zeroHour;
  if (!o || !z || !plan || o.phase >= o.phases.length) return;
  const seed = (g.seed ^ (0x51ed27 + o.phase * 7919)) >>> 0;
  if (!plan.creep || quiet) {
    // A barrage still walking onto the line just taken stops where it is.
    if (quiet) for (const b of z.barrages) b.end = Math.min(b.end, g.tick);
    const seconds = plan.phaseBombard ?? (quiet ? zeroHourRules.lullBombard : 0);
    if (!seconds) return;
    const b = phaseBombardment(g, o.phase, o.attacker, g.tick + Math.max(zeroHourRules.liftDelay, quiet - seconds * 30), seconds);
    z.barrages.push(b);
    g.emit({ type: "zeroHour", phase: "barrage", barrage: b.id, kind: "bombard", team: o.attacker, start: b.start });
    const box = quiet ? boxBarrage(g.map, ++g.artillery.missionSequence, o.phase, o.attacker, b.end, seed ^ 0x3b0c5) : undefined;
    if (box) z.barrages.push(box);
    return;
  }
  const d = attackSign(o.attacker);
  // A barrage still walking onto the line just taken stops where it is.
  for (const b of z.barrages) if (b.kind !== "bombard") b.end = Math.min(b.end, g.tick);
  // The next flag along the same trench (a front line taken flag by flag):
  // nothing beyond the line just taken to walk onto, so the guns box the
  // next flag straight away.
  if (flagSpan(g.map, o.phase, d).far <= flagSpan(g.map, o.phase - 1, d).far + 6) {
    const box = boxBarrage(g.map, ++g.artillery.missionSequence, o.phase, o.attacker, g.tick + zeroHourRules.liftDelay, seed ^ 0x3b0c5);
    if (box) z.barrages.push(box);
    return;
  }
  const lead = g.players
    .filter((p) => p.hp > 0 && p.team === o.attacker && p.tank === undefined)
    .reduce((m, p) => Math.max(m, p.x * d), -Infinity);
  const from = Math.max(flagSpan(g.map, o.phase - 1, d).far + 12, lead + zeroHourRules.followGap + 2);
  const barrage = creepBarrage(
    g.map,
    ++g.artillery.missionSequence,
    o.phase,
    o.attacker,
    g.tick + zeroHourRules.liftDelay,
    Math.min(from, creepEnd(g.map, o.phase, o.attacker)),
    (g.seed ^ (0x51ed27 + o.phase * 7919)) >>> 0,
  );
  z.barrages.push(barrage);
  const box = boxBarrage(g.map, ++g.artillery.missionSequence, o.phase, o.attacker, barrage.end - zeroHourRules.holdTicks, seed ^ 0x3b0c5);
  if (box) z.barrages.push(box);
  g.emit({ type: "zeroHour", phase: "barrage", barrage: barrage.id, kind: "creep", team: o.attacker, start: barrage.start });
}

// The near edge of a creeping barrage's band at a tick (its first line
// before it starts), or a bombardment's band.
export function barrageBand(b: Barrage, tick: number): { near: number; far: number } {
  if (b.kind !== "creep") return { near: b.from, far: b.to };
  const lifts = Math.max(0, Math.floor((tick - b.start) / b.liftTicks));
  const near = Math.min(b.to, b.from + lifts * b.liftMetres);
  return { near, far: near + zeroHourRules.depth };
}

export const barrageShells = (b: Barrage) => Math.max(0, Math.ceil((b.end - b.start) / b.interval));
export const shellLaunchTick = (b: Barrage, k: number) => b.start + k * b.interval;

function unit(seed: number, k: number, salt: number) {
  let h = (seed ^ Math.imul(k + 1, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Where shell k of a barrage falls, or null where it would fall on a spawn
// line or outside the play area (that shell is not fired).
export function barrageTarget(g: Pick<Game, "map" | "offensive">, b: Barrage, k: number): Vec | null {
  const o = g.offensive;
  if (!o) return null;
  const d = attackSign(o.attacker),
    area = playArea(g.map);
  const band = barrageBand(b, shellLaunchTick(b, k));
  const u = band.near + unit(b.seed, k, 1) * (band.far - band.near);
  let z = (unit(b.seed, k, 2) - 0.5) * (area.depth - 16);
  if (b.kind === "bombard" && b.phase > 0) {
    // On the lanes of the flags it opens, not across the whole front, so
    // attackers holding the line just taken in another lane are spared.
    const flags = (g.map.offensive!.phases[b.phase]?.flags ?? []).map((id) => g.map.sectors.find((s) => s.id === id)!).filter(Boolean);
    if (!flags.length) return null;
    z = flags[k % flags.length].z + (unit(b.seed, k, 3) - 0.5) * 2 * zeroHourRules.bombardLane;
  }
  if (b.kind === "box") {
    // Either side of one of the phase's flags, clear of its lane.
    const flags = (g.map.offensive!.phases[b.phase]?.flags ?? []).map((id) => g.map.sectors.find((s) => s.id === id)!).filter(Boolean);
    if (!flags.length) return null;
    const flag = flags[k % flags.length],
      side = unit(b.seed, k, 3) < 0.5 ? -1 : 1;
    z = flag.z + side * (zeroHourRules.boxLane + unit(b.seed, k, 2) * zeroHourRules.boxReach);
    if (flags.some((f) => Math.abs(z - f.z) < zeroHourRules.boxLane)) return null;
  }
  const target = { x: u * d, z };
  if (beyondPlayArea(target.x, target.z, g.map) > -4) return null;
  for (const team of ["blue", "red"] as const)
    if (spawnLineDistance(g.map, team, target, phaseSpawn(g.map, o.phase, team)) < spawnClearanceOf(g.map)) return null;
  return target;
}

// Shells the batteries should be firing now for launches up to `ahead` ticks
// off: presentation reads this to fire the guns before each hand-off.
export function upcomingBarrageShells(g: Pick<Game, "map" | "offensive" | "tick" | "phase">, ahead: number) {
  const out: { key: string; team: Team; target: Vec; launch: number; index: number }[] = [];
  const o = g.offensive,
    z = o?.zeroHour;
  if (!o || !z || g.phase !== "playing") return out;
  for (const b of z.barrages) {
    const count = barrageShells(b);
    for (let k = b.fired; k < count && shellLaunchTick(b, k) <= g.tick + ahead; k++) {
      const target = barrageTarget(g, b, k);
      if (target) out.push({ key: `z${b.id}.${k}`, team: o.attacker, target, launch: shellLaunchTick(b, k), index: k });
    }
  }
  return out;
}

// Runs once a tick, before the artillery: blows the whistles and hands each
// barrage's shells to the simulation on time.
export function advanceZeroHour(g: Game) {
  const o = g.offensive,
    z = o?.zeroHour;
  if (!o || !z || g.phase !== "playing") return;
  if (!z.whistled && g.tick >= z.at) {
    z.whistled = true;
    const columns = g.map.offensive?.zeroHour?.columns;
    if (columns) z.columns = formColumns(g, columns.seconds);
    g.emit({ type: "zeroHour", phase: "whistle", team: o.attacker, at: whistlers(g, o.attacker) });
  }
  for (const b of z.barrages) {
    if (b.whistle && g.tick >= b.end) {
      b.whistle = false;
      g.emit({ type: "zeroHour", phase: "whistle", team: o.attacker, at: whistlers(g, o.attacker) });
    }
    const count = barrageShells(b);
    while (b.fired < count && shellLaunchTick(b, b.fired) <= g.tick) {
      const target = barrageTarget(g, b, b.fired++);
      if (target) launchShell(g, target, b.id, -1, o.attacker, false, false, undefined, b.kind);
    }
  }
  z.barrages = z.barrages.filter((b) => {
    if (b.fired < barrageShells(b) || g.tick < b.end + 20) return true;
    g.emit({ type: "zeroHour", phase: "barrageEnd", barrage: b.id });
    return false;
  });
}

// Up to eight officers along the attacker's line, spread from end to end.
function whistlers(g: Game, team: Team): V3[] {
  const men = g.players.filter((p) => p.hp > 0 && p.team === team && p.tank === undefined).sort((a, b) => a.z - b.z);
  const n = Math.min(8, men.length);
  return Array.from({ length: n }, (_, i) => men[Math.round((i * (men.length - 1)) / Math.max(1, n - 1))]).map((p) => ({
    x: p.x,
    y: p.y + 1.6,
    z: p.z,
  }));
}

// The furthest an attacking bot may go along the attack now, or null when
// nothing holds it: its jump-off line before zero hour, then a fixed distance
// behind any creeping barrage that is firing or about to.
export function attackLimit(g: Pick<Game, "map" | "offensive" | "tick">): number | null {
  const o = g.offensive,
    z = o?.zeroHour;
  if (!o || !z) return null;
  const d = attackSign(o.attacker);
  if (g.tick < z.at) return phaseSpawn(g.map, o.phase, o.attacker).x * d + zeroHourRules.jumpOff;
  let limit: number | null = null;
  for (const b of z.barrages) {
    // A later phase's bombardment: form up short of it until it lifts.
    if (b.kind === "bombard" && b.phase > 0 && g.tick < b.end) {
      // In a lull the line they form keeps them off (src/lull.ts).
      if (o.lull && g.tick < o.lull.until) continue;
      const line = b.from - zeroHourRules.followGap;
      limit = limit === null ? line : Math.min(limit, line);
      continue;
    }
    if (b.kind !== "creep" || g.tick >= b.end) continue;
    const line = barrageBand(b, g.tick).near - zeroHourRules.followGap;
    limit = limit === null ? line : Math.min(limit, line);
  }
  return limit;
}

// The current creeping barrage's near edge, for the HUD and the minimap.
export function activeBarrage(
  g: Pick<Game, "offensive" | "tick">,
): { barrage: Barrage; near: number; far: number; firing: boolean } | null {
  const z = g.offensive?.zeroHour;
  if (!z) return null;
  const b = z.barrages.find((b) => b.kind !== "box" && g.tick < b.end && (b.kind === "creep" ? true : g.tick >= b.start));
  if (!b) return null;
  return { barrage: b, ...barrageBand(b, g.tick), firing: g.tick >= b.start };
}

// Applied to every bot's chosen command: an attacking bot waits for the
// whistle in its jump-off trench, then keeps behind the barrage.
export function zeroHourBotCommand(g: Game, p: Soldier, c: Command): Command {
  const o = g.offensive;
  if (!o?.zeroHour || p.team !== o.attacker || p.tank !== undefined) return c;
  const limit = attackLimit(g);
  if (limit === null) return c;
  const d = attackSign(o.attacker),
    u = p.x * d;
  const waiting = g.tick < o.zeroHour.at;
  if (waiting) c.whistle = false;
  if (u > limit + 2) {
    // Ahead of it: fall back behind it.
    c.x = -d;
    c.z = 0;
    c.sprint = true;
    p.mode = waiting ? "Waiting for zero hour" : "Falling back behind the barrage";
  } else if (u >= limit - 0.5 && c.x * d > 0) {
    c.x = 0;
    c.sprint = false;
    if (Math.hypot(c.x, c.z) < 0.2) {
      c.z = 0;
      c.crouch = true;
    }
    p.mode = waiting ? "Waiting for zero hour" : "Following the barrage";
  }
  return c;
}

// Whether a point is inside any band that is firing now (for tests and review).
export function underBarrage(g: Pick<Game, "offensive" | "tick">, at: Vec): boolean {
  const o = g.offensive,
    z = o?.zeroHour;
  if (!o || !z) return false;
  const u = at.x * attackSign(o.attacker);
  return z.barrages.some((b) => {
    if (g.tick < b.start || g.tick >= b.end) return false;
    const band = barrageBand(b, g.tick);
    return u >= band.near && u <= band.far;
  });
}

export const sectorU = (s: Pick<Sector, "x">, attacker: Team) => s.x * attackSign(attacker);
