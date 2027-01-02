// The Zeppelin lets her own bombs go (src/moments.ts, MomentPlan "bombs"). They
// hang over two hatches in the bomb bay's floor, one on either side of flag C,
// and each side has a lever in its own half of the bay. Pulled, the hatches
// fall open, the bombs go through them, and she leaps up, tons lighter, out of
// the other ships' sight (src/render/airship-leap.ts). The loading stairs under
// her swing down where the bombs went: until then the catwalk below her is
// reached only from the engine cars, and after it from the middle flag as well.
//
// Men stand on boxes, so the floor over the hatches is parted from the rest from
// the start. All of it is worked out for the bow's side of the bay and turned
// half a circle for the stern's, as the ship is.
import type { V3, Vec } from "./engine/vec";
import type { Box } from "./map";
import type { MomentPlan } from "./moment-plan";
import type { Stairway } from "./stairways";
import { undersideLevel } from "./zeppelin-underside";
import type { Rect, Volume } from "./zeppelin-map";

const keel = 0,
  low = undersideLevel,
  rise = 0.2125,
  run = 0.3125,
  steps = Math.round((keel - low) / rise);
/** Every piece that goes is named so. */
export const hatchPieces = "zep-hatch-";
/** The bow side's hatch in the floor, next to the bomb doors that stand open already. */
export const bombHatch: Rect = { x0: 1.4, x1: 4.9, z0: 1.7, z1: 3.6 };
/** The stair under it: from the landing beside the catwalk up through the doors and the hatch. */
export const loadingStair = { foot: bombHatch.x1 - steps * run, head: bombHatch.x1, z0: 1.9, z1: 3.6, steps, rise, run, base: low };
const landing: Rect = { x0: loadingStair.foot - 2, x1: loadingStair.foot, z0: 1.8, z1: 3.6 },
  // On the stern's side the catwalk's near edge is further off.
  sternLanding: Rect = { x0: -landing.x1, x1: -landing.x0, z0: -3.6, z1: -0.1 };
/** What the stairs arrive on, each beside the catwalk. */
export const landings = [landing, sternLanding];

const turnRect = (r: Rect): Rect => ({ x0: -r.x1, x1: -r.x0, z0: -r.z1, z1: -r.z0 });
const turned = <P extends Vec>(p: P): P => ({ ...p, x: -p.x, z: -p.z });
export const bombHatches = [bombHatch, turnRect(bombHatch)];

const make = (id: string, r: Rect, y0: number, y1: number, extra: Partial<Box> = {}): Box => ({
  id,
  x: (r.x0 + r.x1) / 2,
  z: (r.z0 + r.z1) / 2,
  w: r.x1 - r.x0,
  d: r.z1 - r.z0,
  baseY: y0,
  h: y1 - y0,
  kind: "bunker",
  ...extra,
});
const extent = (b: Box): Volume => ({
  x0: b.x - b.w / 2,
  x1: b.x + b.w / 2,
  z0: b.z - b.d / 2,
  z1: b.z + b.d / 2,
  y0: b.baseY ?? 0,
  y1: (b.baseY ?? 0) + b.h,
});

/** Her boxes with what goes parted from what stays: floor, rails, and the hull under the floor. */
export function hatched(boxes: Box[], subtract: (a: Volume, b: Volume) => Volume[]): Box[] {
  // The catwalk's rail where a landing will join it, and the rail across the doors' end.
  const gone = bombHatches.flatMap((h, side): (Volume & { side: number; of: RegExp })[] => {
    const end = side ? { x0: h.x1 - 0.1, x1: h.x1 } : { x0: h.x0, x1: h.x0 + 0.1 },
      l = landings[side];
    return [
      { ...h, y0: -3, y1: 0.01, side, of: /^zep-(bow-)?(bay-floor|hull)-/ },
      { ...end, z0: -4, z1: 4, y0: 0.9, y1: 1.2, side, of: side ? /^zep-rail-door-1-end/ : /^zep-bow-rail-door-1-end/ },
      { x0: l.x0, x1: l.x1, z0: -0.3, z1: 2, y0: low, y1: low + 1.2, side, of: side ? /^zep-rail-under-walk-0/ : /^zep-rail-under-walk-1/ },
    ];
  });
  let list = boxes;
  for (const g of gone)
    list = list.flatMap((b) => {
      if (!g.of.test(b.id!)) return [b];
      const whole = extent(b),
        stays = subtract(whole, g);
      if (stays.length === 1 && stays[0] === whole) return [b];
      const inside: Volume = {
        x0: Math.max(whole.x0, g.x0),
        x1: Math.min(whole.x1, g.x1),
        y0: Math.max(whole.y0, g.y0),
        y1: Math.min(whole.y1, g.y1),
        z0: Math.max(whole.z0, g.z0),
        z1: Math.min(whole.z1, g.z1),
      };
      const part = (id: string, v: Volume): Box => ({ ...b, ...make(id, v, v.y0, v.y1), ...(b.walkable ? { walkable: true } : {}) });
      return [
        part(`${hatchPieces}${g.side}-${b.id!.replace(/^zep-/, "")}`, inside),
        ...stays.filter((v) => Math.min(v.x1 - v.x0, v.y1 - v.y0, v.z1 - v.z0) > 1e-6).map((v, i) => part(`${b.id}-${i}`, v)),
      ];
    });
  return list;
}

// No shell breaks what comes down: it is the way.
const lasting = 1e6;
const bar = (y: number) => [y + 0.95, y + 1.1] as const;
const treadTop = (i: number) => low + rise * (i + 1);
/** From this tread up the hull is on either side of the stair, and its own walls keep a man on it. */
const inHull = Math.ceil((-2.3 - low) / rise);
function leavesOf(side: number): Box[] {
  const s = loadingStair,
    h = bombHatch,
    l = side ? turnRect(landings[1]) : landings[0],
    leaf = (id: string, r: Rect, y0: number, y1: number, walkable = false) =>
      make(`zep-loading-${side}-${id}`, side ? turnRect(r) : r, y0, y1, { maxHp: lasting, ...(walkable ? { walkable } : {}) }),
    out = [leaf("landing", l, low - 0.2, low, true)];
  for (let i = 0; i < steps; i++) {
    const x = s.foot + (i + 0.5) * run;
    out.push(leaf(`tread-${i}`, { x0: x - run / 2, x1: x + run / 2, z0: s.z0, z1: s.z1 }, treadTop(i) - 0.12, treadTop(i), true));
  }
  // A handrail up each open side, a bar to two treads.
  for (let i = 0; i < inHull; i += 2)
    for (const [k, z] of [s.z0 - 0.1, s.z1].entries())
      out.push(leaf(`hand-${k}-${i}`, { x0: s.foot + i * run, x1: s.foot + (i + 2) * run, z0: z, z1: z + 0.1 }, ...bar(treadTop(i + 0.5))));
  out.push(leaf("side", { x0: s.foot + inHull * run, x1: h.x1, z0: h.z1, z1: h.z1 + 0.1 }, -2.1, -0.2));
  // Round the landing, open to the catwalk and to the stair.
  out.push(leaf("edge-0", { x0: l.x0, x1: l.x1, z0: l.z1, z1: l.z1 + 0.1 }, ...bar(low)));
  out.push(leaf("edge-1", { x0: l.x0 - 0.1, x1: l.x0, z0: l.z0, z1: l.z1 }, ...bar(low)));
  if (side) out.push(leaf("edge-2", { x0: l.x1, x1: l.x1 + 0.1, z0: l.z0, z1: s.z0 }, ...bar(low)));
  // Round the hatch, open at the head of the stair.
  out.push(leaf("hatch-0", { x0: h.x0, x1: h.x1, z0: h.z0 - 0.1, z1: h.z0 }, ...bar(keel)));
  out.push(leaf("hatch-1", { x0: h.x0, x1: h.x1, z0: h.z1, z1: h.z1 + 0.1 }, ...bar(keel)));
  return out;
}

const middle = (loadingStair.z0 + loadingStair.z1) / 2,
  onStair = (x: number, y: number): V3 => ({ x, y, z: middle });
const points: V3[] = [
  ...[0, 4, 8, 12, 16, 20, 23].map((i) => onStair(loadingStair.foot + (i + 0.5) * run, treadTop(i))),
  onStair(loadingStair.foot - 0.9, low),
  onStair(loadingStair.head + 0.7, keel),
];
/** For bots: up each stair and a step off each end. They are looked at again when the floor changes, so they wait here for it. */
export const hatchPoints: V3[] = [...points, ...points.map(turned), { x: -landing.x0 - 1, y: low, z: -0.9 }];

const way: Stairway = { foot: onStair(loadingStair.foot - 0.6, low), head: onStair(loadingStair.head + 0.6, keel) };
/** The stern's lever, by the wall where the keel comes into the bay. Red's is across from it. */
const lever: V3 = { x: -9.1, y: keel, z: -3.3 };
const under = { a: { x: 1.9, z: 2.65 }, b: { x: 4.4, z: 2.65 } };

export const bombsMoment: MomentPlan = {
  id: "zeppelin-bombs",
  by: "either",
  charge: lever,
  redCharge: turned(lever),
  opens: 75,
  prompt: { alone: 30, player: 60 },
  light: 3,
  cut: 3,
  fuse: 12,
  pieces: hatchPieces,
  drop: 1.6,
  fall: { kind: "bombs" },
  leaves: [...leavesOf(0), ...leavesOf(1)],
  ways: [way, { foot: turned(way.foot), head: turned(way.head) }],
  // On the hatches, and on the catwalk where the bombs go past it; nobody on the decks above.
  danger: { ...under, r: 1.7, when: "bang", below: 2, also: { a: turned(under.a), b: turned(under.b) } },
  middle: { x: 0, y: keel, z: 0 },
  words: {
    name: "THE BOMBS",
    light: "DROP THE BOMBS",
    under: "UNDER THE BOMBS",
    done: "BOMBS AWAY · STAIRS DOWN TO THE CATWALK",
    weapon: "Falling bombs",
    work: {
      find: "FIND THE LEVER",
      lighting: "PULLING THE LEVER",
      lit: "THE BOMBS DROP IN",
      theirs: "THE ENEMY IS DROPPING THE BOMBS · PUSH THE LEVER BACK",
      cut: "PUSH THE LEVER BACK",
      cutting: "PUSHING THE LEVER BACK",
      saved: "THE BOMBS STAY ABOARD",
      lost: "THE ENEMY STOPPED THE BOMBS",
    },
  },
};
