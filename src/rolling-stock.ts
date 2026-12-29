import { bodyBlocker, invalidateCoverLookup, type Box, type MapDefinition } from "./map";
import { runtimeSource, type DestructionChange } from "./destruction";
import type { V3, Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import type { Command } from "./command";

// Wagons that move while a battlefield is fought over: Railhead's two rakes,
// shunted a few metres up and down their sidings, and the ammunition trolley
// that carries the middle flag (src/railhead-map.ts). Where a rake stands is
// read from the match's tick alone, so the room, a page that joined late and
// a page walking ahead of the room all put it in the same place.
//
// A moving rake carries whoever stands on it and runs down whoever it meets;
// a trolley only pushes. When one stops, bots plan their routes again.

export interface RollingTrack {
  id: string;
  /** Ids of the map's boxes that roll, along z. */
  boxes: readonly string[];
  name: string;
  /** Where it stops in turn, over and over: metres along z from where the map stands it. */
  stops: readonly number[];
  /** Seconds into the match it first moves, between moves, and one move takes. */
  first: number;
  every: number;
  move: number;
  /** Runs men down. */
  crushes?: boolean;
  /** The flag it carries. */
  flag?: string;
}

export const rollingRules = {
  // Seconds of whistle before a rake moves.
  warning: 5,
  // A wagon slower than this (m/s) pushes a man rather than killing him.
  crushSpeed: 1,
  // Half a man's width, kept between him and a wagon that meets him.
  body: 0.45,
  // Bots keep this far off the side of a rake that is about to move.
  clear: 0.75,
};
const ticksPerSecond = 30;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Where a track's wagons stand at a tick, and what they are about to do. */
export function rollingAt(track: RollingTrack, tick: number) {
  const { stops } = track,
    period = track.every * ticksPerSecond,
    since = tick - track.first * ticksPerSecond,
    // Moves begun so far.
    moves = Math.max(0, Math.floor(since / period) + 1),
    from = stops[(Math.max(1, moves) - 1) % stops.length],
    to = stops[Math.max(1, moves) % stops.length];
  const into = moves ? since - (moves - 1) * period : 0,
    length = track.move * ticksPerSecond,
    moving = moves > 0 && into < length;
  const next = moves ? period - into : -since;
  return {
    /** Metres along z from where the map stands it. */
    offset: moves ? (moving ? from + (to - from) * smooth(into / length) : to) : from,
    moving,
    moves,
    /** Where it is bound: this move's end, or the next one's. */
    bound: moving || !moves ? to : stops[(moves + 1) % stops.length],
    /** Ticks until it next sets off, and ticks since it last did. */
    next,
    into: moves ? into : Infinity,
    whistled: !moving && next <= rollingRules.warning * ticksPerSecond,
  };
}

interface Rolling {
  boxes: Box[];
  tick: number;
  tracks: { track: RollingTrack; offset: number; parts: { box: Box; z: number }[] }[];
}
const rolling = new WeakMap<MapDefinition, Rolling>();
function rollingOf(map: MapDefinition): Rolling {
  const known = rolling.get(map);
  // Broken cover makes a match a new list of boxes; the wagons in it are the same ones.
  if (known?.boxes === map.boxes) return known;
  const source = new Map((runtimeSource(map) ?? map).boxes.map((b) => [b.id, b.z]));
  const made: Rolling = {
    boxes: map.boxes,
    tick: known?.tick ?? 0,
    tracks: (map.rollingStock ?? []).map((track, i) => ({
      track,
      offset: known?.tracks[i].offset ?? 0,
      parts: map.boxes.filter((b) => track.boxes.includes(b.id!)).map((box) => ({ box, z: source.get(box.id) ?? box.z })),
    })),
  };
  rolling.set(map, made);
  return made;
}

/** Stands a match's wagons where they are at a tick. Whether any moved. */
export function placeRollingStock(map: MapDefinition, tick: number): boolean {
  if (!map.rollingStock) return false;
  const state = rollingOf(map);
  state.tick = tick;
  let moved = false;
  for (const t of state.tracks) {
    const { offset } = rollingAt(t.track, tick);
    if (offset === t.offset) continue;
    t.offset = offset;
    for (const { box, z } of t.parts) box.z = z + offset;
    moved = true;
  }
  if (moved) invalidateCoverLookup(map);
  return moved;
}

const top = (b: Box) => (b.baseY ?? 0) + b.h;
type Body = Vec & { y: number };
/** The wagon a man, a dropped flag or a rifle rests on. */
const under = (parts: { box: Box }[], p: Body, reach = 0.3) =>
  parts.some(
    ({ box: b }) => Math.abs(p.y - top(b)) < 0.06 && Math.abs(p.x - b.x) < b.w / 2 + reach && Math.abs(p.z - b.z) < b.d / 2 + reach,
  );

/** Carries a soldier along with the wagon under him from one tick to another, before he takes his own step. */
export function rideRollingStock(map: MapDefinition, p: Soldier, from: number, to: number) {
  if (!map.rollingStock || p.hop || p.fall || p.tank !== undefined) return;
  for (const { track, parts } of rollingOf(map).tracks) {
    const dz = rollingAt(track, to).offset - rollingAt(track, from).offset;
    if (!dz) continue;
    // Climbing on or off one, the climb goes with it.
    if (p.mantle) {
      const m = p.mantle;
      if (!under(parts, m.to) && !under(parts, m.from)) continue;
      p.mantle = { ...m, from: { ...m.from, z: m.from.z + dz }, to: { ...m.to, z: m.to.z + dz }, edge: { ...m.edge, z: m.edge.z + dz } };
      p.z += dz;
      return;
    }
    if (!under(parts, p)) continue;
    const own = new Set<unknown>(parts.map((q) => q.box));
    // A footbridge or a wall holds him while the wagon goes on under him.
    if (!bodyBlocker(p.x, p.z + dz, p.y, 0.4, map, p.prone ? 0.55 : p.crouched ? 1.25 : 1.8, own)) p.z += dz;
    return;
  }
}

/** Once a step, before anyone acts: the wagons move, with what stands on them and what stands in their way. */
export function advanceRollingStock(g: Game, from: number): DestructionChange[] {
  const { map, tick } = g;
  if (!map.rollingStock) return [];
  const state = rollingOf(map),
    changes: DestructionChange[] = [];
  const steps = state.tracks.map(({ track }) => rollingAt(track, tick).offset - rollingAt(track, from).offset);
  if (steps.some((dz) => dz)) {
    for (const p of g.players) if (p.hp > 0) rideRollingStock(map, p, from, tick);
    state.tracks.forEach(({ parts }, i) => carryLoose(g, parts, steps[i]));
    placeRollingStock(map, tick);
    g.collision.boxesMoved?.();
    g.grenadeCollision.boxesMoved();
    state.tracks.forEach(({ track, parts, offset }, i) => {
      if (!steps[i]) return;
      const flag = track.flag && g.scoring === "domination" && g.sectors.find((s) => s.id === track.flag);
      if (flag) flag.z = map.sectors.find((s) => s.id === flag.id)!.z + offset;
      const speed = (Math.abs(steps[i]) * ticksPerSecond) / (tick - from);
      for (const p of g.players) if (p.hp > 0) meet(g, p, track, parts, steps[i], speed);
    });
  }
  for (const { track, parts } of state.tracks) {
    const at = rollingAt(track, tick),
      stopped = track.move * ticksPerSecond;
    // The step on which it comes to rest: routes are planned again round where it stands.
    if (at.into < stopped || at.into - (tick - from) >= stopped) continue;
    const box = parts[0].box,
      destruction = map.destruction!;
    destruction.revision++;
    changes.push({
      revision: destruction.revision,
      kind: "shunt",
      at: { x: box.x, y: box.baseY ?? 0, z: box.z },
      crater: null,
      terrain: [],
      objects: [],
      patches: [],
      rolled: track.id,
    });
  }
  return changes;
}

// Dropped rifles and flags on a wagon go with it.
function carryLoose(g: Game, parts: { box: Box }[], dz: number) {
  if (!dz) return;
  const rests = (at: V3) =>
    parts.some(
      ({ box: b }) => at.y > top(b) - 0.1 && at.y < top(b) + 0.45 && Math.abs(at.x - b.x) < b.w / 2 && Math.abs(at.z - b.z) < b.d / 2,
    );
  for (const drop of g.weaponDrops.list) if (drop.resting && rests(drop.points[0])) for (const at of drop.points) at.z += dz;
  for (const flag of g.ctf?.flags ?? []) {
    if (flag.state !== "dropped" || !flag.at) continue;
    if (rests(flag.at)) flag.at.z += dz;
    // One lying on the track is knocked clear of the wheels.
    else
      for (const { box: b } of parts)
        if (Math.abs(flag.at.x - b.x) < b.w / 2 + 0.3 && Math.abs(flag.at.z - b.z) < b.d / 2 + 0.3 && flag.at.y < top(b) - 0.1)
          flag.at.x = b.x + (flag.at.x < b.x ? -1 : 1) * (b.w / 2 + 0.6);
  }
}

// A wagon's face reaches a man: he is shoved along, or run down.
function meet(g: Game, p: Soldier, track: RollingTrack, parts: { box: Box }[], dz: number, speed: number) {
  if (p.tank !== undefined || p.mantle) return;
  const r = rollingRules,
    way = Math.sign(dz);
  for (const { box: b } of parts) {
    const inX = b.w / 2 + r.body - Math.abs(p.x - b.x),
      inZ = b.d / 2 + r.body - Math.abs(p.z - b.z);
    if (inX <= 0.001 || inZ <= 0.001 || top(b) <= p.y + (b.walkable ? 0.23 : 0.025) || (b.baseY ?? 0) >= p.y + 1.7) continue;
    // Only the end it leads with strikes; a corner of him past its side is brushed off sideways.
    const ahead = Math.sign(p.z - b.z) === way,
      square = Math.abs(p.x - b.x) < b.w / 2 + r.body - 0.1;
    if (track.crushes && ahead && square && speed > r.crushSpeed) return runDown(g, p, b);
    const end = { x: p.x, z: b.z + Math.sign(p.z - b.z || way) * (b.d / 2 + r.body) },
      side = { x: b.x + (p.x < b.x ? -1 : 1) * (b.w / 2 + r.body), z: p.z },
      other = { x: 2 * b.x - side.x, z: p.z };
    const out = (inZ < inX ? [end, side, other] : [side, end, other]).find((q) => !bodyBlocker(q.x, q.z, p.y, 0.4, g.map));
    if (out) Object.assign(p, out);
    // Nowhere to go: between a wagon and a wall.
    else if (track.crushes) return runDown(g, p, b);
  }
}
/** What the death card calls it. */
export const wagonDeath = "Run down by a wagon";
function runDown(g: Game, p: Soldier, b: Box) {
  const cause = { kind: "collapse", weapon: wagonDeath, from: { x: b.x, y: p.y + 1, z: b.z } } as const;
  g.damage(p, 1000, -1, null, cause);
  // Nobody is left bleeding between the rails.
  if (p.hp > 0) g.damage(p, 1000, -1, null, cause);
}

/** The ground a track's wagons are about to sweep, if they are moving or have whistled. */
function sweep(map: MapDefinition, t: Rolling["tracks"][number], tick: number) {
  const at = rollingAt(t.track, tick);
  if (!t.track.crushes || !(at.moving || at.whistled)) return undefined;
  return { at, to: at.bound - t.offset, parts: t.parts, map };
}
/** A bot hears the whistle: off the rails if he is on them, and no crossing in front of a moving wagon. */
export function mindTheWagons(g: Game, p: Soldier, c: Command) {
  if (!g.map.rollingStock || p.mantle || p.downed) return;
  const r = rollingRules;
  for (const t of rollingOf(g.map).tracks) {
    const s = sweep(g.map, t, g.tick);
    if (!s || !s.to) continue;
    for (const { box: b } of s.parts) {
      if ((b.baseY ?? 0) > p.y + 1.7 || top(b) < p.y + 0.23) continue;
      const near = b.w / 2 + r.clear,
        // Between the face that leads and where it will stop.
        face = b.z + (Math.sign(s.to) * b.d) / 2,
        low = Math.min(face, face + s.to) - r.clear,
        high = Math.max(face, face + s.to) + r.clear;
      if (p.z < low || p.z > high) continue;
      const off = p.x - b.x;
      if (Math.abs(off) < near) {
        const way = off < 0 ? -1 : 1,
          open = (k: number) => !bodyBlocker(b.x + k * (near + 0.2), p.z, p.y, 0.4, g.map);
        c.x = open(way) || !open(-way) ? way : -way;
        c.z = 0;
        c.sprint = true;
        c.prone = c.crouch = false;
        return;
      }
      // Standing clear, he waits for it to go by.
      if (Math.abs(off) < near + 0.6 && Math.sign(c.x) === -Math.sign(off) && (s.at.moving || s.at.next < 45)) c.x = 0;
    }
  }
}

/** The strip of ground a track runs over, for the routes to be planned again (src/navigation.ts). */
export function rollingLane(map: MapDefinition, id: string) {
  const t = map.rollingStock && rollingOf(map).tracks.find((q) => q.track.id === id);
  if (!t) return undefined;
  const reach = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const { box: b, z } of t.parts) {
    reach.x0 = Math.min(reach.x0, b.x - b.w / 2);
    reach.x1 = Math.max(reach.x1, b.x + b.w / 2);
    reach.z0 = Math.min(reach.z0, z - b.d / 2 + Math.min(...t.track.stops));
    reach.z1 = Math.max(reach.z1, z + b.d / 2 + Math.max(...t.track.stops));
  }
  return reach;
}
