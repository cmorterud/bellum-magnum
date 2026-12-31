// Aid posts on the open battlefields: dressing crates under a red cross flag,
// a short run behind each flag being fought over, one for either side. A man
// of that side who stands by his own, and has not been hit for a few seconds,
// is patched up to full health. They move on as the front does.
//
// Where they stand is worked out once from the map as it was drawn, before any
// shell has dug it, so the room and every client agree without a word sent.
// They are scenery and take no part in cover, movement or the bots' orders.
import { advanceBandageBags } from "./bandage-bag";
import type { Vec } from "./engine/vec";
import { beyondPlayArea, blocked, dist, groundHeight, inWire, offLand, type MapDefinition } from "./map";
import { mapTraits } from "./map-traits";
import { flagPhase, objectiveOpen, phaseSpawn } from "./offensive";
import type { Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";
import { soldierHealth } from "./weapon-stats";
import { waterDepth } from "./weather";

export const aidPostRules = {
  // How far behind its flag a post stands, and never more than this share of
  // the way back to where the side deploys.
  behind: 28,
  share: 0.7,
  // It may shift this far for level ground and shelter.
  search: 10,
  // Two of a side's posts nearer than this are one.
  apart: 22,
  // A man this near is looked after: a point of health every `healTicks`
  // (0 to 100 in 20 s) once he has gone `quietTicks` without a hit.
  reach: 4,
  healTicks: 6,
  quietTicks: 3 * 30,
  // Below this the HUD points a hurt man to the nearest one, within `shown`.
  below: 70,
  shown: 90,
};

export interface AidPost extends Vec {
  team: Team;
  /** The flag it serves, by index. */
  flag: number;
}

/** The best ground within reach: level, clear, and below its surroundings if it can be. */
export function settle(map: MapDefinition, want: Vec): Vec | undefined {
  let best: (Vec & { score: number }) | undefined;
  const r = aidPostRules.search;
  for (let dx = -r; dx <= r; dx += 2)
    for (let dz = -r; dz <= r; dz += 2) {
      const off = Math.hypot(dx, dz);
      if (off > r) continue;
      const at = { x: want.x + dx, z: want.z + dz };
      if (beyondPlayArea(at.x, at.z, map) > -2 || offLand(at.x, at.z, 2, map) || inWire(at.x, at.z, map)) continue;
      const y = groundHeight(at.x, at.z, map);
      let rough = 0,
        shelter = 0;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        rough = Math.max(rough, Math.abs(groundHeight(at.x + Math.sin(a) * 0.7, at.z + Math.cos(a) * 0.7, map) - y));
        shelter += Math.max(0, Math.min(1.5, groundHeight(at.x + Math.sin(a) * 3, at.z + Math.cos(a) * 3, map) - y)) / 4;
      }
      if (rough > 0.3 || waterDepth(at, map, 1) > 0.05) continue;
      const score = shelter * 8 - off * 0.5 - rough * 4;
      // Room to stand is asked last: that goes over every box of the map.
      if ((!best || score > best.score) && !blocked(at.x, at.z, 0.9, map)) best = { ...at, score };
    }
  return best && { x: best.x, z: best.z };
}

/** Every post of a battle, for all its phases. Empty where a battle has none. */
export function layAidPosts(g: Pick<Game, "map" | "sectors" | "offensive" | "scoring">): AidPost[] {
  const { map, offensive } = g,
    posts: AidPost[] = [];
  if (!mapTraits(map).front || map.sky || map.fort || map.hold || map.mission || g.scoring === "ctf") return posts;
  for (const team of ["blue", "red"] as const) {
    // With no phases, one a side: behind the flag nearest its own spawn.
    const flags = offensive
      ? g.sectors.map((_, i) => i)
      : [g.sectors.reduce((a, s, i) => (dist(s, map.spawn[team]) < dist(g.sectors[a], map.spawn[team]) ? i : a), 0)];
    for (const flag of flags) {
      const s = g.sectors[flag];
      if (!s) continue;
      const phase = offensive ? flagPhase(offensive, flag) : 0;
      if (phase < 0) continue;
      const home = phaseSpawn(map, phase, team),
        gap = Math.abs(home.x - s.x),
        x = s.x + Math.sign(home.x - s.x) * Math.min(aidPostRules.behind, gap * aidPostRules.share);
      const at = settle(map, { x, z: s.z });
      if (at) posts.push({ ...at, team, flag });
    }
  }
  return posts;
}

/** The posts in use now: those of the flags that can change hands. */
export function aidPostsOpen(g: Pick<Game, "aidPosts" | "offensive" | "sectors">): AidPost[] {
  const open: AidPost[] = [];
  for (const post of g.aidPosts)
    if (objectiveOpen(g, post.flag) && !open.some((o) => o.team === post.team && dist(o, post) < aidPostRules.apart)) open.push(post);
  return open;
}

const fit = (p: Soldier) => p.hp > 0 && !p.downed && p.tank === undefined && !p.mantle;

/** The post he is standing by, if it is his side's. */
export const aidPostAt = (posts: readonly AidPost[], p: Soldier) =>
  fit(p) ? posts.find((post) => post.team === p.team && dist(post, p) <= aidPostRules.reach) : undefined;

/** Where a hurt man should make for: the nearest of his side's, if one is near enough to be worth it. */
export function aidPostFor(posts: readonly AidPost[], p: Soldier): AidPost | undefined {
  if (!fit(p) || p.hp >= aidPostRules.below) return undefined;
  let best: AidPost | undefined;
  for (const post of posts)
    if (post.team === p.team && dist(post, p) <= aidPostRules.shown && (!best || dist(post, p) < dist(best, p))) best = post;
  return best;
}

/** Once a tick: the posts, and the bags medics have put down. */
export function advanceAidPosts(g: Game) {
  advanceBandageBags(g);
  if (!g.aidPosts.length || g.tick % aidPostRules.healTicks) return;
  const posts = aidPostsOpen(g);
  for (const p of g.players) {
    if (p.hp >= soldierHealth || !aidPostAt(posts, p)) continue;
    if (g.tick - (p.recentDamage?.at(-1)?.tick ?? -Infinity) < aidPostRules.quietTicks) continue;
    p.hp = Math.min(soldierHealth, p.hp + 1);
    if (p.hp === soldierHealth) {
      p.woundMarks = [];
      g.emit({ type: "dressed", actor: p.id });
    }
  }
}
