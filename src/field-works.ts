// Sandbags and wire laid down mid-battle: where they may stand and how they go
// up. Hold the Line builds with these between waves (src/hold-works.ts), and an
// engineer in any battle (src/engineer-works.ts). Both break as the map's own do.
import { addDestructible, layWire, type CoverShape, type DestructionChange } from "./destruction";
import { bodyBlocker, dist, groundHeight, type Box, type WireSegment } from "./map";
import type { V3 } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

export const siteRules = {
  // How far off a player can build, and how near his own feet.
  reach: 7,
  near: 1.6,
  // A wall of sandbags: along it, through it, and low enough to fire over
  // crouched. It takes about four rifle grenades or one shell.
  wall: { length: 3, thickness: 0.6, height: 0.95, hp: 260 },
  // A length of wire: through it, and along it.
  wire: { w: 3, d: 4 },
  // The ground under it may rise or fall this much; bags are packed up to level.
  slope: 0.9,
};

export interface Site extends V3 {
  w: number;
  d: number;
  packed?: number;
}

/** Whether a man facing this way faces along z, so that what he puts up runs along x. */
export const facesZ = (yaw: number) => Math.round(yaw / (Math.PI / 2)) % 2 === 0;

/** Too far from him, or off the field. */
export function outOfReach(g: Pick<Game, "map">, p: Soldier, at: V3): string | undefined {
  if (dist(p, at) > siteRules.reach + 0.5) return "Too far off";
  if (Math.abs(at.y - p.y) > 2.2) return "Out of reach";
  if (Math.abs(at.x) > g.map.width / 2 - 6 || Math.abs(at.z) > g.map.depth / 2 - 6) return "Outside the lines";
}

/** Whether wire stands on this ground already. */
export const wiredAlready = (g: Pick<Game, "map">, { x, z, w, d }: Site) =>
  !!g.map.wireBelts?.some(
    (b) => !g.map.destruction?.wire?.[b.id] && Math.abs(b.x - x) < (b.w + w) / 2 - 0.4 && Math.abs(b.z - z) < (b.d + d) / 2 - 0.4,
  );

/**
 * Why cover can't stand here. Settles the site on its ground as it looks. `inset`: how far inside its
 * ends to look for something in the way, and `ignore` what never is.
 */
export function coverTrouble(g: Pick<Game, "map" | "players">, site: Site, inset = 0.1, ignore?: ReadonlySet<unknown>): string | undefined {
  const { x, y, z, w, d } = site;
  // Nobody is walled in: clear of every man.
  if (g.players.some((q) => q.hp > 0 && Math.abs(q.x - x) < w / 2 + 0.45 && Math.abs(q.z - z) < d / 2 + 0.45 && Math.abs(q.y - y) < 1.5))
    return "A man is in the way";
  const spots = [-1, 0, 1].flatMap((a) =>
    [-1, 1].map((b) => ({ x: x + (w > d ? a : b) * (w / 2 - inset), z: z + (w > d ? b : a) * (d / 2 - inset) })),
  );
  const heights = spots.map((q) => groundHeight(q.x, q.z, g.map)),
    low = Math.min(...heights),
    high = Math.max(...heights);
  if (high - low > siteRules.slope || Math.abs(heights[0] - y) > 0.9) return "Find level ground";
  site.y = low - 0.02;
  site.packed = (high - low) * 0.7;
  if (spots.some((q) => bodyBlocker(q.x, q.z, y, 0.12, g.map, 0.8, ignore))) return "Something is in the way";
}

const change = (g: Game, at: V3): DestructionChange => ({
  revision: ++g.map.destruction!.revision,
  kind: "work",
  at: { x: at.x, y: at.y, z: at.z },
  crater: null,
  terrain: [],
  objects: [],
  patches: [],
});

/** Sets a piece of cover down for everybody. */
export function putCover(g: Game, by: number, at: V3, box: Box & { id: string }, maxHp: number) {
  addDestructible(g.map.destruction!, { id: box.id, original: { ...box }, hp: maxHp, maxHp, stage: 0, lining: false });
  g.map.boxes.push({ ...box });
  const { id, kind, x, z, w, d, h, baseY } = box,
    shape: CoverShape = { id, kind, x, z, w, d, h, baseY, maxHp };
  g.applyDestruction(by, { ...change(g, at), objects: [{ id, hp: maxHp, stage: 0 }], shapes: [shape] });
}

export const sandbagWall = (id: string, { x, y, z, w, d, packed = 0 }: Site): Box & { id: string } => ({
  id,
  kind: "sandbag",
  x,
  z,
  w,
  d,
  h: siteRules.wall.height + packed,
  baseY: y,
});

/** Lays a length of wire for everybody. */
export function putWire(g: Game, by: number, at: V3, laid: WireSegment) {
  layWire(g.map, [laid]);
  g.applyDestruction(by, { ...change(g, at), geometry: false, laid: [laid] });
}
