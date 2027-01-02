// The way to a place on another floor. On Zeppelin and in Fort Vaux a flag
// "3 m away" can be under the floor, with the stair down to it thirty metres
// off. A map with floors lists its stairs (MapDefinition.stairways), and from
// those alone comes how far the walk is and which stair to make for. The page
// asks at every look at the HUD, so no route is searched for here.
import { dist, type V3, type Vec } from "./engine/vec";
import type { MapDefinition } from "./map";

/** One stair: where it is entered on the floor below, and on the floor above. */
export interface Stairway {
  foot: V3;
  head: V3;
  /** The walk up it, where it winds; else straight from one to the other (metres). */
  metres?: number;
}
export interface Way {
  /** The whole walk (metres). */
  metres: number;
  /** The stair to make for first, where the place is on another floor. */
  stair?: V3 & { up: boolean };
}

type Storeyed = Pick<MapDefinition, "stairways" | "moment" | "destruction">;
const widened = new WeakMap<Stairway[], Stairway[]>();
/** Its stairs, and the ways its great moment has opened (src/moments.ts). */
function stairsOf({ stairways, moment, destruction }: Storeyed): Stairway[] | undefined {
  if (!stairways?.length || !moment?.ways || !destruction?.fell?.[moment.id]) return stairways;
  let all = widened.get(stairways);
  if (!all) widened.set(stairways, (all = [...stairways, ...moment.ways]));
  return all;
}
/** From the entrance of a stair to every other, by the shortest way over stairs and floors. */
interface Plan {
  ends: V3[];
  floors: number[];
  metres: number[][];
}
const plans = new WeakMap<Stairway[], Plan>();
// The two ends of stair n are 2n (foot) and 2n + 1 (head).
const across = (i: number) => i ^ 1;

function planOf(stairs: Stairway[]): Plan {
  const known = plans.get(stairs);
  if (known) return known;
  const ends = stairs.flatMap((s) => [s.foot, s.head]),
    floors = [...new Set(ends.map((e) => Math.round(e.y * 10) / 10))];
  const metres = ends.map((a, i) =>
    ends.map((b, j) => {
      if (across(i) === j) return stairs[i >> 1].metres ?? dist(a, b);
      return floorAt(floors, a.y) === floorAt(floors, b.y) ? dist(a, b) : Infinity;
    }),
  );
  for (const k of ends.keys()) for (const row of metres) for (const j of ends.keys()) row[j] = Math.min(row[j], row[k] + metres[k][j]);
  const plan = { ends, floors, metres };
  plans.set(stairs, plan);
  return plan;
}
/** The floor nearest this height: half way down a stair he counts as below. */
const floorAt = (floors: number[], y: number) => floors.reduce((best, f) => (Math.abs(f - y) < Math.abs(best - y) ? f : best));

/** Whether `to` is on a floor over (1) or under (-1) the one `from` is on, or on the same (0). */
export function floorsApart(map: Storeyed, from: { y: number }, to: { y?: number }): -1 | 0 | 1 {
  const stairs = stairsOf(map);
  if (!stairs?.length || to.y === undefined) return 0;
  const { floors } = planOf(stairs);
  return Math.sign(floorAt(floors, to.y) - floorAt(floors, from.y)) as -1 | 0 | 1;
}

/** How far the walk is, and the stair it begins with. Walls on a floor are not counted. */
export function wayTo(map: Storeyed, from: V3, to: Vec & { y?: number }): Way {
  if (!floorsApart(map, from, to)) return { metres: dist(from, to) };
  const { ends, floors, metres } = planOf(stairsOf(map)!),
    here = floorAt(floors, from.y),
    there = floorAt(floors, to.y!);
  let best: Way = { metres: Infinity };
  for (const [i, a] of ends.entries()) {
    if (floorAt(floors, a.y) !== here) continue;
    const other = ends[across(i)];
    for (const [j, b] of ends.entries()) {
      if (floorAt(floors, b.y) !== there) continue;
      const walk = dist(from, a) + metres[i][across(i)] + metres[across(i)][j] + dist(b, to);
      if (walk < best.metres) best = { metres: walk, stair: { ...a, up: other.y > a.y } };
    }
  }
  return Number.isFinite(best.metres) ? best : { metres: dist(from, to) };
}
