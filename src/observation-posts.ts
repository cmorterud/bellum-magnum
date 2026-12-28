// Observation posts: the high spots behind each side's line from which its
// observers watch the enemy ground (artillery plan idea 5). Found from map
// data alone, so every front with artillery has them and the bot AI stays
// map-agnostic: on the side's own half, a stretch short of the middle, the
// highest open ground, a couple of posts spread along the line. A map can
// name its own (MapDefinition.observationPosts).
//
// From a post the field glasses see farther (opRules.spotRange) and the
// battery lays tighter on what he marks (opRules.radius). The price: the
// observer at work is a mark. His glasses throw a glint the enemy sees, and
// enemy spotters may call fire on a man watching from a post.
import { groundHeight, offLand, playArea, type Box, type MapDefinition } from "./map";
import { dist, type Vec } from "./engine/vec";
import type { Soldier, Team } from "./sim-types";

export type ObservationPost = Vec & { team: Team; name: string };

export const opRules = {
  // Standing this close to a post's mark counts as being at it.
  reach: 3,
  // How far the glasses reach from a post (300 m elsewhere).
  spotRange: 420,
  // The circle his shells land in (artilleryRules.scatterRadius elsewhere).
  radius: 11,
  // A bot spotter at a post reaches this far (70 m elsewhere).
  botReach: 90,
  // Posts a side gets, and how far apart they stand.
  perSide: 2,
  spacing: 40,
  // Where along the line from a side's spawn to the enemy's they are looked
  // for (share of that distance), and how close to the map's long edges.
  from: 0.18,
  to: 0.4,
  edge: 10,
  // On a front with trench lines, no farther forward than this behind the
  // side's own front line (the post watches over it, not from no man's land).
  behindFront: 4,
  // Clear of buildings and walls by this much.
  clearance: 1.5,
};

const found = new WeakMap<MapDefinition, Map<string, ObservationPost[]>>();

// Whether a spot is clear of everything tall. The boxes are sorted into squares
// first: a town has thousands, and asking each for every spot took 40 ms on Mons.
function clearOf(map: MapDefinition, clearance: number) {
  const size = 8,
    squares = new Map<string, Box[]>();
  const square = (v: number) => Math.floor(v / size);
  for (const b of map.boxes) {
    if (!(b.h > 0.9)) continue;
    const w = b.w / 2 + clearance,
      d = b.d / 2 + clearance;
    for (let i = square(b.x - w); i <= square(b.x + w); i++)
      for (let j = square(b.z - d); j <= square(b.z + d); j++) {
        const key = `${i},${j}`,
          held = squares.get(key);
        if (held) held.push(b);
        else squares.set(key, [b]);
      }
  }
  return (x: number, z: number) =>
    !squares
      .get(`${square(x)},${square(z)}`)
      ?.some((b) => Math.abs(x - b.x) < b.w / 2 + clearance && Math.abs(z - b.z) < b.d / 2 + clearance);
}

// A side's posts while it deploys at `spawn` (attack and defend moves the
// spawns as phases fall: the posts move up with them).
export function observationPosts(map: MapDefinition, team: Team, spawn: Vec, enemy: Vec): ObservationPost[] {
  if (map.artillery === false) return [];
  const named = map.observationPosts?.filter((o) => o.team === team);
  if (named?.length) return named.map((o, i) => ({ ...o, name: o.name ?? `OP ${i + 1}` }));
  let cache = found.get(map);
  if (!cache) found.set(map, (cache = new Map()));
  const key = `${team}:${spawn.x},${spawn.z}:${enemy.x},${enemy.z}`;
  const known = cache.get(key);
  if (known) return known;
  const R = opRules,
    area = playArea(map);
  const length = dist(spawn, enemy) || 1;
  const u = { x: (enemy.x - spawn.x) / length, z: (enemy.z - spawn.z) / length },
    v = { x: -u.z, z: u.x };
  const inside = (x: number, z: number) => Math.abs(x) <= area.width / 2 - R.edge && Math.abs(z) <= area.depth / 2 - R.edge;
  const clear = clearOf(map, R.clearance);
  // Along the line from the spawn, where the side's own front trench runs.
  const front = (map.terrain?.trenchLines ?? []).filter((l) => l.team === team && l.role === "front").flatMap((l) => l.sections);
  const frontAlong = front.length
    ? front.reduce((t, q) => t + ((q.x - spawn.x) * u.x + (q.z - spawn.z) * u.z) * q.length, 0) / front.reduce((t, q) => t + q.length, 0)
    : Infinity;
  const across = Math.max(area.width, area.depth);
  const gather = (from: number, to: number, ahead: number) => {
    const out: { x: number; z: number; score: number }[] = [];
    for (let t = from; t <= to + 1e-9; t += 0.03)
      for (let s = -across / 2; s <= across / 2; s += 4) {
        const x = spawn.x + u.x * length * t + v.x * s,
          z = spawn.z + u.z * length * t + v.z * s;
        if (length * t > ahead) continue;
        if (!inside(x, z) || offLand(x, z, 3, map) || !clear(x, z)) continue;
        // High ground first; nearer the line breaks a tie.
        out.push({ x, z, score: groundHeight(x, z, map) + t * 0.5 });
      }
    return out;
  };
  // A side deploying right behind its front line (a defender's spawn) looks
  // between the two; failing that, anywhere short of the middle.
  let candidates = gather(R.from, R.to, frontAlong - R.behindFront);
  if (candidates.length < R.perSide) candidates = gather(0.02, R.to, frontAlong - R.behindFront);
  if (candidates.length < R.perSide) candidates = gather(R.from, R.to, Infinity);
  candidates.sort((a, b) => b.score - a.score);
  const posts: ObservationPost[] = [];
  for (const c of candidates) {
    if (posts.some((o) => dist(o, c) < R.spacing)) continue;
    posts.push({ x: Math.round(c.x * 2) / 2, z: Math.round(c.z * 2) / 2, team, name: `OP ${posts.length + 1}` });
    if (posts.length >= R.perSide) break;
  }
  // Named along the line from one end, so OP 1 is always the same end.
  posts.sort((a, b) => a.x * v.x + a.z * v.z - (b.x * v.x + b.z * v.z));
  posts.forEach((o, i) => (o.name = `OP ${i + 1}`));
  cache.set(key, posts);
  return posts;
}

// The post a soldier stands at, if any: on his feet (or crouched), not in a
// tank or on a gun.
export function postAt(posts: readonly ObservationPost[], p: Pick<Soldier, "x" | "z" | "team" | "hp" | "tank" | "mountedGun" | "downed">) {
  if (p.hp <= 0 || p.downed || p.tank !== undefined || p.mountedGun !== undefined) return undefined;
  return posts.find((o) => o.team === p.team && dist(o, p) <= opRules.reach);
}
