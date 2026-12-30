import { groundHeight, type Box, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { hinge } from "./ypres-bend-point";
import { deeperBy, layoutOf } from "./ypres-layout";
import type { Destructible } from "./destruction";
import { buildKitHouse, kitBay, type KitPlan } from "./house-kit";
import { bakery, cottage } from "./house-kit-plans";
import { ruinKitHouse } from "./kit-ruin";
import { pillboxParts, pillboxSite, pillboxWays } from "./pillbox";
import { gable, gableTop } from "./set-piece-shapes";

export interface Landmark extends Vec {
  id: string;
  name: string;
  kind: "farmhouse" | "woodland" | "gunpit" | "bunker" | "relay";
  radius: number;
}
export function buildLandmarks(map: MapDefinition): {
  landmarks: Landmark[];
  parts: Box[];
} {
  const parts: Box[] = [],
    landmarks: Landmark[] = [];
  const { gap, widen, widened, bent } = layoutOf(map);
  // Keep complete soldier-width clearance around every existing low trench lane.
  const place = (b: Box, low = false): Box | undefined => {
    const ys: number[] = [];
    for (let x = b.x - b.w / 2 - 0.7; x <= b.x + b.w / 2 + 0.7 + 0.001; x += 0.4)
      for (let z = b.z - b.d / 2 - 0.7; z <= b.z + b.d / 2 + 0.7 + 0.001; z += 0.4) ys.push(groundHeight(x, z, map));
    if ((!low && Math.min(...ys) < 1.9) || Math.max(...ys) - Math.min(...ys) > (low ? 0.9 : 0.55)) return;
    if (map.boxes.some((q) => Math.abs(q.x - b.x) < (q.w + b.w) / 2 + 0.4 && Math.abs(q.z - b.z) < (q.d + b.d) / 2 + 0.4)) return;
    const bottom = Math.min(...ys) - 0.04;
    return {
      ...b,
      baseY: bottom,
      h: b.h + groundHeight(b.x, b.z, map) - bottom,
    };
  };
  const house = (c: Vec) => {
    const boxes: Box[] = [];
    const wall = (id: string, x: number, z: number, w: number, d: number, h: number, kind: Box["kind"] = "masonry") => {
      const p = place({
        id: `landmark-A-${id}`,
        landmark: "A",
        x: c.x + x,
        z: c.z + z,
        w,
        d,
        h,
        kind,
      });
      if (p) boxes.push(p);
    };
    for (const z of [-3.5, 3.5])
      for (const x of [-3, -1, 1, 3]) {
        if ((z < 0 && x === 1) || (z > 0 && x === -1)) continue; // two broad ruined doorways
        wall(`wall-${x}-${z}`, x, z, 1.8, 0.48, x === -3 ? 1.8 : x === 3 ? 0.9 : 1.25);
      }
    for (const x of [-4, 4])
      for (const z of [-2.4, 0, 2.4]) {
        if (x === 4 && z === 0) continue;
        wall(`end-${x}-${z}`, x, z, 0.48, 1.8, z === 0 ? 2.1 : 1.1);
      }
    wall("chimney", -2.7, 2.3, 1.1, 1.1, 4.8);
    for (const x of [-3.4, 3.4]) wall(`timber-${x}`, x, 1, 0.22, 0.25, 2.9, "wood");
    return boxes;
  };
  const choices = [
    { x: -32, z: -45 },
    { x: -32, z: -53 },
    { x: -33, z: -49 },
    { x: -32, z: -39 },
  ].map(widened);
  const selected = choices.map((c) => ({ c, parts: house(c) })).sort((a, b) => b.parts.length - a.parts.length)[0];
  landmarks.push({
    id: "A",
    // A British name for a ruin behind the British line (the Hanebeek itself
    // runs behind the German one, past Frezenberg).
    name: "Plum Farm",
    kind: "farmhouse",
    radius: 6,
    ...selected.c,
  });
  parts.push(...selected.parts);
  const houseSupports = selected.parts.filter((b) => ["landmark-A-end--4-0", "landmark-A-timber--3.4"].includes(b.id!));
  if (houseSupports.length === 2)
    parts.push({
      id: "landmark-A-roof",
      landmark: "A",
      kind: "wood",
      x: selected.c.x - 3,
      z: selected.c.z,
      w: 2.5,
      d: 3.6,
      h: 0.18,
      baseY: Math.min(...houseSupports.map((b) => (b.baseY ?? 0) + b.h)) - 0.05,
      supports: houseSupports.map((b) => b.id!),
    });

  // Copse and gun pit stand just out past each side's wire, in front of the
  // flag they name: shifted with the lines rather than stretched into the
  // middle of no man's land (src/ypres-layout.ts).
  // The old copse out past the British wire stays as cover in no man's land.
  const wood = bent({ x: -13 - (gap * 3) / 4, z: 46 });
  for (const [i, [dx, dz]] of [
    [-3, -3],
    [0, -4],
    [3, -1],
    [-2, 1],
    [1, 3],
    [4, 4],
    [-4, 4],
  ].entries()) {
    const tree = place(
      {
        id: `tree-landmark-B-${i}`,
        landmark: "B",
        kind: "tree",
        x: wood.x + dx,
        z: wood.z + dz,
        w: 0.75,
        d: 0.75,
        h: 3.2 + (i % 3) * 1.7,
        treeStyle: i % 2 ? "bare" : "snapped",
      },
      true,
    );
    if (tree) parts.push(tree);
  }
  for (const [i, dx] of [-2, 2].entries()) {
    const log = place(
      {
        id: `landmark-B-log-${i}`,
        landmark: "B",
        kind: "log",
        x: wood.x + dx,
        z: wood.z + 1,
        w: 2.7,
        d: 0.6,
        h: 0.6,
      },
      true,
    );
    if (log) parts.push(log);
  }

  // Stump Wood: what is left of a spinney just behind the British front
  // trench at flag B, snapped trunks round the flag (2026-12-08: the flag's
  // name used to belong to the copse out in no man's land).
  const flagB = map.sectors.find((s) => s.id === "B");
  if (flagB) {
    const stumps = [
      [-9, 4],
      [-11, -2],
      [-8, 9],
      [-13, 6],
      [-7, -6],
      [-12, 11],
      [-15, 1],
      [-10, -9],
      [-6, 12],
      [-14, -5],
      [-16, 8],
      [-5, 7],
      [-17, -2],
      [-7, 15],
    ] as const;
    let planted = 0;
    for (const [i, [dx, dz]] of stumps.entries()) {
      const tree = place({
        id: `tree-landmark-B-wood-${i}`,
        landmark: "B",
        kind: "tree",
        x: flagB.x + dx,
        z: flagB.z + dz,
        w: 0.8,
        d: 0.8,
        h: 4.2 + (i % 3) * 1.9,
        treeStyle: i % 3 === 1 ? "bare" : "snapped",
      });
      if (tree) {
        parts.push(tree);
        planted++;
      }
    }
    landmarks.push({ id: "B", name: "Stump Wood", kind: "woodland", radius: 7, x: flagB.x - 10, z: flagB.z + 2 });
    void planted;
  }

  // The sandbagged field gun out in no man's land, the wreck of an old
  // emplacement (once called Beck House; Beck House now stands where it
  // stood, behind the German line).
  const pit = bent({ x: 9 + gap, z: -35 });
  for (const [i, [x, z, w, d]] of [
    [-3, 0, 0.7, 2.4],
    [-2, -2.6, 2, 0.7],
    [1, -3, 2.2, 0.7],
    [3, 1.8, 0.7, 2],
    [-1, 3, 2.2, 0.7],
  ].entries()) {
    const p = place(
      {
        id: `landmark-C-bags-${i}`,
        landmark: "pit",
        kind: "sandbag",
        x: pit.x + x,
        z: pit.z + z,
        w,
        d,
        h: 0.85,
      },
      true,
    );
    if (p) parts.push(p);
  }
  const gun = place(
    {
      id: "landmark-C-gun",
      landmark: "pit",
      kind: "gun",
      ...pit,
      w: 3.3,
      d: 1.8,
      h: 1.6,
    },
    true,
  );
  if (gun) parts.push(gun);

  // `open`: piers only, no side walls, so men crossing between the trenches
  // round it instead of fetching up in the pockets between wall and pier.
  const bunker = (c: Vec, flag = "D", id = "D", open = false) => {
    const boxes: Box[] = [];
    for (const [i, [x, z, w, d, h]] of [
      [-2.7, -2.6, 1.3, 1.2, 2.7],
      [-2.7, 2.6, 1.3, 1.2, 2.7],
      [-2.7, 0, 1.3, 1.6, 1.1],
      [2.8, -2.5, 1, 1.5, 2.3],
      [2.8, 2.5, 1, 1.5, 1.5],
      [0, -3.2, 2.8, 0.9, 2.6],
      [0, 3.2, 2.8, 0.9, 1.8],
    ].entries()) {
      if (open && i >= 5) continue;
      const p = place({
        id: `landmark-${id}-concrete-${i}`,
        landmark: flag,
        kind: "concrete",
        x: c.x + x,
        z: c.z + z,
        w,
        d,
        h,
      });
      if (p) boxes.push(p);
    }
    return boxes;
  };
  // A concrete pillbox (a German MEBU) built into the ground just behind a
  // front-trench flag, the best of the sites near it, with its slab roof.
  const crumbled = (flag: string, id: string, sites: Vec[], open = false) => {
    // An open pillbox keeps 2 m of bank between it and any trench, so a man
    // climbing out beside it is not walled in.
    const banked = (c: Vec) => {
      for (let x = c.x - 5.2; x <= c.x + 5.2; x += 0.5)
        for (let z = c.z - 4.4; z <= c.z + 4.4; z += 0.5) if (groundHeight(x, z, map) < 1.9) return false;
      return true;
    };
    const site = sites
      .filter((c) => !open || banked(c))
      .map((c) => ({ c, parts: bunker(c, flag, id, open) }))
      .sort((a, b) => b.parts.length - a.parts.length)[0];
    if (!site) return null;
    parts.push(...site.parts);
    const supports = site.parts.filter((b) => b.h > 2.2);
    if (supports.length >= 2)
      parts.push({
        id: `landmark-${id}-roof`,
        landmark: flag,
        kind: "concrete",
        ...site.c,
        w: 6.4,
        d: 4.8,
        h: 0.42,
        baseY: Math.min(...supports.map((b) => (b.baseY ?? 0) + b.h)) - 0.05,
        supports: supports.map((b) => b.id!),
      });
    return site.c;
  };
  // The deeper Ypres has them closed (src/pillbox.ts), at the best site nearest the first one asked for.
  const closed = (flag: string, id: string, sites: Vec[], facing: 1 | -1 = -1) => {
    const ok = sites.map((c) => ({ c, site: pillboxSite(map, c, [...map.boxes, ...parts]) })).filter((s) => s.site);
    const best = ok.sort(
      (a, b) =>
        a.site!.level -
        b.site!.level +
        (Math.hypot(a.c.x - sites[0].x, a.c.z - sites[0].z) - Math.hypot(b.c.x - sites[0].x, b.c.z - sites[0].z)) * 0.05,
    )[0];
    if (!best) return null;
    parts.push(...pillboxParts(best.c, flag, id, facing, best.site!.floor, lowestUnder));
    (map.pillboxes ??= []).push({ id, flag, x: best.c.x, z: best.c.z, facing });
    (map.navigationPoints ??= []).push(...pillboxWays(best.c, facing));
    return best.c;
  };
  const lowestUnder = (b: Vec & { w: number; d: number }) => {
    let low = Infinity;
    for (const dx of [-0.5, 0, 0.5])
      for (const dz of [-0.5, 0, 0.5]) low = Math.min(low, groundHeight(b.x + dx * b.w, b.z + dz * b.d, map));
    return low;
  };
  const grid = (x0: number, x1: number, z0: number, z1: number) => {
    const out: Vec[] = [];
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) out.push({ x: widen(x), z });
    return out;
  };
  // C and D: the German front trench's two bays, each marked by its pillbox.
  // Potsdam and Vampir were strongpoints on this stretch of the German line.
  const potsdam = map.layoutRear
    ? closed("C", "C", near(map.layoutBend ? { x: 32, z: -38 } : { x: 55, z: -25 }, 1))
    : gap
      ? crumbled("C", "C", grid(31, 37, -46, -24), true)
      : null;
  landmarks.push(
    potsdam
      ? { id: "C", name: "Potsdam", kind: "bunker", radius: 5, ...potsdam }
      : { id: "C", name: "Potsdam", kind: "gunpit", radius: 5, ...pit },
  );
  const vampir = map.layoutRear ? closed("D", "D", near({ x: 57, z: 55 }, 1)) : crumbled("D", "D", grid(31, 35, 35, 48));
  landmarks.push({ id: "D", name: "Vampir", kind: "bunker", radius: 5, ...(vampir ?? { x: widen(33), z: 41 }) });
  if (map.layoutRear) landmarks.push(...depthLandmarks(map, parts, place, closed));
  return { landmarks, parts };
}
export const isStructure = (b: Box) =>
  ["masonry", "concrete", "gun"].includes(b.kind) || (b.kind === "wood" && !!b.landmark && !b.farmProp);
// Persistent, low collision pieces. No recursive rubble generation or tall
// invisible walls; loose visual fragments are handled separately by the renderer.
export function collapsedStructureParts(map: MapDefinition, object: Destructible): Box[] {
  const b = object.original,
    alongX = b.w >= b.d;
  const result: Box[] = [];
  for (let i = 0; i < 2; i++) {
    const x = b.x + (alongX ? (i - 0.5) * Math.min(b.w * 0.45, 1.2) : 0),
      z = b.z + (!alongX ? (i - 0.5) * Math.min(b.d * 0.45, 1.2) : 0);
    const w = alongX ? Math.min(1.35, b.w * 0.62) : Math.max(0.55, b.w),
      d = alongX ? Math.max(0.55, b.d) : Math.min(1.35, b.d * 0.62);
    const ys = [
      groundHeight(x, z, map),
      groundHeight(x - w / 2, z, map),
      groundHeight(x + w / 2, z, map),
      groundHeight(x, z - d / 2, map),
      groundHeight(x, z + d / 2, map),
    ];
    if (Math.max(...ys) - Math.min(...ys) > 0.45) continue;
    result.push({
      id: `rubble-${b.id}-${i}`,
      landmark: b.landmark,
      kind: "rubble",
      x,
      z,
      w,
      d,
      h: Math.min(0.95, 0.42 + b.h * 0.08 + i * 0.12),
      baseY: Math.min(...ys) - 0.03,
    });
  }
  return result;
}

type Place = (b: Box, low?: boolean) => Box | undefined;
type Pillbox = (flag: string, id: string, sites: Vec[]) => Vec | null;

// Where a kit house fits on firm, level ground clear of everything already
// placed: the first candidate whose whole footprint (and a pace round it)
// stands on the bank within 0.6 m of level.
export function kitSite(map: MapDefinition, plan: KitPlan, turns: 0 | 1 | 2 | 3, candidates: Vec[], others: Box[]) {
  const odd = turns % 2 === 1;
  const w = (odd ? plan.bays.z : plan.bays.x) * kitBay,
    d = (odd ? plan.bays.x : plan.bays.z) * kitBay;
  for (const c of candidates) {
    const ys: number[] = [];
    for (let x = c.x - w / 2 - 1; x <= c.x + w / 2 + 1.001; x += 0.5)
      for (let z = c.z - d / 2 - 1; z <= c.z + d / 2 + 1.001; z += 0.5) ys.push(groundHeight(x, z, map));
    if (Math.min(...ys) < (map.terrain?.bankHeight ?? 0) - 0.3 || Math.max(...ys) - Math.min(...ys) > 0.6) continue;
    if ([...map.boxes, ...others].some((q) => Math.abs(q.x - c.x) < (q.w + w) / 2 + 0.6 && Math.abs(q.z - c.z) < (q.d + d) / 2 + 0.6))
      continue;
    return { ...c, w, d, baseY: Math.max(...ys) };
  }
  return null;
}

const near = (c: Vec, reach: number, step = 1) => {
  const out: Vec[] = [{ ...c }];
  for (let r = step; r <= reach; r += step)
    for (let dx = -r; dx <= r; dx += step)
      for (let dz = -r; dz <= r; dz += step) if (Math.max(Math.abs(dx), Math.abs(dz)) === r) out.push({ x: c.x + dx, z: c.z + dz });
  return out;
};

// Behind the German line on the deeper Ypres (MapDefinition.layoutRear): the
// attack's later objectives, each a building nothing else on the field looks
// like, so a man can steer by it from the British jump-off trench.
//   E Beck House: a red-brick Flemish farmhouse in ruins, its chimney still
//     standing, with a pillbox poured in front of it facing the British.
//   F Borry Farm: two low grey pillboxes in what was the farmyard, inside
//     the stumps of its brick walls.
//   G Frezenberg: the village on its rise, the broken tower of its church
//     standing 12 m, the tallest thing on the battlefield.
// Beck House and Borry Farm were German strongpoints east of Frezenberg in
// the summer of 1917; the map puts them on the German support line.
export function depthLandmarks(map: MapDefinition, parts: Box[], place: Place, pillbox: Pillbox): Landmark[] {
  const landmarks: Landmark[] = [];
  // On the longer Ypres it all stands further back.
  const { farms, villages } = deeperBy(map.layoutRear);
  const kitHouse = (
    flag: string,
    id: string,
    name: string,
    plan: KitPlan,
    turns: 0 | 1 | 2 | 3,
    at: Vec,
    style: string,
    seed: number,
    clear: Vec[],
  ) => {
    const site = kitSite(map, plan, turns, near(at, 6), parts);
    if (!site) return null;
    const built = buildKitHouse(map, plan, { id, name, x: site.x, z: site.z, baseY: site.baseY, turns, style, flag, variant: seed });
    ruinKitHouse(map, built, {
      keepLevels: 1,
      open: 0.2,
      sill: 0.35,
      topless: 0.35,
      rubble: 3,
      partitions: 0.5,
      seed,
      clear: clear.map((c) => ({ ...c, r: 3.2 })),
    });
    for (const part of built.parts) part.landmark = flag;
    // The ruin's rubble belongs to the landmark as well.
    for (const b of map.boxes) if (!b.landmark && b.id?.startsWith(`kit-${id}-`)) b.landmark = flag;
    return site;
  };

  // E: Beck House.
  const beck = kitHouse("E", "ypres-beck-house", "Beck House", cottage, 1, { x: 80 + farms, z: -37 }, "flanders-brick", 41, []);
  if (beck) {
    // The flag stands in the farmyard on the house's south side: its ring
    // takes in the ruin's south rooms and the yard, open to the sky.
    landmarks.push({ id: "E", name: "Beck House", kind: "farmhouse", radius: 7, x: beck.x, z: beck.z - beck.d / 2 - 3.5 });
    // Far enough out for its door, at the back, to open on the yard and not on the house.
    pillbox("E", "E", farms ? near({ x: beck.x - 15, z: beck.z - 3 }, 2) : near({ x: beck.x - 12, z: beck.z - 3 }, map.layoutBend ? 5 : 1));
  }

  // F: Borry Farm. Two pillboxes stand in the farmyard, the flag between and behind them.
  {
    const c = { x: 84 + farms, z: 46 };
    pillbox("F", "F0", near({ x: c.x - 3, z: c.z - 4 }, 2));
    pillbox("F", "F1", near({ x: c.x - 3, z: c.z + 4 }, 1));
    // The farmyard's brick walls, broken to stumps with wide gaps.
    for (const [i, [dx, dz, w, d, h]] of [
      [-9, -2, 0.45, 5, 1.1],
      [-9, 6, 0.45, 3, 0.7],
      [-3, -10, 4, 0.45, 1.3],
      [5, -9.5, 3, 0.45, 0.8],
      [9.5, 2, 0.45, 4, 1.2],
      [3, 10, 5, 0.45, 0.9],
    ].entries()) {
      const wall = place({ id: `landmark-F-wall-${i}`, landmark: "F", kind: "masonry", x: c.x + dx, z: c.z + dz, w, d, h });
      if (wall) parts.push(wall);
    }
    landmarks.push({ id: "F", name: "Borry Farm", kind: "bunker", radius: 7, ...c });
  }

  // G: Frezenberg, round its square.
  const square = { x: 110 + villages, z: 0 };
  const clear = [square];
  // The church west of the square's south side: the tower stump facing the
  // British line, the roofless nave running east behind it.
  const tower = { x: 102 + villages, z: -13 };
  for (const [i, [dx, dz, w, d, h]] of [
    [-1.3, -1.3, 1.3, 1.3, 12],
    [1.3, -1.3, 1.3, 1.3, 9.6],
    [-1.3, 1.3, 1.3, 1.3, 10.8],
    [1.3, 1.3, 1.3, 1.3, 6.8],
    [0, -1.6, 1.3, 0.6, 7.6],
    [-1.6, 0, 0.6, 1.3, 8.4],
  ].entries()) {
    const pier = place({ id: `landmark-G-tower-${i}`, landmark: "G", kind: "masonry", x: tower.x + dx, z: tower.z + dz, w, d, h }, true);
    if (pier) parts.push(pier);
  }
  for (const [i, [dx, dz, w, d, h]] of [
    [6, -4, 6, 0.6, 3.6],
    [12.5, -4, 4, 0.6, 2.2],
    [6, 4, 5, 0.6, 2.6],
    [12, 4, 3, 0.6, 3.9],
    [9, 0, 1.6, 1.4, 0.7],
  ].entries()) {
    const wall = place(
      { id: `landmark-G-nave-${i}`, landmark: "G", kind: i === 4 ? "rubble" : "masonry", x: tower.x + dx, z: tower.z + dz, w, d, h },
      true,
    );
    if (wall) parts.push(wall);
  }
  // The nave's east wall still stands to its gable, with the great window in
  // it and nothing behind but sky (src/set-piece-shapes.ts): the last thing
  // of the village's a man coming over from the British line sees whole.
  {
    const at = { x: tower.x + 15.5, z: tower.z },
      { half, light, sill, headFoot } = gable,
      pier = half - light,
      off = (half + light) / 2;
    const wall = (part: string, dz: number, d: number, h: number) =>
      place({ id: `landmark-G-gable-${part}`, landmark: "G", kind: "masonry", x: at.x, z: at.z + dz, w: 0.8, d, h }, true);
    const north = wall("north", -off, pier, gableTop(-light - 0.01)),
      south = wall("south", off, pier, gableTop(light)),
      foot = wall("sill", 0, light * 2, sill);
    if (north && south && foot) {
      parts.push(north, south, foot);
      parts.push({
        ...foot,
        id: "landmark-G-gable-head",
        baseY: foot.baseY! + headFoot,
        h: gable.top - headFoot,
        supports: [north.id!, south.id!],
      });
    }
  }
  kitHouse("G", "ypres-frezenberg-cottage", "Frezenberg cottage", cottage, 0, { x: 103 + villages, z: 13 }, "flanders-brick", 53, clear);
  kitHouse("G", "ypres-frezenberg-bakery", "Frezenberg bakery", bakery, 2, { x: 116 + villages, z: 13 }, "flanders-brick-dark", 59, clear);
  kitHouse("G", "ypres-frezenberg-north", "Frezenberg farm", cottage, 3, { x: 111 + villages, z: -29 }, "flanders-brick-dark", 61, clear);
  // Square cover: the well, a cart and a sandbagged post.
  for (const [i, [dx, dz, w, d, h, kind]] of (
    [
      [3, -3, 1.4, 1.4, 0.9, "masonry"],
      [-4, 4, 3, 0.7, 0.75, "sandbag"],
      [5, 4, 2.6, 1.4, 1.1, "wood"],
    ] as const
  ).entries()) {
    const prop = place({ id: `landmark-G-square-${i}`, landmark: "G", kind, x: square.x + dx, z: square.z + dz, w, d, h }, true);
    if (prop) parts.push(prop);
  }
  landmarks.push({ id: "G", name: "Frezenberg", kind: "farmhouse", radius: 10, ...square });
  // Two pillboxes on the brow of the rise either side of the village: the last line.
  pillbox("G", "G0", near({ x: 101 + villages, z: -21 }, 3));
  pillbox("G", "G1", near({ x: 101 + villages, z: 0 }, 3));

  // Behind the British line, the same depth turned about the centre (every
  // mode uses the whole field, Cody 2026-12-08): a farm and a cluster on the
  // support line and a village in the rear, each at the distance of its
  // German counterpart and each a shape of its own.
  //   I Cross Roads Farm: a brick farmhouse in ruins behind a sandbagged
  //     breastwork facing east.
  //   J Mill Cottages: the stump of a brick tower mill beside a cottage.
  //   H Wieltje: the village round its square, the brewery chimney standing
  //     15 m over it.
  const cross = kitHouse(
    "I",
    "ypres-cross-roads-farm",
    "Cross Roads Farm",
    cottage,
    3,
    { x: -80 - farms, z: 37 },
    "flanders-brick-dark",
    43,
    [],
  );
  if (cross) {
    landmarks.push({ id: "I", name: "Cross Roads Farm", kind: "farmhouse", radius: 7, x: cross.x, z: cross.z + cross.d / 2 + 3.5 });
    // Laid in courses of single bags, as the trenches' own walls are.
    for (const [i, [dx, dz, w, d]] of [
      [0, -3, 1.2, 4],
      [0, 2.5, 1.2, 3.5],
      [-1.5, 5, 3, 1.2],
    ].entries()) {
      const long = Math.max(w, d),
        n = Math.round(long / 1.1);
      for (let k = 0; k < n; k++) {
        const off = -long / 2 + (k + 0.5) * (long / n);
        const bag = place({
          id: `landmark-I-breastwork-${i}-${k}`,
          landmark: "I",
          kind: "sandbag",
          x: cross.x + cross.w / 2 + 4.5 + dx + (w > d ? off : 0),
          z: cross.z + dz + (w > d ? 0 : off),
          w: w > d ? long / n : 0.7,
          d: w > d ? 0.7 : long / n,
          h: 1.3,
        });
        if (bag) parts.push(bag);
      }
    }
  }
  const mill = { x: -84 - farms, z: -46 };
  const millSite = near(mill, 4).find((c) =>
    [
      [0, 0],
      [-1.6, -1.6],
      [1.6, -1.6],
      [-1.6, 1.6],
      [1.6, 1.6],
    ].every(([dx, dz]) => !!place({ id: "probe", kind: "masonry", x: c.x - 6 + dx, z: c.z - 4 + dz, w: 1.6, d: 1.6, h: 7 })),
  );
  if (millSite) {
    // The tower: four thick brick piers in a ring, broken off at different heights.
    const t = { x: millSite.x - 6, z: millSite.z - 4 };
    for (const [i, [dx, dz, h]] of [
      [-1.6, -1.6, 8.5],
      [1.6, -1.6, 6.2],
      [-1.6, 1.6, 7.4],
      [1.6, 1.6, 4.6],
      [0, -2, 5.4],
      [-2, 0, 3.8],
    ].entries()) {
      const pier = place({
        id: `landmark-J-mill-${i}`,
        landmark: "J",
        kind: "masonry",
        x: t.x + dx,
        z: t.z + dz,
        w: i > 3 ? 1.4 : 1.5,
        d: i > 3 ? 0.9 : 1.5,
        h,
      });
      if (pier) parts.push(pier);
    }
    kitHouse(
      "J",
      "ypres-mill-cottage",
      "Mill Cottages",
      cottage,
      0,
      { x: millSite.x + 5, z: millSite.z + (farms ? 9 : 5) },
      "flanders-brick",
      47,
      [millSite],
    );
    landmarks.push({ id: "J", name: "Mill Cottages", kind: "farmhouse", radius: 7, ...millSite });
  }
  const wieltje = { x: -110 - villages, z: 0 };
  const wClear = [wieltje];
  const chimney = { x: -102 - villages, z: 13 };
  for (const [i, [dx, dz, w, d, h]] of [
    [0, 0, 1.7, 1.7, 15],
    [-1.6, 0, 1.4, 3.2, 2.6],
    [1.6, 0, 1.4, 3.2, 3.4],
    [0, -2.4, 4.6, 0.6, 3.1],
    [0, 2.4, 3, 0.6, 2],
  ].entries()) {
    const part = place(
      { id: `landmark-H-brewery-${i}`, landmark: "H", kind: "masonry", x: chimney.x + dx, z: chimney.z + dz, w, d, h },
      true,
    );
    if (part) parts.push(part);
  }
  kitHouse("H", "ypres-wieltje-cottage", "Wieltje cottage", cottage, 2, { x: -103 - villages, z: -13 }, "flanders-brick-dark", 67, wClear);
  kitHouse("H", "ypres-wieltje-inn", "Wieltje inn", bakery, 0, { x: -116 - villages, z: -13 }, "flanders-brick", 71, wClear);
  kitHouse("H", "ypres-wieltje-south", "Wieltje farm", cottage, 1, { x: -111 - villages, z: 29 }, "flanders-brick", 73, wClear);
  for (const [i, [dx, dz, w, d, h, kind]] of (
    [
      [-3, 3, 1.4, 1.4, 0.9, "masonry"],
      [4, -4, 3, 0.7, 0.75, "sandbag"],
      [-5, -4, 2.6, 1.4, 1.1, "wood"],
    ] as const
  ).entries()) {
    const prop = place({ id: `landmark-H-square-${i}`, landmark: "H", kind, x: wieltje.x + dx, z: wieltje.z + dz, w, d, h }, true);
    if (prop) parts.push(prop);
  }
  landmarks.push({ id: "H", name: "Wieltje", kind: "farmhouse", radius: 10, ...wieltje });

  // K: the middle of no man's land, where the drowned Hanebeek ran under the
  // old road: the brick abutments of its culvert, both still standing waist
  // high, and the rubble of the arch between them.
  const brook = map.layoutBend ? hinge : { x: 8.5, z: -4 };
  for (const [i, [dx, dz, w, d, h, kind]] of (
    [
      [-3.2, 0, 1.2, 3.6, 1.2, "masonry"],
      [3.2, 0.4, 1.2, 3.2, 1.0, "masonry"],
      [0.4, 2.6, 2, 1.2, 0.5, "rubble"],
      [-0.6, -2.8, 1.6, 1, 0.45, "rubble"],
      [-4.4, 2.6, 0.8, 1.4, 0.8, "masonry"],
      [4.6, -2.2, 0.8, 1.2, 0.6, "masonry"],
    ] as const
  ).entries()) {
    const part = place({ id: `landmark-K-culvert-${i}`, landmark: "K", kind, x: brook.x + dx, z: brook.z + dz, w, d, h }, true);
    if (part) parts.push(part);
  }
  landmarks.push({ id: "K", name: "Hanebeek Culvert", kind: "gunpit", radius: 6, ...brook });
  return landmarks;
}
