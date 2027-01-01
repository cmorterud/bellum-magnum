import { dist, groundHeight } from "./map";
import type { Vec } from "./engine/vec";
import type { Game } from "./simulation";
import { isPrisoner } from "./prisoner";
import type { Sector, Soldier } from "./sim-types";
export const dominationRules = {
  captureTicks: 15 * 30,
  radius: 6,
  heightTolerance: 1.1,
  scoreInterval: 3 * 30,
  scoreLimit: 450,
  // A field of this many flags or more plays to `largeScoreLimit`
  // (2026-12-09): at 300, Ypres and Spring Offensive ended in about four and
  // a half minutes, before a fight could reach the flags in either side's
  // rear (bot match analytics, tools/match-analytics.ts). Both went up by half
  // with the nine-minute clock (src/battle-length.ts): bots score 45 to 50 a
  // minute on the small maps and 65 to 95 on the large ones.
  largeFlags: 7,
  largeScoreLimit: 900,
};
export const dominationScoreLimit = (flags: number) =>
  flags >= dominationRules.largeFlags ? dominationRules.largeScoreLimit : dominationRules.scoreLimit;

// A town's great buildings (MapDefinition.buildings `held`): their flag is
// taken and held from any room, stair or gallery.
const heldHalls = new WeakMap<object, NonNullable<Game["map"]["buildings"]>>();
function heldHall(g: Game, s: Vec) {
  const { buildings } = g.map;
  if (!buildings) return undefined;
  let halls = heldHalls.get(buildings);
  if (!halls) heldHalls.set(buildings, (halls = buildings.filter((b) => b.held)));
  return halls.find((b) => Math.abs(s.x - b.x) < b.w / 2 && Math.abs(s.z - b.z) < b.d / 2);
}
// A flag belongs to the trench around it. The nearby bank top or another
// corridor behind solid earth must not capture it through the wall.
export function flagContains(g: Game, p: Vec & { y: number }, s: Vec): boolean {
  const hall = heldHall(g, s);
  if (hall) return Math.abs(p.x - hall.x) < hall.w / 2 && Math.abs(p.z - hall.z) < hall.d / 2 && Math.abs(p.y - hall.baseY - 3) < 4.5;
  if (dist(p, s) > dominationRules.radius + 1e-6) return false;
  // A flag on a deck carries its own height; elsewhere it stands on the ground.
  const y = s.y ?? groundHeight(s.x, s.z, g.map);
  return (
    Math.abs(p.y - y) <= dominationRules.heightTolerance &&
    g.collision.ray({ x: p.x, y: p.y + 0.9, z: p.z }, { x: s.x, y: y + 0.9, z: s.z }) > 0.995
  );
}

export function flagOccupant(g: Game, p: Soldier, s: Sector): boolean {
  return (
    p.hp > 0 &&
    !p.downed &&
    !p.aloft &&
    // Nobody takes a flag in the enemy's coat (src/spy.ts).
    !p.coat &&
    p.tank === undefined &&
    !p.mantle &&
    !p.hop &&
    !p.fall &&
    flagContains(g, p, s) &&
    !isPrisoner(g, p)
  );
}

const floorPost = (p: Soldier, s: Sector): Vec => ({
  x: s.x + ((p.id % 3) - 1) * 0.3,
  z: s.z + ((Math.floor(p.id / 3) % 3) - 1) * 0.8,
});

export function dominationPost(g: Game, p: Soldier, original?: Vec): Vec | undefined {
  if (g.scoring !== "domination") return undefined;
  if (p.forwardPost) {
    const s = g.sectors.filter((s) => s.home !== p.team).sort((a, b) => dist(a, p.forwardPost!) - dist(b, p.forwardPost!))[0];
    if (!s) return p.forwardPost;
    if (s.owner !== p.team || s.contested) return floorPost(p, s);
    const posts = g.map.terrain?.firingPositions?.filter((v) => v.team !== p.team && dist(v, s) <= dominationRules.radius) ?? [];
    return posts[p.id % Math.max(1, posts.length)] ?? floorPost(p, s);
  }
  if (!original || p.weapon === "machineGun" || p.teamIndex % 2) return undefined;
  const threatened = g.sectors.find((s) => s.home === p.team && (s.contested || (s.owner && s.owner !== p.team)) && dist(original, s) < 8);
  return threatened ? floorPost(p, threatened) : undefined;
}
