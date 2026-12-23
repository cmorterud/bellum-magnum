import { blocked, dist, groundHeight } from "./map";
import { angleDelta } from "./awareness";
import type { Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import { laneOf, lostFlag } from "./offensive-lanes";
import { villageReplanRules, type VillagePlan } from "./village-tactics";
import { buildingUnsafe } from "./squads";
import { searchWork } from "./engine/nav/search";

// The ambush and the fall back (OffensivePlan.ambush): when a lane's flag has
// fallen, one in three of that lane's defenders waits at a window or
// behind a corner on the way to it, lets the attackers come close before he fires, and slips away
// to the flag once he has given himself away. It ends by itself when the
// fallen flag locks.
export const ambushRules = {
  // One defender in `every`, the one at `slot`: not the garrison's man.
  every: 3,
  slot: 2,
  // A place this far from the fallen flag, and one the man can be at in time.
  near: 10,
  far: 60,
  walk: 75,
  // Corners are looked for this often along the way, and this far to its sides.
  step: 6,
  sides: [-14, -10, -6, 6, 10, 14],
  // The way by it may be this much longer than straight to the next flag.
  detour: 1.35,
  // He fires at men nearer than this, or once he is shot at.
  spring: 22,
  startled: 0.2,
  // How long he fights from the window after his first shot.
  fightTicks: 8 * 30,
};

interface Ambush {
  flag: number;
  sprungAt?: number;
  over?: true;
}
const waiting = new WeakMap<Soldier, Ambush>();
export const ambushing = (p: Soldier) => {
  const a = waiting.get(p);
  return !!a && !a.over;
};

interface Post extends Vec {
  y?: number;
  // The yaw he watches the way along, and the building whose window it is.
  yaw: number;
  building?: string;
}
// Places to wait by the way from a fallen flag to the next: windows that look
// down it, and corners a man comes round before he sees who stands there.
export function ambushPosts(g: Pick<Game, "map" | "collision">, from: Vec, to: Vec): Post[] {
  const R = ambushRules,
    { map } = g,
    length = dist(from, to),
    along = { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
  const found: Post[] = [];
  for (const b of map.buildings ?? [])
    for (const w of b.kit?.windows ?? []) {
      const d = dist(w, from);
      if (d < R.near || d > R.far || d + dist(w, to) > length * R.detour) continue;
      if (Math.abs(angleDelta(w.yaw, Math.atan2(from.x - w.x, w.z - from.z))) > 1.1) continue;
      found.push({ x: w.x, z: w.z, ...(w.y === undefined ? {} : { y: w.y }), yaw: w.yaw, building: b.id });
    }
  const eye = (p: Vec) => ({ x: p.x, y: groundHeight(p.x, p.z, map) + 1.5, z: p.z });
  for (let s: number = R.near + R.step; s < Math.min(R.far, length - R.near); s += R.step)
    for (const side of R.sides) {
      const at = { x: from.x + along.x * s - along.z * side, z: from.z + along.z * s + along.x * side };
      if (blocked(at.x, at.z, 0.7, map)) continue;
      const way = { x: from.x + along.x * (s - R.step), z: from.z + along.z * (s - R.step) };
      if (g.collision.ray(eye(at), eye(from)) > 0.98 || g.collision.ray(eye(at), eye(way)) < 0.98) continue;
      found.push({ ...at, yaw: Math.atan2(way.x - at.x, at.z - way.z) });
    }
  return found;
}
// Found once a match for each flag that falls.
const known = new WeakMap<Game, Map<number, Post[]>>();
function postsPast(g: Game, lost: number, next: number) {
  let all = known.get(g);
  if (!all) known.set(g, (all = new Map()));
  let posts = all.get(lost);
  if (!posts) all.set(lost, (posts = ambushPosts(g, g.sectors[lost], g.sectors[next])));
  return posts;
}

// Sends a defender to his place and keeps him there. True while he is on the job.
export function planAmbush(g: Game, p: Soldier, route: (a: Vec, b: Vec) => Vec[]): boolean {
  const o = g.offensive,
    lane = g.map.offensive?.ambush && o?.lanes && p.team !== o.attacker ? o.lanes[laneOf(o.lanes, p.objective)] : undefined,
    next = lane?.flags[lane.at],
    lost = lane && lostFlag(lane);
  let a = waiting.get(p);
  if (lost === undefined || next === undefined || p.teamIndex % ambushRules.every !== ambushRules.slot) {
    if (a && !a.over) leave(p, a);
    waiting.delete(p);
    return false;
  }
  if (a?.flag === lost) {
    if (a.over) return false;
    if (p.lastShotAt > (p.villagePlan?.madeAt ?? 0)) a.sprungAt ??= p.lastShotAt;
    if (
      !p.villagePlan ||
      (a.sprungAt !== undefined && g.tick - a.sprungAt > ambushRules.fightTicks) ||
      buildingUnsafe(g, p.villagePlan.building)
    ) {
      leave(p, a);
      return false;
    }
    if (!p.path.length && dist(p, p.villagePlan.goal) > 1.2) p.path = route(p, p.villagePlan.goal);
    return true;
  }
  // Route searches are shared out like any other new post's (src/village-tactics.ts).
  const spent = g.scheduler.used(g.tick, "villageReplan");
  if (spent >= villageReplanRules.nodesPerTick) return false;
  waiting.set(p, (a = { flag: lost }));
  const taken = g.players.filter((q) => q !== p && q.hp > 0 && q.team === p.team && q.villagePlan);
  const post = postsPast(g, lost, next)
    .filter((w) => dist(w, p) < ambushRules.walk && !buildingUnsafe(g, w.building) && !taken.some((q) => dist(q.villagePlan!.goal, w) < 2))
    .sort((q, r) => dist(q, p) - dist(r, p))[0];
  const before = searchWork.expanded,
    path = post ? route(p, post) : [];
  g.scheduler.charge(g.tick, "villageReplan", searchWork.expanded - before);
  if (!post || !path.length) {
    a.over = true;
    return false;
  }
  p.path = path;
  p.villagePlan = {
    objective: p.objective,
    goal: { x: post.x, z: post.z, ...(post.y === undefined ? {} : { y: post.y }) },
    approach: null,
    capture: false,
    cover: 1,
    until: Infinity,
    revision: g.map.destruction!.revision,
    progress: { x: p.x, z: p.z },
    progressAt: g.tick,
    madeAt: g.tick,
    ...(post.building ? { window: post.yaw, building: post.building } : {}),
  } satisfies VillagePlan;
  return true;
}
function leave(p: Soldier, a: Ambush) {
  a.over = true;
  p.villagePlan = null;
  p.path = [];
}

// Whether he lets a man at this distance go by for now.
export function holdsFire(p: Soldier, distance: number): boolean {
  const a = waiting.get(p);
  return !!a && !a.over && a.sprungAt === undefined && distance > ambushRules.spring && p.suppression < ambushRules.startled;
}
