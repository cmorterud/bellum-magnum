// The clouds of a Dawn Patrol morning: where each stands, the same for the
// picture and for the rules, since a machine inside one can't be seen.
import type { V3 } from "../engine/vec";
import { scatter } from "./land";

/** The weather of a flight: a clear morning, broken cloud, or low cloud and haze. */
export type Sky = 0 | 1 | 2;
export interface Cloud extends V3 {
  size: number;
  seed: number;
}
const made: Partial<Record<Sky, readonly Cloud[]>> = {};
/** Heaps of morning cloud to dodge among, over the lines and the way there. */
export const cloudsOf = (sky: Sky) => (made[sky] ??= heap(sky));
function heap(sky: Sky): Cloud[] {
  const r = scatter(88 + sky * 7);
  return Array.from({ length: [18, 46, 54][sky] }, (_, i) => ({
    x: (r() - 0.5) * 5600,
    y: [520, 390, 330][sky] + r() * [160, 270, 190][sky],
    z: (r() - 0.5) * 4200,
    size: (70 + r() * 110) * [0.8, 1, 1.15][sky],
    seed: 1 + i * 31,
  }));
}
/** How deep in a cloud a place is: 0 outside, 1 in the middle of one. */
export function cloudDepth(sky: Sky, at: V3) {
  let most = 0;
  for (const c of cloudsOf(sky)) {
    const x = (at.x - c.x) / (c.size * 1.15);
    if (x > 1 || x < -1) continue;
    const y = (at.y - c.y - c.size * 0.12) / (c.size * 0.52),
      z = (at.z - c.z) / (c.size * 0.95);
    most = Math.max(most, 1 - Math.hypot(x, y, z));
  }
  return most;
}
/** Nobody outside sees a machine this far in. */
export const inCloud = (sky: Sky, at: V3) => cloudDepth(sky, at) > 0.12;
/** The nearest cloud's middle, to run for. */
export const nearestCloud = (sky: Sky, at: V3): Cloud =>
  cloudsOf(sky).reduce((a, b) => (Math.hypot(b.x - at.x, b.y - at.y, b.z - at.z) < Math.hypot(a.x - at.x, a.y - at.y, a.z - at.z) ? b : a));
