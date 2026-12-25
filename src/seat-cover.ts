// Cover on uneven ground. A map places each box on the ground under its
// middle, so on a slope or a trench lip one end hung in the air, and a roof
// laid at a set height missed the walls that carry it by as much as the ground
// fell between them. Run once a map's ground is final: what stands on the
// ground is built down to the lowest ground under it (its top stays, so it
// covers as much as before), then what is carried meets what carries it.
import { groundHeight, type Box, type MapDefinition } from "./map";

export const seatRules = {
  // How deep a foot is set into the lowest ground under it.
  sunk: 0.03,
  // Set this far off the ground under its middle, a box was not placed on it.
  placed: 0.3,
  // Stores and carts have a shape of their own: they sink this much at most.
  sink: 0.2,
  // A gap between a carried piece and its support, at most this, is closed.
  gap: 0.8,
};

const standing: ReadonlySet<Box["kind"]> = new Set(["sandbag", "wood", "masonry", "concrete", "log"]);

/** Whether the box was set on the ground as loose cover, not as part of a house or carried by something. */
export function standsOnGround(map: MapDefinition, b: Box) {
  return (
    standing.has(b.kind) &&
    !b.architecture &&
    !b.founded &&
    !b.walkable &&
    // A fallen log lies as it fell.
    !(b.kind === "log" && b.h < 0.9) &&
    !b.supports &&
    Math.abs((b.baseY ?? 0) - groundHeight(b.x, b.z, map)) <= seatRules.placed
  );
}

/** The lowest ground under a box, looked at every half metre or closer. */
export function lowestUnder(map: MapDefinition, b: Pick<Box, "x" | "z" | "w" | "d">) {
  const nx = Math.max(1, Math.ceil(b.w / 0.5)),
    nz = Math.max(1, Math.ceil(b.d / 0.5));
  let low = Infinity;
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++) low = Math.min(low, groundHeight(b.x + (i / nx - 0.5) * b.w, b.z + (j / nz - 0.5) * b.d, map));
  return low;
}

export function seatCover(map: MapDefinition, boxes: Box[] = map.boxes) {
  for (const b of boxes) {
    if (!standsOnGround(map, b)) continue;
    const base = b.baseY ?? 0,
      drop = base - (lowestUnder(map, b) - seatRules.sunk);
    if (drop <= 0.01) continue;
    if (b.farmProp) b.baseY = base - Math.min(drop, seatRules.sink);
    else {
      b.baseY = base - drop;
      b.h += drop;
    }
  }
  const byId = new Map(boxes.map((b) => [b.id, b]));
  for (const b of boxes) {
    if (!b.supports || b.architecture || b.founded) continue;
    const under = b.supports.flatMap((id) => {
      const s = byId.get(id);
      return s && !s.architecture && !s.founded ? [s] : [];
    });
    const top = (s: Box) => (s.baseY ?? 0) + s.h,
      highest = Math.max(...under.map(top)),
      gap = (b.baseY ?? 0) - highest;
    if (gap > 0 && gap <= seatRules.gap) b.baseY = highest;
    for (const s of under) {
      const short = (b.baseY ?? 0) - top(s);
      if (short > 0 && short <= seatRules.gap) s.h += short;
    }
  }
}
