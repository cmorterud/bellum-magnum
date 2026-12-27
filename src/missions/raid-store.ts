// The shell store of Lights Out: two stacks of trench-mortar bombs in two bays
// of the German front trench, north of the way in. The fuses of both have to
// burn at once, or the first to go only buries the other, so it is a job for
// two men, or for one who runs. What goes up is as big as the mine under Ypres
// and is one, to the rest of the game (src/mine.ts): it leaves the same crater,
// where the trench and the wire were. Every guard who has heard nothing else
// comes to look, the officer and his sleepers too, and the way home lies open.
import { dist, groundHeight } from "../map";
import { mineLethal, mineRules } from "../mine";
import { pathfind } from "../navigation";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { apart, enemies } from "./crew";
import { gapers, room, stacks, steps, store } from "./raid-ground";
import type { MissionGoal, MissionState, Post } from "./types";
import { watching } from "./watch";

export const storeRules = {
  // A fuse takes this long to light, and burns alone this long before it goes out.
  lightTicks: 60,
  alone: 9 * 30,
  // How long the spark takes along the match, to look at.
  burn: 26 * 30,
  // So many of the guards run to the edge of it to look, this long, and no man comes to help in that time.
  gape: 9,
  gapes: 50 * 30,
  each: 4,
  // The marks of jobs nobody has to do show from this near.
  near: 62,
};
const fuses = stacks.map((_, i) => `fuse${i + 1}`);
export const isFuse = (q: Pick<MissionGoal, "id">) => fuses.includes(q.id);

export const storeGoals = (g: Game): MissionGoal[] =>
  stacks.map((s, i) => ({
    id: fuses[i],
    label: `Shell store ${"AB"[i]}`,
    verb: "LIGHT THE FUSE",
    mark: "LIGHT",
    said: "ONE FUSE BURNS · LIGHT THE OTHER",
    x: s.fuse.x,
    y: groundHeight(s.fuse.x, s.fuse.z, g.map),
    z: s.fuse.z,
    reach: 1.8,
    ticks: storeRules.lightTicks,
    progress: 0,
    open: true,
    done: false,
    near: storeRules.near,
  }));

/** The fuse that burns by itself now, and how many ticks it has left; none once both do. */
export function loneFuse(g: Pick<Game, "mission" | "tick">): { id: string; left: number } | undefined {
  const m = g.mission!;
  if (m.tally.boom !== undefined) return undefined;
  const id = fuses.find((f) => m.tally[f] !== undefined);
  return id ? { id, left: m.tally[id] + storeRules.alone - g.tick } : undefined;
}
/** The store is gone, and since when, in ticks; nothing before it. */
export const blownFor = (g: Pick<Game, "mission" | "tick">) => {
  const at = g.mission!.tally.boom;
  return at !== undefined && g.tick >= at ? g.tick - at : undefined;
};

/** A man has lit one of them. */
export function litFuse(g: Game, m: MissionState, q: MissionGoal) {
  m.tally[q.id] = g.tick;
  if (!fuses.every((f) => m.tally[f] !== undefined)) return;
  q.said = "BOTH FUSES BURN · GET CLEAR";
  // The warning goes out on the next tick, as for any mine.
  m.tally.boom = g.tick + mineRules.warning + 1;
  g.mine = { x: store.x, z: store.z, at: m.tally.boom, opened: 0 };
}

/** Once a tick. Says whether it has gone up on this one. */
export function tendStore(g: Game, m: MissionState): boolean {
  if (m.tally.boom === undefined) {
    const lone = loneFuse(g);
    if (lone && lone.left <= 0) {
      const q = m.goals.find((o) => o.id === lone.id)!;
      q.done = false;
      q.progress = 0;
      delete m.tally[lone.id];
      g.emit({ type: "mission", phase: "fuse", actor: 0 });
    }
    return false;
  }
  if (g.tick < m.tally.boom) return false;
  const since = g.tick - m.tally.boom;
  // One man at a time: each looks for a way over ground that is still changing.
  if (since % storeRules.each === 0 && since < storeRules.gape * storeRules.each) sendGaper(g, m, since / storeRules.each);
  for (const p of enemies(g)) {
    const s = watching(m, p);
    if (!s?.gapes) continue;
    // On to the next leg of his way there.
    if (s.gapes.next.length && dist(p, s.route[0]) < 1) {
      Object.assign(s, { route: [s.gapes.next.shift()!], at: 0, wait: 0 });
      delete s.way;
      delete s.arrived;
    }
    if (g.tick >= s.gapes.until) {
      Object.assign(s, { route: s.gapes.back, at: 0, wait: g.tick + ((p.id * 31) % 60) });
      delete s.gapes;
      delete s.way;
      delete s.arrived;
    }
  }
  return since === 0;
}

/** The way up out of the dugout, off the bunks and clear of the frame of the door. */
const way = (g: Game, p: Soldier): Post[] =>
  [
    { x: Math.min(p.x, 84.6), z: -28.4 },
    { x: room.x0 + 0.8, z: (steps.z0 + steps.z1) / 2 },
    { x: steps.x0 - 1, z: (steps.z0 + steps.z1) / 2 },
  ].map((o) => ({ ...o, y: groundHeight(o.x, o.z, g.map), yaw: -Math.PI / 2 }));

/** Whoever doesn't know yet that a raid is on runs to see what blew up, those in the dugout first of all. */
function sendGaper(g: Game, m: MissionState, i: number) {
  const at = { x: store.x, y: 1, z: store.z },
    below = (p: Soldier) => p.x > room.x0 && p.z > room.z0 && p.z < room.z1;
  const p = enemies(g)
    .filter((o) => o.hp > 0 && watching(m, o) && watching(m, o)!.sureAt === undefined && !watching(m, o)!.gapes)
    .sort((a, b) => Number(below(b)) - Number(below(a)) || apart(a, at) - apart(b, at))[0];
  if (p) {
    const s = watching(m, p)!;
    const spots = [...gapers.slice(i % gapers.length), ...gapers.slice(0, i % gapers.length)].map(
      (o): Post => ({ x: o.x, z: o.z, y: groundHeight(o.x, o.z, g.map), yaw: Math.atan2(store.x - o.x, o.z - store.z) }),
    );
    const out = below(p) ? way(g, p) : [];
    // Two tries each: a look for a way is dear. A man up in the field has none by the trenches, and looks from where he is.
    const to = spots.slice(0, 2).find((o) => pathfind(out.at(-1) ?? p, o, g.map, true).length) ?? {
      ...{ x: p.x, y: p.y, z: p.z },
      yaw: Math.atan2(store.x - p.x, p.z - store.z),
    };
    delete s.asleep;
    delete s.file;
    // His old beat may lie in the crater now; then he stays where he looked from.
    const back = s.route.filter((o) => Math.hypot(o.x - store.x, o.z - store.z) > mineLethal(g.map) + 8);
    s.gapes = { until: g.tick + storeRules.gapes + ((p.id * 53) % 240), back: back.length ? back : [to], next: [...out, to] };
    Object.assign(s, { route: [s.gapes.next.shift()!], at: 0, wait: g.tick + 20, doubt: 0 });
    delete s.way;
    delete s.arrived;
  }
}
