import {
  beyondPlayArea,
  blocked,
  coastDistance,
  dist,
  inWire,
  offLand,
  playArea,
  walkSegment,
  type MapDefinition,
  type PhaseSpawn,
  type TrenchLine,
} from "./map";
import type { Vec } from "./engine/vec";
import { dominationRules } from "./domination";
import { laneSpawn, lanesDeploying, lanesInUse, soldierLane, teamSpawn } from "./offensive";
import { laneRules } from "./offensive-lanes";
import type { Game } from "./simulation";
import { leavesFrom, pathfind, reachesNode, routesJoin } from "./navigation";
import type { Soldier, Team } from "./sim-types";
import { mapTraits } from "./map-traits";
// Spawning along the front. On the open battlefields a side does not appear in
// one clump around its spawn point: it deploys in a line across the whole
// length of its front, at the spawn's distance from the enemy, so a match
// starts with soldiers spread from one flank to the other and respawns come in
// all along the line. Indoor, airborne and tutorial maps keep their own spawns.
// Where the side has its own trench close to the spawn (the reserve line at
// Ypres and Verdun), the line follows
// that trench's floor instead, so soldiers come up out of cover rather than
// standing on open ground behind it (Cody, 2026-12-07).

export const spawnFrontRules = {
  // Metres kept clear of the play area's long edges and the boundary wire.
  edgeMargin: 10,
  // Closest spacing along the line; a second row forms behind when it would be tighter.
  spacing: 2.4,
  rowGap: 2,
  // Nobody deploys on a flag (its capture ring plus a pace or two), or beside a tank.
  flagClearance: dominationRules.radius + 3,
  tankClearance: 6,
  // A side spawns in its own trench when one runs within this far of its spawn
  // point; the rearmost such trench is used.
  trenchReach: 32,
  // Closest spacing along a trench floor. Past that the overflow fills the
  // next trench forward, then falls back to rows on open ground.
  trenchSpacing: 1.6,
};

// The open, outdoor battlefields, where a side holds a front.
export const spreadsAlongFront = (map: Pick<MapDefinition, "id" | "sky">) => !map.sky && !!mapTraits(map).front;

// The fronts whose sides come up out of their own trenches: Ypres by day and
// night, and Verdun. The village front's spawn line already stands just
// behind its short trench stretches, among the houses, and the Spring
// Offensive keeps its own deployment (forward points, phase spawns).
export const spawnsInTrenches = (map: Pick<MapDefinition, "id" | "sky">) => spreadsAlongFront(map) && !!mapTraits(map).trenchSpawns;

export interface SpawnFront {
  x: number;
  z0: number;
  z1: number;
  // When the side spawns in its trenches: the floors, rearmost first. `x`
  // above is then the rearmost trench's mean line.
  trenches?: TrenchSpawn[];
}
// A trench to spawn in: its overall extent along the front, and the stretches
// of it actually dug (sections run on into each other at Ypres, but stand
// apart at the village front).
export interface TrenchSpawn {
  line: TrenchLine;
  z0: number;
  z1: number;
  spans: [number, number][];
}

// The dug stretches of a line within lo..hi, a metre in from each open end.
// Sections closer than `join` metres are taken to be joined by a junction.
function trenchSpans(line: TrenchLine, lo: number, hi: number, join = 3): [number, number][] {
  const spans: [number, number][] = [];
  for (const q of [...line.sections].sort((a, b) => a.z - b.z)) {
    const a = q.z - q.length / 2,
      b = q.z + q.length / 2,
      last = spans.at(-1);
    if (last && a - last[1] <= join) last[1] = Math.max(last[1], b);
    else spans.push([a, b]);
  }
  return (
    spans
      .map(([a, b]) => [Math.max(lo, a + 1), Math.min(hi, b - 1)] as [number, number])
      // Short stubs (a line running on past the wire) are left out.
      .filter(([a, b]) => b - a >= 12)
  );
}

// Where to stand on a trench floor at z: in the rear half of the floor, clear
// of the firing step on a front line, at the nearest section where z falls
// in a junction between two.
export function trenchStandX(line: TrenchLine, z: number) {
  const side = line.team === "blue" ? -1 : 1;
  const floor = line.floor ?? (line.role === "front" ? { offset: 1, half: 2 } : { offset: 0, half: 1 });
  const section =
    line.sections.find((q) => Math.abs(q.z - z) <= q.length / 2) ??
    line.sections.reduce((a, b) => (Math.abs(a.z - z) - a.length / 2 < Math.abs(b.z - z) - b.length / 2 ? a : b));
  return section.x - side * floor.offset + side * floor.half * 0.5;
}

// The side's own trench lines near its spawn, rearmost first.
function spawnTrenches(map: MapDefinition, team: Team, s: Vec, lo: number, hi: number): TrenchSpawn[] {
  const away = team === "blue" ? -1 : 1;
  const mean = (l: TrenchLine) => l.sections.reduce((t, q) => t + q.x * q.length, 0) / l.sections.reduce((t, q) => t + q.length, 0);
  return (map.terrain?.trenchLines ?? [])
    .filter((l) => l.team === team && Math.abs(mean(l) - s.x) <= spawnFrontRules.trenchReach)
    .sort((a, b) => away * (mean(b) - mean(a)))
    .map((line) => {
      const spans = trenchSpans(line, lo, hi);
      return { line, spans, z0: spans[0]?.[0] ?? 0, z1: spans.at(-1)?.[1] ?? 0 };
    })
    .filter((t) => t.spans.length);
}

const fronts = new WeakMap<MapDefinition, Map<string, SpawnFront>>();

// Where a side's line runs: across z at its spawn's x, as long as the land and
// play area allow, and no longer than the side's own trench lines where it has them.
// Attack and defend moves a side's spawn as phases fall (src/offensive.ts).
export function spawnFront(map: MapDefinition, team: Team, s: PhaseSpawn = map.spawn[team]): SpawnFront {
  let cache = fronts.get(map);
  if (!cache) fronts.set(map, (cache = new Map()));
  const key = `${team}:${s.x},${s.z},${s.half ?? ""}${s.trench ? "t" : ""}`;
  const known = cache.get(key);
  if (known) return known;
  const m = spawnFrontRules.edgeMargin;
  let limit = playArea(map).depth / 2 - m;
  const lines = map.terrain?.trenchLines?.filter((l) => l.team === team) ?? [];
  let lo = -limit,
    hi = limit;
  if (lines.length) {
    lo = Math.max(lo, Math.min(...lines.flatMap((l) => l.sections.map((q) => q.z - q.length / 2))));
    hi = Math.min(hi, Math.max(...lines.flatMap((l) => l.sections.map((q) => q.z + q.length / 2))));
  }
  if (s.half) {
    lo = Math.max(lo, s.z - s.half);
    hi = Math.min(hi, s.z + s.half);
  }
  // Walk out from the spawn while there is land under foot.
  const land = (z: number) => !offLand(s.x, z, 2, map) && (!map.coast || coastDistance(s.x, z, map) > 4);
  let z0 = s.z,
    z1 = s.z;
  while (z0 - 1 >= lo && land(z0 - 1)) z0--;
  while (z1 + 1 <= hi && land(z1 + 1)) z1++;
  const trenches = s.trench || spawnsInTrenches(map) ? spawnTrenches(map, team, s, s.half ? lo : -limit, s.half ? hi : limit) : [];
  const front: SpawnFront = trenches.length
    ? { x: trenchStandX(trenches[0].line, s.z), z0: trenches[0].z0, z1: trenches[0].z1, trenches }
    : { x: s.x, z0, z1 };
  cache.set(key, front);
  return front;
}

// How far a point is from a side's spawn line, for keeping shells and gas off it.
export function spawnLineDistance(map: MapDefinition, team: Team, at: Vec, spawn: PhaseSpawn = map.spawn[team]): number {
  if (!spreadsAlongFront(map)) return dist(at, spawn);
  const f = spawnFront(map, team, spawn);
  const x = f.trenches ? trenchStandX(f.trenches[0].line, Math.min(f.z1, Math.max(f.z0, at.z))) : f.x;
  return Math.hypot(at.x - x, Math.max(f.z0 - at.z, 0, at.z - f.z1));
}

// How far a point is from where a side comes back just now, lanes included.
export function spawnDistance(g: Pick<Game, "map" | "offensive" | "tick" | "players">, team: Team, at: Vec): number {
  const all = lanesDeploying(g),
    lanes = all && lanesInUse(all, team !== g.offensive!.attacker);
  if (!lanes?.length) return spawnLineDistance(g.map, team, at, teamSpawn(g, team));
  return Math.min(
    ...lanes.map((l) => {
      const s = laneSpawn(g, team, l);
      return Math.hypot(at.x - s.x, Math.max(0, Math.abs(at.z - s.z) - laneRules.spawnHalf));
    }),
  );
}

// Bots must be able to plan a route out: a spot is kept only if the planner
// joins it to the side's main spawn and, in trenches, to its own front
// trench. Shelling can cut a stretch of rear trench, main spawn and all, off
// from the front (Ypres's British reserve trench, 2026-12-09): soldiers kept
// respawning there and stood still for the rest of the round. (Not to a flag:
// the enemy's wire closes every route to one until the barrage cuts it.) Slots repeat, so the answer is remembered
// per map and destruction revision. It asks the last finished route graph
// (pathfind's deferred mode) rather than rebuilding the graph on the spot
// when a blast has just changed the ground: that rebuild cost 40-70 ms on a
// respawn tick, and a spawn line far from the fighting rarely changes.
const routes = new WeakMap<MapDefinition, { revision: number; known: Map<string, boolean> }>();
// Whether a soldier at `at` can set out for the side's spawn. The graph's
// parts answer it without finding the route itself, which respawns used to
// search out in full, only to look at its first leg: a tenth of a big
// battle's cost, since every shell makes every spot ask again.
export function joinsSpawn(map: MapDefinition, at: Vec, spawn: Vec): boolean {
  if (dist(at, spawn) < 1 || walkSegment(at, spawn, map)) return true;
  // A spot shelling has cut off is the dearest to look up in full, and a man
  // coming back tries up to forty of them: 0.26 s in one tick at Ypres.
  if (!reachesNode(at, map)) return false;
  if (!routesJoin(at, [spawn], map)) return false;
  // The first leg must leave from the spot itself, not a step beside it.
  if (leavesFrom(at, map)) return true;
  const path = pathfind(at, spawn, map, true);
  return path.length > 0 && walkSegment(at, path[0], map);
}
/**
 * Whether spawn spots are checked against the routes. A page whose battle runs elsewhere (its worker, a
 * co-op room) takes every place from there, so it need not find the routes too: a second of loading.
 */
export const spawnRoutes = { checked: true };
function routed(map: MapDefinition, team: Team, x: number, z: number, front?: readonly Vec[]) {
  if (!spawnRoutes.checked) return true;
  const revision = map.destruction?.revision ?? 0;
  let memo = routes.get(map);
  if (!memo || memo.revision !== revision) routes.set(map, (memo = { revision, known: new Map() }));
  const key = team + x.toFixed(2) + "," + z.toFixed(2) + (front ? "f" : "");
  let ok = memo.known.get(key);
  if (ok === undefined) {
    memo.known.set(key, (ok = joinsSpawn(map, { x, z }, map.spawn[team]) && (!front || routesJoin({ x, z }, front, map) !== false)));
  }
  return ok;
}

// A free place to stand near `at`: not in a wall, wire, the sea or past the
// play area, not on a flag, beside a tank or on a teammate. Steps back from the
// enemy first, then sideways. Null when nothing within a few metres is clear.
export function clearSpawnSpot(g: Game, p: Soldier, at: Vec, back: number, reach = 6, front?: readonly Vec[]): Vec | null {
  const flags: Vec[] = [...g.sectors, ...(g.ctf?.flags.map((f) => f.home) ?? [])];
  const ok = (x: number, z: number) =>
    !blocked(x, z, 0.5, g.map) &&
    beyondPlayArea(x, z, g.map) < -3 &&
    !inWire(x, z, g.map, p.team) &&
    (!g.map.coast || coastDistance(x, z, g.map) > 4) &&
    !flags.some((f) => dist(f, { x, z }) < spawnFrontRules.flagClearance) &&
    !g.tanks?.list.some((t) => dist(t, { x, z }) < spawnFrontRules.tankClearance) &&
    !g.players.some((q) => q !== p && q.hp > 0 && Math.abs(q.x - x) < 1.4 && Math.abs(q.z - z) < 1.4) &&
    routed(g.map, p.team, x, z, front);
  for (let r = 0; r <= reach; r++)
    for (const [dx, dz] of r
      ? [
          [r, 0],
          [0, r * 0.6],
          [0, -r * 0.6],
          [r, r * 0.6],
          [r, -r * 0.6],
          [-r * 0.5, 0],
        ]
      : [[0, 0]]) {
      const x = at.x + dx * back,
        z = at.z + dz;
      if (ok(x, z)) return { x, z };
    }
  return null;
}

// Where soldier `index` of a side `size` strong stands on its line. Slot 0, the
// player's, is the middle of the front; the rest run out to one flank and on
// from the other, so squads (consecutive indices) stay side by side. When the
// line would be tighter than the spacing, the side forms equal rows, each
// spread over the whole front and staggered by half a place.
export function frontSlot(front: SpawnFront, index: number, size: number) {
  const length = Math.max(1, front.z1 - front.z0);
  const most = Math.max(1, Math.floor(length / spawnFrontRules.spacing) + 1);
  const rows = Math.min(3, Math.ceil(size / most)),
    columns = Math.max(1, Math.ceil(size / rows));
  const row = Math.floor(index / columns) % rows;
  const column = (index + Math.floor(columns / 2)) % columns,
    stagger = rows > 1 ? row / rows : 0.5;
  return { z: front.z0 + ((column + stagger) / columns) * length, row };
}

// Soldier `index`'s place in the side's trenches: the rearmost trench takes as
// many as fit at the trench spacing, spread evenly along it with slot 0 in the
// middle, then the next one forward. Null once every trench is full.
export function trenchSlot(front: SpawnFront, index: number, size: number): (Vec & { trench: TrenchSpawn }) | null {
  let first = 0;
  for (const t of front.trenches ?? []) {
    const length = t.spans.reduce((sum, [a, b]) => sum + (b - a), 0);
    const room = Math.floor(length / spawnFrontRules.trenchSpacing) + 1;
    const here = Math.min(room, size - first);
    if (index < first + here) {
      const column = (index - first + Math.floor(here / 2)) % here;
      // Walk that far along the dug stretches, skipping the gaps between them.
      let along = ((column + 0.5) / here) * length,
        z = t.spans[0][0];
      for (const [a, b] of t.spans) {
        z = a + Math.min(along, b - a);
        if (along <= b - a) break;
        along -= b - a;
      }
      return { x: trenchStandX(t.line, z), z, trench: t };
    }
    first += here;
  }
  return null;
}

// The line position for a soldier on a map that spreads along its front, or null:
// his own place in it, or another man's (src/safe-spawn.ts).
export function frontSpawn(g: Game, p: Soldier, place = p.teamIndex): Vec | null {
  if (!spreadsAlongFront(g.map)) return null;
  const lanes = lanesDeploying(g);
  if (lanes) {
    const s = laneSpawn(g, p.team, soldierLane(lanes, p, g.humanPlayerIds.includes(p.id), p.team !== g.offensive!.attacker));
    const slot = frontSlot({ x: s.x, z0: s.z - laneRules.spawnHalf, z1: s.z + laneRules.spawnHalf }, place, g.teamSize);
    const rear = p.team === "blue" ? -1 : 1;
    return clearSpawnSpot(g, p, { x: s.x + rear * slot.row * spawnFrontRules.rowGap, z: slot.z }, rear);
  }
  const front = spawnFront(g.map, p.team, teamSpawn(g, p.team));
  const back = -Math.sign(g.map.spawn[p.team === "blue" ? "red" : "blue"].x - front.x) || (p.team === "blue" ? -1 : 1);
  const dug = trenchSlot(front, place, g.teamSize);
  // The middle of each dug stretch of the side's front trench.
  const ahead = front.trenches?.at(-1),
    reaches = ahead?.spans.map(([a, b]) => ({ x: trenchStandX(ahead.line, (a + b) / 2), z: (a + b) / 2 }));
  if (dug) {
    // Search only along the trench floor first, so a crowded spot does not
    // push a soldier up onto the parapet.
    for (const dz of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4]) {
      const z = dug.z + dz;
      if (!dug.trench.spans.some(([a, b]) => z >= a && z <= b)) continue;
      const spot = clearSpawnSpot(g, p, { x: trenchStandX(dug.trench.line, z), z }, back, 0, reaches);
      if (spot) return spot;
    }
    // Its own trench cut off or full here: the same place in the others,
    // rear to front.
    for (const t of front.trenches ?? []) {
      if (t === dug.trench) continue;
      for (const dz of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4]) {
        const z = dug.z + dz;
        if (!t.spans.some(([a, b]) => z >= a && z <= b)) continue;
        const spot = clearSpawnSpot(g, p, { x: trenchStandX(t.line, z), z }, back, 0, reaches);
        if (spot) return spot;
      }
    }
  }
  const slot = frontSlot(front, place, g.teamSize);
  return clearSpawnSpot(g, p, { x: front.x + back * slot.row * spawnFrontRules.rowGap, z: slot.z }, back, 6, reaches);
}
