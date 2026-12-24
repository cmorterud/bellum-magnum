import { kitStairRise, kitStairRun, kitStairSteps, kitStory } from "./house-kit";
import type { Box, KitRuntime, MapDefinition } from "./map";
import { cityFront } from "./city-dressing";
import type { Vec } from "./engine/vec";

// City houses you can fight through (Cody picked Mons as a city map,
// 2026-12-24). A kit house (src/house-kit.ts) is built of 2.5 m panels, about
// 236 boxes for a townhouse; a city of sixty would be too heavy. Here each
// wall is as few panels as its doors and windows allow, because a blast now
// cuts its own round hole in a panel of any size (src/wall-holes.ts). A house
// comes to about 75 boxes and keeps what matters: a front and a back door,
// two rooms on each floor, a stair, windows to fire from, and a hole knocked
// through to the house next door. Everything else about a building (collapse,
// window posts, room light, rubble) reads the same KitRuntime a kit house has.

export const rowHouseRules = {
  // Frontage and depth, both to the outside of the walls.
  width: 7,
  depth: 9,
  wall: 0.4,
  opening: 1.25,
  sill: 1,
  head: 2.25,
  pitch: 0.5,
  // Where neighbours are joined, by the house's place in its row: never two
  // holes in line, so nobody shoots down the length of a terrace indoors.
  links: [
    { level: 0, v: -3 },
    { level: 1, v: -3 },
    { level: 0, v: 3.4 },
    { level: 1, v: 3.4 },
  ],
};
const R = rowHouseRules,
  hw = R.width / 2,
  hd = R.depth / 2,
  inner = hw - R.wall / 2,
  floorThickness = 0.22,
  // The stair climbs toward the street along the west party wall.
  stair = { u: -inner + 0.875, w: 1.75, foot: 3 },
  stairSide = stair.u + stair.w / 2,
  wellEnd = 2.3;

type Opening = { u: number; kind: "window" | "door" | "double" };
type Arch = NonNullable<Box["architecture"]>;

export interface RowPlacement {
  id: string;
  /** The middle of the whole row. */
  x: number;
  z: number;
  baseY: number;
  count: number;
  /** Quarter turns: 0 fronts north (-z), 1 east, 2 south, 3 west. */
  turns?: 0 | 1 | 2 | 3;
  variant?: number;
  /** Storeys of every house, for shells (src/shell-house.ts); by default two or three. */
  stories?: number;
  /** Painted over the door of a house, by its place in the row. */
  signs?: Record<number, string>;
}
export const rowLength = (count: number) => count * R.width + R.wall;

/** Builds a terrace of houses side by side and returns their boxes, house by house. */
export function buildRow(map: MapDefinition, at: RowPlacement): Box[][] {
  const turns = at.turns ?? 0,
    turn = (u: number, v: number) => (turns === 0 ? [u, v] : turns === 1 ? [-v, u] : turns === 2 ? [-u, -v] : [v, -u]);
  const houses: Box[][] = [];
  let west: { ids: string[][]; kit: KitRuntime } | undefined;
  for (let i = 0; i < at.count; i++) {
    const [dx, dz] = turn((i - (at.count - 1) / 2) * R.width, 0);
    const built = buildHouse(map, at, i, { x: at.x + dx, z: at.z + dz }, turn, west?.ids);
    // The wall between two houses stands while either of them needs it.
    if (west) west.kit.survivors.push(...west.ids.flat());
    west = { ids: built.east, kit: built.kit };
    houses.push(built.parts);
  }
  return houses;
}

function buildHouse(
  map: MapDefinition,
  row: RowPlacement,
  index: number,
  at: Vec,
  turn: (u: number, v: number) => number[],
  westParty?: string[][],
) {
  const id = `${row.id}-${index + 1}`,
    variant = (row.variant ?? 0) + index,
    odd = (row.turns ?? 0) % 2 === 1,
    first = index === 0,
    last = index === row.count - 1,
    top = 2 * kitStory,
    base = row.baseY,
    style = cityFront(variant);
  const parts: Box[] = [];
  const world = (u: number, v: number) => {
    const [x, z] = turn(u, v);
    return { x: at.x + x, z: at.z + z };
  };
  const add = (
    name: string,
    [u0, u1]: readonly [number, number],
    [v0, v1]: readonly [number, number],
    [y0, y1]: readonly [number, number],
    part: Arch["part"],
    level: number,
    kind: Box["kind"],
    maxHp: number,
    supports?: string[],
    extra: Partial<Arch> = {},
  ) => {
    const p = world((u0 + u1) / 2, (v0 + v1) / 2);
    const box: Box = {
      id: `row-${id}-${name}`,
      ...p,
      w: odd ? v1 - v0 : u1 - u0,
      d: odd ? u1 - u0 : v1 - v0,
      h: y1 - y0,
      baseY: base + y0,
      kind,
      maxHp,
      architecture: { building: id, part, level, style, ...extra },
    };
    if (supports?.length) box.supports = supports;
    parts.push(box);
    return box;
  };
  const kit: KitRuntime = {
    plan: "row-house",
    parts: [],
    wings: [],
    routes: [[], []],
    floors: [[], []],
    survivors: [],
    doorways: [],
    entrances: [],
    windows: [],
    fallen: {},
  };
  const navigation = (map.navigationPoints ??= []);
  const anchor = (u: number, v: number, level: number) =>
    navigation.push({ ...world(u, v), ...(level ? { y: base + level * kitStory } : {}) });
  // A doorway at (u, v) crossed along (nu, nv): a node in it and one either side.
  const doorway = (u: number, v: number, nu: number, nv: number, level: number) => {
    for (const n of [-1, 0, 1]) {
      anchor(u + nu * n, v + nv * n, level);
      if (n) kit.doorways.push({ ...world(u + nu * n * 1.3, v + nv * n * 1.3), y: base + level * kitStory });
    }
  };
  // Which way a wall's outer face looks, in the box's own frame.
  const outward = (nu: number, nv: number) => {
    const [x, z] = turn(nu, nv);
    return Math.sign(x + z) as -1 | 1;
  };

  // The party wall on the east side belongs to this house; the row's first
  // house also has a west one. One storey of each inner wall is holed through.
  const party = (side: -1 | 1, end: boolean) => {
    const link = end ? undefined : R.links[index % R.links.length],
      u = [side * hw - R.wall / 2, side * hw + R.wall / 2] as const,
      run = [-hd + R.wall, hd - R.wall] as const,
      ids: string[][] = [[], []];
    for (const level of [0, 1]) {
      const y0 = level * kitStory,
        extra: Partial<Arch> = { bearing: level === 0, wallRow: 0, ...(end ? { exterior: outward(side, 0) } : {}) },
        below = level ? ids[0] : undefined,
        name = `party-${side < 0 ? "w" : "e"}-${level}`;
      const panel = (suffix: string, v: readonly [number, number], y: readonly [number, number], supports?: string[]) => {
        const b = add(name + suffix, u, v, y, "wall", level, "masonry", 240, supports, extra);
        ids[level].push(b.id!);
        return b.id!;
      };
      if (link?.level !== level) {
        // Two panels, so that one blast never takes a whole side.
        panel("-a", [run[0], 0], [y0, y0 + kitStory], below);
        panel("-b", [0, run[1]], [y0, y0 + kitStory], below);
        continue;
      }
      const a = link.v - R.opening / 2,
        b = link.v + R.opening / 2,
        jambs = [a - run[0] > 0.1 && panel("-a", [run[0], a], [y0, y0 + R.head], below)].filter((s) => s !== false);
      if (run[1] - b > 0.1) jambs.push(panel("-b", [b, run[1]], [y0, y0 + R.head], below));
      panel("-head", run, [y0 + R.head, y0 + kitStory], jambs);
      doorway(side * hw, link.v, 1, 0, level);
    }
    return ids;
  };
  const east = party(1, last),
    ownWest = first ? party(-1, true) : undefined,
    westIds = westParty ?? ownWest!,
    partyAt = (level: number) => [...east[level], ...westIds[level]];

  // The ground floor lies on the ground; upstairs is three slabs round the well.
  const ground = add("floor-0", [-inner, inner], [-hd + R.wall, hd - R.wall], [-0.12, 0.02], "floor", 0, "concrete", 400, undefined, {
    tint: "#8a8170",
  });
  ground.walkable = true;

  // A front or back wall: piers between the openings, a sill under each window
  // and a head over each opening.
  const heads: string[][] = [[], []];
  const facade = (side: -1 | 1, level: number, openings: Opening[]) => {
    const outer = side * hd,
      v = side < 0 ? ([outer, outer + R.wall] as const) : ([outer - R.wall, outer] as const),
      y0 = level * kitStory,
      // The end houses reach round the outside of the gable wall.
      edge = [-hw - (first ? R.wall / 2 : 0), hw + (last ? R.wall / 2 : 0)],
      exterior = outward(0, side),
      name = `${side < 0 ? "front" : "back"}-${level}`,
      below = level ? heads[0].filter((h) => h.includes(name.slice(0, -2))) : undefined,
      half = (o: Opening) => (o.kind === "double" ? 2.25 : R.opening) / 2;
    const piers: string[] = [];
    for (let i = 0; i <= openings.length; i++) {
      const a = i ? openings[i - 1].u + half(openings[i - 1]) : edge[0],
        b = i < openings.length ? openings[i].u - half(openings[i]) : edge[1];
      const corner = (i === 0 && first ? -1 : i === openings.length && last ? 1 : 0) * outward(1, 0);
      piers.push(
        add(`${name}-pier-${i}`, [a, b], v, [y0, y0 + R.head], "wall", level, "masonry", 180, below, {
          bearing: level === 0,
          wallRow: 0,
          exterior,
          ...(corner ? { corner: corner as -1 | 1 } : {}),
        }).id!,
      );
    }
    openings.forEach((o, i) => {
      const w = half(o),
        a = i ? (openings[i - 1].u + o.u) / 2 : edge[0],
        b = i < openings.length - 1 ? (openings[i + 1].u + o.u) / 2 : edge[1],
        mid = (side * (hd - R.wall / 2)) as number;
      if (o.kind === "window") {
        add(`${name}-sill-${i}`, [o.u - w, o.u + w], v, [y0, y0 + R.sill], "wall", level, "masonry", 180, below, {
          wallRow: 0,
          exterior,
          opening: "window",
        });
        const [x, z] = turn(0, side);
        kit.windows.push({
          ...world(o.u, side * (hd - R.wall / 2 - 1)),
          ...(level ? { y: base + y0 } : {}),
          yaw: Math.atan2(x, -z),
          level,
        });
      } else {
        doorway(o.u, mid, 0, 1, level);
        kit.entrances.push(world(o.u, side * (hd + 0.7)));
      }
      const head = add(
        `${name}-head-${i}`,
        [a, b],
        v,
        [y0 + R.head, y0 + kitStory],
        "wall",
        level,
        "masonry",
        180,
        [piers[i], piers[i + 1]],
        {
          wallRow: 2,
          exterior,
          opening: o.kind === "window" ? "window" : "door",
          openingWidth: 2 * w,
        },
      );
      // The sign hangs on the street door's own head.
      if (side < 0 && level === 0 && o.kind !== "window" && row.signs?.[index]) head.architecture!.sign = row.signs[index];
      heads[level].push(head.id!);
    });
  };
  const shop = !!row.signs?.[index] || variant % 4 === 1;
  facade(
    -1,
    0,
    shop
      ? [
          { u: -0.4, kind: "double" },
          { u: 2.3, kind: "window" },
        ]
      : [
          { u: -2.3, kind: "window" },
          { u: 0, kind: "door" },
          { u: 2.3, kind: "window" },
        ],
  );
  facade(1, 0, [
    { u: -0.6, kind: "door" },
    { u: 2.1, kind: "window" },
  ]);
  facade(-1, 1, [
    { u: -2.3, kind: "window" },
    { u: 0, kind: "window" },
    { u: 2.3, kind: "window" },
  ]);
  facade(1, 1, [
    { u: -1.9, kind: "window" },
    { u: 1.9, kind: "window" },
  ]);

  // The wall across the middle, brick below and lath above, its door out of
  // line with the front and the back.
  const cross = (level: number, u: number, kind: Box["kind"], hp: number, supports?: string[]) => {
    const y0 = level * kitStory,
      t = kind === "wood" ? 0.08 : 0.12,
      v = [-t, t] as const,
      top = y0 + kitStory - (level ? 0.18 : floorThickness),
      a = u - R.opening / 2,
      b = u + R.opening / 2;
    const jambs = [
      add(`cross-${level}-a`, [stairSide, a], v, [y0, y0 + R.head], "wall", level, kind, hp, supports, { wallRow: 0 }).id!,
      add(`cross-${level}-b`, [b, inner], v, [y0, y0 + R.head], "wall", level, kind, hp, supports, { wallRow: 0 }).id!,
    ];
    add(`cross-${level}-head`, [stairSide, inner], v, [y0 + R.head, top], "wall", level, kind, hp, jambs, { wallRow: 2 });
    doorway(u, 0, 0, 1, level);
    return jambs;
  };
  const crossed = cross(0, 1.6, "masonry", 160);
  const upstairs = [kitStory - floorThickness, kitStory] as const,
    slab = (name: string, u: readonly [number, number], v: readonly [number, number], supports: string[]) => {
      const b = add(name, u, v, upstairs, "floor", 1, "wood", 160, supports);
      b.walkable = true;
      kit.floors[1].push(b.id!);
      return b;
    };
  const facadeHeads = (level: number, side: "front" | "back") => heads[level].filter((h) => h.includes(`-${side}-`));
  const slabs = [
    slab(
      "floor-1-front",
      [-inner, inner],
      [-hd + R.wall, stair.foot - kitStairSteps * kitStairRun],
      [...facadeHeads(0, "front"), ...partyAt(0)],
    ),
    slab("floor-1-middle", [stairSide, inner], [stair.foot - kitStairSteps * kitStairRun, wellEnd], [...crossed, ...east[0]]),
    slab("floor-1-back", [-inner, inner], [wellEnd, hd - R.wall], [...facadeHeads(0, "back"), ...partyAt(0)]),
  ];
  slabs[1].spanSupports = [slabs[0].id!, slabs[2].id!];
  cross(1, 0, "wood", 60, [slabs[1].id!]);
  add(
    "balustrade",
    [stairSide, stairSide + 0.1],
    [stair.foot - kitStairSteps * kitStairRun + 0.6, -0.1],
    [kitStory, kitStory + 0.95],
    "detail",
    1,
    "wood",
    40,
    [slabs[1].id!],
    { tint: "#5f4a35" },
  );

  const treads: string[] = [];
  for (let i = 0; i < kitStairSteps; i++) {
    const v = stair.foot - (i + 0.5) * kitStairRun,
      h = (i + 1) * kitStairRise;
    const tread = add(
      `stair-${i}`,
      [stair.u - stair.w / 2, stair.u + stair.w / 2],
      [v - kitStairRun / 2, v + kitStairRun / 2],
      [0, h],
      "stair",
      0,
      "wood",
      200,
    );
    tread.walkable = true;
    treads.push(tread.id!);
    if (i === 0 || i === kitStairSteps / 2 || i === kitStairSteps - 1) navigation.push({ ...world(stair.u, v), y: base + h });
  }
  kit.routes[1] = [treads];

  // The roof, its ridge north to south as everywhere (Box roofs pitch about z):
  // a house facing north or south shows its gable to the street, the others
  // their eaves.
  const topWalls = [...heads[1], ...partyAt(1)],
    halfSpan = odd ? hd : hw,
    halfRun = odd ? hw : hd,
    rise = Math.tan(R.pitch) * halfSpan,
    roofs: string[] = [];
  const raw = (name: string, box: Omit<Box, "id" | "x" | "z"> & Vec, arch: Partial<Arch> & { part: Arch["part"] }) => {
    const b: Box = {
      ...box,
      id: `row-${id}-${name}`,
      x: at.x + box.x,
      z: at.z + box.z,
      architecture: { building: id, level: 2, style, ...arch },
    };
    parts.push(b);
    return b.id!;
  };
  for (const side of [-1, 1] as const)
    roofs.push(
      raw(
        `roof-${side < 0 ? "w" : "e"}`,
        {
          x: (side * halfSpan) / 2,
          z: 0,
          w: halfSpan / Math.cos(R.pitch) + (odd ? 0.3 : 0.04),
          d: 2 * halfRun + (odd ? 0.04 : 0.3),
          h: 0.25,
          baseY: base + top + rise / 2 - 0.05,
          kind: "wood",
          maxHp: 60,
          supports: topWalls,
        },
        {
          part: "roof",
          roofPitch: -side * R.pitch,
          ...(odd ? { eave: side } : {}),
          ...(side === 1 ? { ridge: -halfSpan / Math.cos(R.pitch) / 2 + 0.09 } : {}),
        },
      ),
    );
  // World z of each gable: front and back of a gable-fronted house, or the
  // outer end of an eaves-fronted row.
  const gables: { z: number; end: -1 | 1; on: string[] }[] = [];
  if (!odd) for (const end of [-1, 1] as const) gables.push({ z: end * (hd - R.wall / 2), end, on: heads[1] });
  else
    for (const side of [-1, 1] as const)
      if (side < 0 ? first : last) {
        const [, z] = turn(side * hw, 0);
        gables.push({ z, end: Math.sign(z) as -1 | 1, on: side < 0 ? westIds[1] : east[1] });
      }
  for (const g of gables)
    for (const side of [-1, 1] as const)
      raw(
        `gable-${g.end < 0 ? "n" : "s"}-${side < 0 ? "w" : "e"}`,
        {
          x: (side * halfSpan) / 2,
          z: g.z,
          w: halfSpan,
          d: R.wall,
          h: rise + 0.1,
          baseY: base + top,
          kind: "masonry",
          maxHp: 160,
          supports: g.on,
        },
        { part: "wall", exterior: g.end, gableSlope: -side * Math.tan(R.pitch) },
      );
  add("ceiling", [-inner, inner], [-hd + R.wall, hd - R.wall], [top - 0.18, top - 0.08], "ceiling", 1, "wood", 40, roofs);
  add("chimney", [hw - 0.45, hw + 0.45], [1.4, 2.1], [top, top + rise + 1.3], "detail", 2, "masonry", 140, east[1]);

  // Furniture: something to go to ground behind in every room, clear of the
  // doors, the stair and the holes through to the neighbours.
  const furnish = (feature: NonNullable<Arch["feature"]>, u: number, v: number, w: number, d: number, h: number, level: number) =>
    add(
      `${feature}-${level}-${Math.round(u * 10)}`,
      [u - w / 2, u + w / 2],
      [v - d / 2, v + d / 2],
      [level * kitStory + (level ? 0 : 0.02), level * kitStory + h],
      "detail",
      level,
      feature === "hearth" ? "masonry" : "wood",
      feature === "counter" || feature === "table" || feature === "desk" ? 80 : 60,
      level ? [(v < slabFront ? slabs[0] : v > wellEnd ? slabs[2] : slabs[1]).id!] : undefined,
      { feature, tint: "#685841" },
    );
  const slabFront = stair.foot - kitStairSteps * kitStairRun;
  if (shop) furnish("counter", -0.1, -1.9, 2, 0.7, 1.05, 0);
  else furnish("table", 0.05, -1.9, 1.7, 0.95, 0.85, 0);
  furnish("cupboard", -0.2, -0.42, 1.5, 0.5, 1.7, 0);
  furnish("hearth", 2.95, 1, 0.6, 1.2, 1.2, 0);
  furnish("table", 1.1, 2.4, 0.8, 0.8, 0.85, 0);
  furnish("bed", 1.9, -1.2, 1.1, 1.9, 0.85, 1);
  furnish("cupboard", 2.2, 0.4, 1.4, 0.5, 1.7, 1);
  furnish("desk", 1.2, 2.35, 1.5, 0.8, 0.9, 1);

  for (const [u, v] of [
    [stair.u, 3.45],
    [-0.8, -3],
    [2.2, -3],
    [2.4, -1.1],
    [-0.4, 1],
    [-0.7, 2.6],
    [1.1, 3.45],
    [2.6, 3.45],
  ])
    anchor(u, v, 0);
  for (const [u, v] of [
    [stair.u, -2.9],
    [0.2, -2.9],
    [2.3, -2.9],
    [0.2, -1.1],
    [-0.5, 1.3],
    [-0.5, 3.42],
    [2.6, 3.42],
    [0.2, 1.3],
  ])
    anchor(u, v, 1);
  for (const v of [-hd - 1.8, hd + 1.8]) navigation.push(world(0, v));

  kit.parts = parts.map((b) => b.id!);
  kit.wings.push({ id: "house", parts: kit.parts, bearing: parts.filter((b) => b.architecture!.bearing).map((b) => b.id!) });
  (map.buildings ??= []).push({
    id,
    name: row.signs?.[index] ?? "House",
    ...at,
    w: odd ? R.depth : R.width,
    d: odd ? R.width : R.depth,
    stories: 2,
    baseY: base,
    posts: [
      { ...world(0.2, -2.9), y: base + kitStory },
      { ...world(0.2, 1.3), y: base + kitStory },
    ],
    kit,
  });
  map.boxes.push(...parts);
  return { parts, east, kit };
}
