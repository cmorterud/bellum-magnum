// Slung under the Zeppelin: the control car below the bow and an engine car
// below the stern, each side's home flag, and an open catwalk between them
// along the underside of the hull, past the bomb doors. Each car has a stair
// from the keel by its own side's spawn, and each half of the catwalk a stair
// from an engine car amidships. src/zeppelin-map.ts builds the rest of the
// ship and hands this its box makers.
import type { Vec } from "./engine/vec";
import type { Box } from "./map";
import type { Rect, Volume } from "./zeppelin-map";

/** How far the catwalk and the control car's floor hang below the keel: two flights of stairs. */
export const undersideLevel = -5.1;
const low = undersideLevel;

const catwalk: Rect = { x0: -13.8, x1: 48.5, z0: -0.1, z1: 1.8 };
// Its after end keeps to the other side of the hull, clear of that end's stair.
const afterWalk: Rect = { x0: -48.5, x1: -16, z0: -1.8, z1: 0.1 };
// From the foot of each engine car's stair in under the hull.
const crossings: Rect[] = [
  { x0: -16, x1: -13.8, z0: -1.8, z1: 10.1 },
  { x0: 44, x1: 46.2, z0: 1.8, z1: 10.1 },
];
export const controlCar: Rect = { x0: 48.5, x1: 56.2, z0: -2.2, z1: 2.2 };
// Stairs of two flights: where each foot is, which way it climbs, its lane.
const stairs = [
  // Down from the forward side of the aft engine car on the +z side, and from the forward one's.
  { id: "aft", foot: -16, dir: -1 as const, z: [8.1, 10.1] as [number, number] },
  { id: "fore", foot: 44, dir: -1 as const, z: [8.1, 10.1] as [number, number] },
  // From the keel through the hull to the control car's door.
  { id: "car", foot: 48.5, dir: -1 as const, z: [-2, -0.2] as [number, number] },
];
/** Where the two outside stairs leave the engine cars amidships. */
export const undersideStairs = [-23.5, 36.5];
/** Where the control car's stair goes down through the keel's floor and the hull under it. */
export const carHatch: Rect = { x0: 41, x1: 48.5, z0: -2, z1: -0.2 };
const turned = (r: Rect): Rect => ({ x0: -r.x1, x1: -r.x0, z0: -r.z1, z1: -r.z0 });
/** The same at the stern, turned half a circle. */
export const sternHatch = turned(carHatch);
export const sternCar = turned(controlCar);
export const undersidePlan = [catwalk, afterWalk, ...crossings, controlCar, sternCar];
/** Where a bot sent along the catwalk to the other side's car goes: down the stair amidships. */
export const catwalkLanes: Record<"blue" | "red", Vec[]> = {
  blue: [
    { x: -25.5, z: 9.1, y: 0 },
    { x: -14.9, z: 5, y: low },
    { x: 14, z: 0.85, y: low },
    { x: 42, z: 0.85, y: low },
  ],
  red: [
    { x: 34.5, z: 9.1, y: 0 },
    { x: 45, z: 5, y: low },
    { x: 14, z: 0.85, y: low },
    { x: -42, z: -0.85, y: low },
  ],
};

interface Makers {
  box(id: string, r: Rect, y0: number, y1: number, kind: Box["kind"], extra?: Partial<Box>): Box;
  floor(id: string, r: Rect, y: number): Box;
  rail(id: string, r: Rect, y: number): Box;
  flight(id: string, xFoot: number, dir: 1 | -1, z: [number, number], y: number, steps: number, solid: boolean): Box[];
  step: { rise: number; run: number; flight: number };
  subtract(a: Volume, b: Volume): Volume[];
}

/** The bow half with room made in it, and all that hangs below. `ship` is the whole symmetrical airship. */
export function hangUnderside(ship: Box[], make: Makers): Box[] {
  const { box, floor, rail, flight, step, subtract } = make;
  // Tanks and a crate that would stand in the stair or the way round it.
  const cleared = new Set(["tank-0", "tank-1", "keel-crate-0"].flatMap((id) => [`zep-${id}`, `zep-bow-${id}`]));
  // The two engine cars' forward walls open onto their stairs.
  const opened = new Set(["zep-car-0-fore", "zep-bow-car-1-aft"]);
  const parts: Box[] = [];
  for (const b of ship) {
    if (cleared.has(b.id!)) continue;
    if (opened.has(b.id!)) {
      const { x0, x1 } = edges(b);
      for (const [n, z0, z1] of [
        [0, 7.6, 8.1],
        [1, 10.1, 10.6],
      ])
        parts.push(box(`under-door-${b.id}-${n}`, { x0, x1, z0, z1 }, 0, b.h, b.kind));
      continue;
    }
    if (!/^zep-(bow-)?(hull-|keel-aft$)/.test(b.id!)) {
      parts.push(b);
      continue;
    }
    const whole = { ...edges(b), y0: b.baseY!, y1: b.baseY! + b.h },
      left = subtract(whole, { ...(b.x > 0 ? carHatch : sternHatch), y0: -3, y1: 0 });
    if (left.length === 1 && left[0] === whole) parts.push(b);
    else
      left.forEach((v, i) =>
        parts.push({
          ...b,
          id: `${b.id}-${i}`,
          x: (v.x0 + v.x1) / 2,
          z: (v.z0 + v.z1) / 2,
          w: v.x1 - v.x0,
          d: v.z1 - v.z0,
          baseY: v.y0,
          h: v.y1 - v.y0,
        }),
      );
  }

  parts.push(floor("under-walk", catwalk, low), floor("under-after-walk", afterWalk, low));
  crossings.forEach((r, i) => parts.push(floor(`under-crossing-${i}`, r, low)));
  const t = 0.1;
  const alongX = (id: string, x0: number, x1: number, z: number, y = low) =>
    parts.push(rail(`under-${id}`, { x0, x1, z0: z - t, z1: z }, y));
  const alongZ = (id: string, z0: number, z1: number, x: number) => parts.push(rail(`under-${id}`, { x0: x - t, x1: x, z0, z1 }, low));
  const climb = (s: (typeof stairs)[number]) => {
    const steps = 2 * step.flight;
    parts.push(...flight(`under-stair-${s.id}`, s.foot, s.dir, s.z, low, steps, false));
    // A handrail up each open side, a bar to a tread. Inside the hull its own sides do.
    for (let i = 0; i < steps; i++) {
      const y = low + step.rise * (i + 1),
        x = s.foot + s.dir * (i + 0.5) * step.run;
      if (s.id === "car" && y > -2.6) break;
      for (const [k, z] of [s.z[0], s.z[1] + t].entries()) alongX(`stair-${s.id}-${k}-${i}`, x - step.run / 2, x + step.run / 2, z, y);
    }
  };
  const [aft, fore] = crossings;
  alongX("walk-0", aft.x1, catwalk.x1, catwalk.z0);
  alongX("after-walk-0", afterWalk.x0, aft.x1, afterWalk.z0);
  alongX("after-walk-1", afterWalk.x0, aft.x0, afterWalk.z1 + t);
  alongZ("after-walk-2", afterWalk.z0, catwalk.z0, aft.x1 + t);
  alongX("walk-1", aft.x1, fore.x0, catwalk.z1 + t);
  alongX("walk-2", fore.x1, catwalk.x1, catwalk.z1 + t);
  alongZ("aft-0", afterWalk.z1, stairs[0].z[0], aft.x0);
  alongZ("aft-1", catwalk.z1, aft.z1, aft.x1 + t);
  alongX("aft-2", aft.x0, aft.x1, aft.z1 + t);
  alongZ("fore-0", catwalk.z1, stairs[1].z[0], fore.x0);
  alongZ("fore-1", catwalk.z1, fore.z1, fore.x1 + t);
  alongX("fore-2", fore.x0, fore.x1, fore.z1 + t);
  for (const s of stairs) if (s.id !== "car") climb(s);
  // One end built, and the same turned round for the other.
  const from = parts.length;
  climb(stairs[2]);
  // Round the hatch in the keel, open where its stair arrives.
  parts.push(rail("under-hatch-0", { x0: carHatch.x0, x1: carHatch.x1, z0: carHatch.z1, z1: carHatch.z1 + t }, 0));
  parts.push(rail("under-hatch-1", { x0: carHatch.x1, x1: carHatch.x1 + t, z0: carHatch.z0, z1: carHatch.z1 }, 0));

  parts.push(floor("under-car-floor", controlCar, low));
  // The car: waist-high sides under its windows, a post at each corner, a roof.
  const c = controlCar,
    wall = 0.15,
    side = 1.0;
  parts.push(box("under-car-port", { x0: c.x0, x1: c.x1, z0: c.z0 - wall, z1: c.z0 }, low, low + side, "bunker"));
  parts.push(box("under-car-starboard", { x0: c.x0, x1: c.x1, z0: c.z1, z1: c.z1 + wall }, low, low + side, "bunker"));
  parts.push(box("under-car-nose", { x0: c.x1, x1: c.x1 + wall, z0: c.z0, z1: c.z1 }, low, low + side, "bunker"));
  for (const x of [c.x0 + 0.1, 52.4, c.x1])
    for (const z of [c.z0 - 0.05, c.z1 + 0.05])
      parts.push(box(`under-car-post-${x}-${z}`, { x0: x - 0.1, x1: x + 0.1, z0: z - 0.1, z1: z + 0.1 }, low, low + 2.4, "bunker"));
  parts.push(box("under-car-roof", { x0: c.x0 + 0.9, x1: c.x1 + wall, z0: c.z0 - wall, z1: c.z1 + wall }, low + 2.4, low + 2.55, "bunker"));
  // The wireless cabinet screens the wheel from a rifle at the far end of the catwalk.
  parts.push(box("under-car-wireless", { x0: 50.4, x1: 51.3, z0: 0.5, z1: 2.2 }, low, low + 1.9, "container"));
  parts.push(box("under-car-chart-table", { x0: 53, x1: 54.4, z0: -2.2, z1: -1.4 }, low, low + 0.95, "wood", { maxHp: 64 }));
  for (const b of parts.slice(from)) parts.push({ ...b, id: b.id!.replace("under-", "under-stern-"), x: -b.x, z: -b.z });
  return parts;
}
const edges = (b: Box): Rect => ({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2 });

/** Places for bots to walk below: down the middle of the walks, and up each stair. */
export function undersideAnchors(grid: (r: Rect, y: number, spacing?: number) => void, put: (p: Vec) => void, step: Makers["step"]) {
  grid(catwalk, low);
  grid(afterWalk, low);
  crossings.forEach((r) => grid(r, low));
  const c = controlCar;
  for (const turn of [(r: Rect) => r, turned]) {
    grid(turn({ ...c, x1: 50.4 }), low);
    grid(turn({ x0: 51.3, x1: 53, z0: c.z0, z1: c.z1 }), low);
    grid(turn({ x0: 50.2, x1: 51.5, z0: c.z0, z1: 0.5 }), low, 1);
    grid(turn({ x0: 53, x1: c.x1, z0: -1.4, z1: c.z1 }), low);
  }
  for (const s of stairs) {
    const z = (s.z[0] + s.z[1]) / 2;
    const marks = [0, 6, 12, 18, 23].map((i) => ({ x: s.foot + s.dir * (i + 0.5) * step.run, z, y: low + step.rise * (i + 1) }));
    // On the level at each end.
    marks.push({ x: s.foot + 1, z, y: low }, { x: s.foot - 24 * step.run - 0.9, z, y: 0 });
    for (const p of marks) {
      put(p);
      if (s.id === "car") put({ x: -p.x, z: -p.z, y: p.y });
    }
  }
}
