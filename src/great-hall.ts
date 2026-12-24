import { kitStairRise, kitStairRun, kitStairSteps, kitStory } from "./house-kit";
import type { Box, KitRuntime, MapDefinition } from "./map";
import type { Vec } from "./engine/vec";

// The big rooms a city fight is about: a church, a market hall, a brewery, a
// booking hall. One room on a rectangle, open on any side through doors and
// windows, with its roof on rows of columns, and if wanted a gallery across
// one end, reached by a stair. Built from few boxes like the row houses
// (src/row-house.ts), and registered as a building with a KitRuntime, so that
// collapse, window posts, room light and rubble treat it like any house.

type Side = "north" | "south" | "west" | "east";
export interface HallOpening {
  /** Metres along the wall from its middle, toward +x or +z. */
  at: number;
  kind: "window" | "door";
  width?: number;
}
type Feature = NonNullable<NonNullable<Box["architecture"]>["feature"]>;
export interface HallPlan {
  id: string;
  name: string;
  x: number;
  z: number;
  baseY: number;
  w: number;
  d: number;
  /** Height of the walls. */
  h: number;
  pitch?: number;
  style?: string;
  flag?: string;
  sign?: { side: Side; text: string };
  walls: Record<Side, HallOpening[]>;
  /** Columns, from the hall's middle. */
  columns: [number, number][];
  furniture: { feature: Feature; x: number; z: number; w: number; d: number; h: number }[];
  /** A floor across the north or south end, this deep, its stair up the west wall. */
  gallery?: { end: "north" | "south"; depth: number };
}
const wall = 0.45,
  sill = 1,
  head = 2.25,
  slabThickness = 0.22,
  stairWidth = 1.7;

export function buildHall(map: MapDefinition, plan: HallPlan): Box[] {
  const { w: W, d: D, h: H, baseY: base } = plan,
    pitch = plan.pitch ?? 0.45,
    style = plan.style ?? "hainaut-brick",
    parts: Box[] = [],
    bearing: string[] = [];
  const kit: KitRuntime = {
    plan: "great-hall",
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
  type Arch = NonNullable<Box["architecture"]>;
  // Positions are from the hall's middle; `y` from its floor.
  const add = (
    name: string,
    x: number,
    z: number,
    w: number,
    d: number,
    y: number,
    h: number,
    kind: Box["kind"],
    maxHp: number,
    arch: Partial<Arch> & { part: Arch["part"] },
    supports?: string[],
  ) => {
    const b: Box = {
      id: `hall-${plan.id}-${name}`,
      x: plan.x + x,
      z: plan.z + z,
      w,
      d,
      h,
      baseY: base + y,
      kind,
      maxHp,
      ...(plan.flag ? { landmark: plan.flag } : {}),
      ...(supports?.length ? { supports } : {}),
      architecture: { building: plan.id, level: 0, style, ...arch },
    };
    parts.push(b);
    return b;
  };
  const heads: Record<Side, string[]> = { north: [], south: [], west: [], east: [] };
  for (const side of ["north", "south", "west", "east"] as const) {
    const alongX = side === "north" || side === "south",
      sign = side === "north" || side === "west" ? -1 : 1,
      line = sign * ((alongX ? D : W) / 2 - wall / 2),
      // The end walls run the full width; the side walls fit between them.
      reach = alongX ? W / 2 : D / 2 - wall,
      openings = [...plan.walls[side]].sort((a, b) => a.at - b.at);
    const piece = (name: string, t0: number, t1: number, y0: number, y1: number, arch: Partial<Arch>, supports?: string[]) =>
      add(
        `${side}-${name}`,
        alongX ? (t0 + t1) / 2 : line,
        alongX ? line : (t0 + t1) / 2,
        alongX ? t1 - t0 : wall,
        alongX ? wall : t1 - t0,
        y0,
        y1 - y0,
        "masonry",
        240,
        { part: "wall", exterior: sign, ...arch },
        supports,
      );
    const half = (o: HallOpening) => (o.width ?? 1.4) / 2;
    const piers: string[] = [];
    for (let i = 0; i <= openings.length; i++) {
      const a = i ? openings[i - 1].at + half(openings[i - 1]) : -reach,
        b = i < openings.length ? openings[i].at - half(openings[i]) : reach;
      const p = piece(`pier-${i}`, a, b, 0, openings.length ? head : H, { wallRow: 0, bearing: true });
      piers.push(p.id!);
      bearing.push(p.id!);
      if (!openings.length) heads[side].push(p.id!);
    }
    openings.forEach((o, i) => {
      const at = alongX ? { x: plan.x + o.at, z: plan.z + line } : { x: plan.x + line, z: plan.z + o.at },
        n = alongX ? { x: 0, z: sign } : { x: sign, z: 0 },
        step = (k: number) => ({ x: at.x + n.x * k, z: at.z + n.z * k });
      if (o.kind === "window") {
        piece(`sill-${i}`, o.at - half(o), o.at + half(o), 0, sill, { wallRow: 0, opening: "window" });
        kit.windows.push({ ...step(-1), yaw: Math.atan2(n.x, -n.z), level: 0 });
      } else {
        navigation.push(step(-1), at, step(1));
        kit.doorways.push({ ...step(-1.3), y: base }, { ...step(1.3), y: base });
        kit.entrances.push(step(0.9));
      }
      const a = i ? (openings[i - 1].at + o.at) / 2 : -reach,
        b = i < openings.length - 1 ? (openings[i + 1].at + o.at) / 2 : reach;
      const top = piece(
        `head-${i}`,
        a,
        b,
        head,
        H,
        // Tall panes are drawn above the opening, where nobody can reach.
        {
          wallRow: 2,
          opening: o.kind,
          openingWidth: 2 * half(o),
          ...(H > 4.5 ? { facade: { stories: 1, bays: Math.max(1, Math.round((b - a) / 3.4)), arched: true } } : {}),
        },
        [piers[i], piers[i + 1]],
      );
      // The sign hangs over the first door on its side.
      if (plan.sign?.side === side && o.kind === "door" && !parts.some((p) => p.architecture!.sign))
        top.architecture!.sign = plan.sign.text;
      heads[side].push(top.id!);
    });
  }
  const inW = W / 2 - wall,
    inD = D / 2 - wall;
  add("floor", 0, 0, 2 * inW, 2 * inD, -0.12, 0.14, "concrete", 600, { part: "floor", tint: "#8a8170" }).walkable = true;

  const columns = plan.columns.map(([x, z], i) => {
    const c = add(`column-${i}`, x, z, 0.5, 0.5, 0, H, "masonry", 260, { part: "detail", tint: "#a59c8a" });
    navigation.push({ x: plan.x + x + 1.2, z: plan.z + z + 1.2 });
    return c.id!;
  });

  if (plan.gallery) {
    const south = plan.gallery.end === "south",
      sign = south ? 1 : -1,
      depth = plan.gallery.depth,
      edge = sign * (inD - depth),
      middle = sign * (inD - depth / 2),
      // The stair climbs along the west wall toward the gallery.
      treads: string[] = [];
    const slab = add(
      "gallery",
      0,
      middle,
      2 * inW,
      depth,
      kitStory - slabThickness,
      slabThickness,
      "wood",
      300,
      { part: "floor", level: 1 },
      [...heads[plan.gallery.end], ...heads.west, ...heads.east],
    );
    slab.walkable = true;
    kit.floors[1].push(slab.id!);
    add(
      "gallery-rail",
      stairWidth / 2 + 0.2,
      edge + sign * 0.06,
      2 * inW - stairWidth - 0.4,
      0.12,
      kitStory,
      0.95,
      "wood",
      60,
      { part: "detail", level: 1, tint: "#5f4a35" },
      [slab.id!],
    );
    for (let i = 0; i < kitStairSteps; i++) {
      const z = edge - sign * (kitStairSteps - i - 0.5) * kitStairRun,
        h = (i + 1) * kitStairRise,
        t = add(`stair-${i}`, -inW + stairWidth / 2, z, stairWidth, kitStairRun, 0, h, "wood", 200, { part: "stair" });
      t.walkable = true;
      treads.push(t.id!);
      if (i === 0 || i === kitStairSteps / 2 || i === kitStairSteps - 1) navigation.push({ x: t.x, z: t.z, y: base + h });
    }
    navigation.push({ x: plan.x - inW + stairWidth / 2, z: plan.z + edge - sign * (kitStairSteps * kitStairRun + 0.7) });
    kit.routes[1] = [treads];
    const posts: Vec[] = [];
    for (let x = -inW + 1; x < inW - 0.5; x += 2.4) {
      const p = { x: plan.x + x, z: plan.z + edge + sign * 1, y: base + kitStory };
      navigation.push(p);
      posts.push(p);
      // They fire down into the hall over the rail.
      if (x > -inW + stairWidth + 0.6) kit.windows.push({ ...p, yaw: south ? 0 : Math.PI, level: 1 });
    }
  }

  const rise = Math.tan(pitch) * (W / 2),
    roofs: string[] = [],
    // Long roofs come in pieces, so that a shell opens one bay and not the sky.
    bays = Math.max(1, Math.round(D / 7));
  for (const side of [-1, 1] as const)
    for (let i = 0; i < bays; i++) {
      const z = -D / 2 + ((i + 0.5) * D) / bays,
        near = columns.filter((_, k) => Math.abs(plan.columns[k][1] - z) < D / bays);
      roofs.push(
        add(
          `roof-${side < 0 ? "w" : "e"}-${i}`,
          (side * W) / 4,
          z,
          W / 2 / Math.cos(pitch) + 0.3,
          D / bays + 0.03,
          H + rise / 2 - 0.05,
          0.25,
          "wood",
          70,
          {
            part: "roof",
            level: 1,
            roofPitch: -side * pitch,
            eave: side,
            ...(side === 1 ? { ridge: -W / 4 / Math.cos(pitch) + 0.09 } : {}),
          },
          [...heads[side < 0 ? "west" : "east"], ...near],
        ).id!,
      );
    }
  for (const end of [-1, 1] as const)
    for (const side of [-1, 1] as const)
      add(
        `gable-${end < 0 ? "n" : "s"}-${side < 0 ? "w" : "e"}`,
        (side * W) / 4,
        end * (D / 2 - wall / 2),
        W / 2,
        wall,
        H,
        rise + 0.1,
        "masonry",
        200,
        { part: "wall", level: 1, exterior: end, gableSlope: -side * Math.tan(pitch) },
        heads[end < 0 ? "north" : "south"],
      );
  plan.furniture.forEach((f, i) =>
    add(`${f.feature}-${i}`, f.x, f.z, f.w, f.d, 0.02, f.h, "wood", 80, { part: "detail", feature: f.feature, tint: "#685841" }),
  );
  // Clear ground every few metres, for routes and for posts near the flag.
  for (let x = -inW + 1.2; x <= inW - 1; x += 2.4)
    for (let z = -inD + 1.2; z <= inD - 1; z += 2.4) navigation.push({ x: plan.x + x, z: plan.z + z });

  kit.parts = parts.map((b) => b.id!);
  kit.wings.push({ id: "hall", parts: kit.parts, bearing });
  (map.buildings ??= []).push({
    id: plan.id,
    name: plan.name,
    x: plan.x,
    z: plan.z,
    w: W,
    d: D,
    stories: 2,
    baseY: base,
    flag: plan.flag,
    ...(plan.flag ? { held: true as const } : {}),
    posts: [],
    kit,
  });
  map.boxes.push(...parts);
  return parts;
}
