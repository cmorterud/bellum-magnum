import { groundHeight, type Box, type MapDefinition } from "./map";
import { kitRubbleHeights } from "./kit-collapse";
import { kitStory, type KitBuilt } from "./house-kit";

// A kit house as a demolished ruin (docs/HOUSE_KIT.md, "pre-damaged versions"):
// built whole, then stripped the way the German pioneers left the villages of
// the Somme and Aisne in Operation Alberich (March 1917) and a year of shelling
// left them by March 1918. Roofs are gone, upper stories are gone except where
// `keepLevels` says, walls stand at uneven heights with breaches through them,
// timber partitions are burnt away and furniture is buried under brick.
//
// Everything that stays is still an ordinary kit piece with its supports, so
// later damage and collapse follow the same rules as an intact house.

export interface KitRuinOptions {
  // Stories that keep their floors; the stair to each kept story stays.
  keepLevels: number;
  seed: number;
  // Of the exterior wall bays on the top kept story: the share opened from
  // the ground (a breach you can walk through), knocked down to the sill
  // (1 m, crouch cover) and only lost their top row. The rest stand whole.
  open?: number;
  sill?: number;
  topless?: number;
  // Share of interior timber partitions burnt away entirely.
  partitions?: number;
  // Rubble mounds inside, where furniture stood, and against breaches outside.
  rubble?: number;
  // Share of the ordinary furniture (tables, beds, cupboards...) left standing
  // in the ruin, wrecked and under plaster (none unless a map asks). Hearths, ovens, counters and stalls
  // are sturdier and mostly stay.
  furniture?: number;
  // Share of the top story's ceiling bays left in place, now carried on the
  // walls under them: the boards of the loft over a ground floor that held.
  // A ceiling stops a shell bursting on top of it from reaching the room
  // below until a direct hit breaks it.
  ceiling?: number;
  // Rubble never lands near these points (flags, entrances to keep clear).
  clear?: { x: number; z: number; r: number }[];
}

export interface KitRuin {
  removed: Set<string>;
  rubble: Box[];
  lowered: string[];
}

const keep = new Set(["hearth", "oven", "counter", "stall"]);

export function ruinKitHouse(map: MapDefinition, built: KitBuilt, o: KitRuinOptions): KitRuin {
  const { building, parts } = built,
    kit = building.kit!;
  let seed = (o.seed * 7919 + 17) % 2147483647 || 1;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Furniture draws from its own stream, so how much of it is left never
  // reshapes the walls (the village's balance was measured on those).
  let furnitureSeed = (o.seed * 4271 + 911) % 2147483647 || 1;
  const furnitureRand = () => (furnitureSeed = (furnitureSeed * 16807) % 2147483647) / 2147483647;
  let ceilingSeed = (o.seed * 6007 + 433) % 2147483647 || 1;
  const ceilingRand = () => (ceilingSeed = (ceilingSeed * 16807) % 2147483647) / 2147483647;
  const ceilings: Box[] = [];
  const base = building.baseY,
    stories = building.stories,
    keepLevels = Math.max(1, Math.min(o.keepLevels, building.stories));
  const top = keepLevels - 1;
  const removed = new Set<string>(),
    lowered: string[] = [];
  const byId = new Map(parts.map((p) => [p.id!, p]));
  const furnitureSpots: { x: number; z: number; w: number; d: number }[] = [];
  const breaches: Box[] = [];

  // Routes up to stories that are going: every tread and landing of them.
  for (let level = keepLevels; level < kit.routes.length; level++)
    for (const route of kit.routes[level] ?? []) for (const id of route) removed.add(id);

  // Group wall pieces by their bay edge: "kit-<house>-wall-<level>-<axis>-<line>-<index>-<row or pier>".
  const edges = new Map<string, Box[]>();
  for (const p of parts) {
    const a = p.architecture;
    if (!a) continue;
    // The cap over the top kept story: its ceiling, or the floor of the story
    // above that went (no longer walked on).
    const cap = keepLevels < stories ? a.part === "floor" && a.level === keepLevels : a.part === "ceiling" && a.level === top;
    if (cap && ceilingRand() < (o.ceiling ?? 0)) {
      ceilings.push(p);
      continue;
    }
    if (a.part === "roof" || a.part === "ceiling") {
      removed.add(p.id!);
      continue;
    }
    if (a.part === "wall" && a.level >= building.stories) {
      removed.add(p.id!);
      continue;
    } // gables
    const pier = p.id!.includes("-corner-pier-"),
      chimney = p.id!.includes("-chimney-");
    if (pier || chimney) {
      // Corner piers and chimney stacks stand above the ruin at broken heights.
      const ceiling = keepLevels * kitStory;
      const h = chimney ? ceiling + 0.6 + rand() * 1.4 : ceiling * (0.72 + rand() * 0.3);
      if (p.h > h) {
        p.h = h;
        lowered.push(p.id!);
      }
      continue;
    }
    if (a.level > top) {
      removed.add(p.id!);
      continue;
    }
    if (a.part === "detail" && a.feature) {
      // The sturdy pieces keep the old draw from the wall stream.
      const goes = keep.has(a.feature) ? rand() < 0.3 : furnitureRand() >= (o.furniture ?? 0);
      if (goes) {
        removed.add(p.id!);
        if (a.level === 0) furnitureSpots.push({ x: p.x, z: p.z, w: p.w, d: p.d });
      }
      continue;
    }
    if (a.part === "wall" && a.level === top) {
      const key = p.id!.replace(/-[^-]+(-[ab])?$/, "");
      edges.set(key, [...(edges.get(key) ?? []), p]);
    }
  }

  const row = (p: Box) => p.architecture!.wallRow ?? 0;
  for (const pieces of edges.values()) {
    const exterior = pieces.some((p) => p.architecture!.exterior !== undefined);
    const timber = pieces.every((p) => p.kind === "wood");
    const corner = pieces.some((p) => p.architecture!.corner !== undefined);
    const opening = pieces.some((p) => p.id!.endsWith("-pier-a") || p.id!.endsWith("-pier-b"));
    const roll = rand();
    let drop: (p: Box) => boolean;
    if (!exterior) {
      // Lath partitions burn; stone spine walls lose their top course.
      drop = timber ? (roll < (o.partitions ?? 0.5) ? () => true : (p) => row(p) === 2) : roll < 0.55 ? (p) => row(p) === 2 : () => false;
    } else if (corner && roll < 0.65) {
      drop = () => false;
    } else if (opening) {
      // A door or window bay: the lintel goes, and sometimes one pier with it.
      const pier = roll < 0.25 ? (rand() < 0.5 ? "-pier-a" : "-pier-b") : "";
      drop = (p) => (row(p) === 2 && roll < 0.8) || (!!pier && p.id!.endsWith(pier));
    } else {
      const open = o.open ?? 0.12,
        sill = o.sill ?? 0.3,
        topless = o.topless ?? 0.35;
      drop =
        roll < open
          ? () => true
          : roll < open + sill
            ? (p) => row(p) >= 1
            : roll < open + sill + topless
              ? (p) => row(p) === 2
              : () => false;
      if (roll < open) breaches.push(...pieces);
    }
    for (const p of pieces) if (drop(p)) removed.add(p.id!);
  }

  // A kept ceiling rests on the top story's walls that reach up to it, as
  // floor joists do, and is as tough as a floor bay.
  const ceilingLine = base + keepLevels * kitStory;
  for (const c of ceilings) {
    c.supports = parts
      .filter(
        (q) =>
          q.architecture?.part === "wall" &&
          q.architecture.level === top &&
          !removed.has(q.id!) &&
          Math.abs((q.baseY ?? 0) + q.h - ceilingLine) < 0.05 &&
          Math.abs(q.x - c.x) < (q.w + c.w) / 2 + 0.05 &&
          Math.abs(q.z - c.z) < (q.d + c.d) / 2 + 0.05,
      )
      .map((q) => q.id!);
    c.spanSupports = [];
    c.maxHp = 140;
    c.walkable = false;
    if (!c.supports.length) removed.add(c.id!);
  }
  // Whatever lost all its supports goes too: nothing is left floating.
  for (let changed = true; changed; ) {
    changed = false;
    for (const p of parts) {
      if (removed.has(p.id!) || !p.supports?.length) continue;
      const carried = p.supports.some((s) => !removed.has(s) && (byId.has(s) || map.boxes.some((b) => b.id === s)));
      const spanned = p.spanSupports?.some((s) => !removed.has(s));
      if (!carried && !spanned) {
        removed.add(p.id!);
        changed = true;
      }
    }
  }
  for (const p of parts) {
    if (removed.has(p.id!)) continue;
    if (p.supports) p.supports = p.supports.filter((s) => !removed.has(s));
    if (p.spanSupports) p.spanSupports = p.spanSupports.filter((s) => !removed.has(s));
    // What stands has taken a year of shelling: walls start cracked.
    if (p.architecture?.part === "wall" && p.kind === "masonry" && rand() < 0.45) p.startHp = Math.round((p.maxHp ?? 180) * 0.5);
  }

  // What stands is drawn as a ruin, and a wall that lost the courses above it
  // (or the floor or roof it once carried) gets a jagged top.
  const topOf = (p: Box) => (p.baseY ?? 0) + p.h;
  const carrying = new Set<string>();
  for (const q of parts) if (!removed.has(q.id!)) for (const s of q.supports ?? []) carrying.add(s);
  for (const p of parts) {
    if (removed.has(p.id!) || !p.architecture) continue;
    const a = p.architecture,
      edge = edges.get(p.id!.replace(/-[^-]+(-[ab])?$/, ""));
    const brokenTop =
      a.part === "wall" &&
      a.level === top &&
      !!edge &&
      !carrying.has(p.id!) &&
      !p.id!.includes("-corner-pier-") &&
      !p.id!.includes("-chimney-") &&
      !edge.some((q) => q !== p && !removed.has(q.id!) && (q.baseY ?? 0) >= topOf(p) - 0.05);
    p.architecture = { ...a, ruin: true, ...(brokenTop ? { brokenTop } : {}) };
  }

  // In place: maps keep their own reference to the boxes array.
  for (let i = map.boxes.length - 1; i >= 0; i--) if (removed.has(map.boxes[i].id!)) map.boxes.splice(i, 1);
  built.parts = parts.filter((p) => !removed.has(p.id!));
  const alive = (id: string) => !removed.has(id);
  kit.parts = kit.parts.filter(alive);
  kit.survivors = kit.survivors.filter(alive);
  kit.wings = kit.wings.map((w) => ({ ...w, parts: w.parts.filter(alive), bearing: w.bearing.filter(alive) }));
  kit.routes = kit.routes.slice(0, keepLevels).map((routes) => routes.map((r) => r.filter(alive)));
  kit.floors = kit.floors.slice(0, keepLevels).map((f) => f.filter(alive));
  const floorTop = base + top * kitStory + 0.5;
  kit.windows = kit.windows.filter((w) => w.level <= top);
  kit.doorways = kit.doorways.filter((d) => (d.y ?? base) <= floorTop);
  building.posts = building.posts.filter((p) => (p.y ?? base) <= floorTop);
  building.stories = keepLevels;

  // Raised navigation nodes need something still under them.
  const inside = (x: number, z: number) =>
    Math.abs(x - building.x) < building.w / 2 + 0.5 && Math.abs(z - building.z) < building.d / 2 + 0.5;
  const walkable = built.parts.filter((p) => p.walkable);
  const nav = (map.navigationPoints ??= []);
  for (let i = nav.length - 1; i >= 0; i--) {
    const n = nav[i];
    if (n.y === undefined || !inside(n.x, n.z)) continue;
    if (
      !walkable.some(
        (p) => Math.abs(n.x - p.x) <= p.w / 2 + 0.3 && Math.abs(n.z - p.z) <= p.d / 2 + 0.3 && Math.abs((p.baseY ?? 0) + p.h - n.y!) < 0.45,
      )
    )
      nav.splice(i, 1);
  }

  // Rubble: brick and roof tile heaped where furniture stood, and spilled out
  // through the breaches. One fallen story gives knee cover, two give more.
  const rubble: Box[] = [];
  const tier = Math.min(kitRubbleHeights.length - 1, stories - keepLevels);
  // Distance from a point to the mound's footprint: doorways keep a soldier's
  // width of clear floor, window landings a little less.
  const gap = (q: { x: number; z: number }, x: number, z: number, w: number, d: number) =>
    Math.hypot(Math.max(0, Math.abs(q.x - x) - w / 2), Math.max(0, Math.abs(q.z - z) - d / 2));
  const clear = (x: number, z: number, w: number, d: number) =>
    !(o.clear ?? []).some((c) => Math.hypot(c.x - x, c.z - z) < c.r) &&
    !kit.doorways.some((q) => gap(q, x, z, w, d) < 0.9) &&
    !kit.entrances.some((q) => gap(q, x, z, w, d) < 1.1) &&
    !kit.windows.some((q) => q.level === 0 && gap(q, x, z, w, d) < 0.7) &&
    !map.boxes.some(
      (b) =>
        b.kind !== "rubble" &&
        !b.walkable &&
        Math.abs(b.x - x) < (b.w + w) / 2 + 0.15 &&
        Math.abs(b.z - z) < (b.d + d) / 2 + 0.15 &&
        (b.baseY ?? 0) < base + 2,
    ) &&
    !rubble.some((b) => Math.abs(b.x - x) < (b.w + w) / 2 + 0.6 && Math.abs(b.z - z) < (b.d + d) / 2 + 0.6);
  const heap = (x: number, z: number, w: number, d: number, h: number) => {
    // Nudge the mound off the walls if it doesn't fit where it fell.
    const nudge = [
      [0, 0],
      [0.6, 0],
      [-0.6, 0],
      [0, 0.6],
      [0, -0.6],
      [0.5, 0.5],
      [-0.5, 0.5],
      [0.5, -0.5],
      [-0.5, -0.5],
    ].find(([dx, dz]) => clear(x + dx, z + dz, w, d));
    if (!nudge) return;
    x += nudge[0];
    z += nudge[1];
    const b: Box = {
      id: "kit-" + building.id + "-ruin-rubble-" + rubble.length,
      x,
      z,
      w,
      d,
      h,
      baseY: Math.max(base, groundHeight(x, z, map)) - 0.03,
      kind: "rubble",
      walkable: true,
      maxHp: 180,
      ...(style ? { rubbleStyle: style } : {}),
    };
    rubble.push(b);
  };
  const budget = o.rubble ?? 4;
  const style = parts.find((p) => p.architecture?.style)?.architecture!.style;
  // Then the ground-floor bays, in a shuffled order, for houses with little furniture.
  const bays = built.parts
    .filter((p) => p.architecture?.part === "floor" && p.architecture.level === 0)
    .map((p) => ({ x: p.x, z: p.z, w: 0, d: 0, k: rand() }))
    .sort((a, b) => a.k - b.k);
  for (const f of [...furnitureSpots, ...bays]) {
    if (rubble.length >= budget) break;
    heap(f.x, f.z, Math.max(1.25, f.w) + tier * 0.35, Math.max(1.05, f.d) + tier * 0.35, kitRubbleHeights[tier] + rand() * 0.12);
  }
  for (const p of breaches) {
    if (rubble.length >= budget + 2) break;
    const alongX = p.w > p.d,
      out = p.architecture!.exterior ?? 1;
    const x = p.x + (alongX ? 0 : out * 1.1),
      z = p.z + (alongX ? out * 1.1 : 0);
    heap(x, z, alongX ? 2 : 1.3, alongX ? 1.3 : 2, 0.45 + rand() * 0.15);
  }
  map.boxes.push(...rubble);
  return { removed, rubble, lowered };
}
