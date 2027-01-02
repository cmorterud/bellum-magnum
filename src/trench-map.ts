import { mineMoment } from "./mine-moment";
import type { MomentPlan } from "./moment-plan";
import { buildFarmFront, farmDrainage } from "./farm-front";
import { feldbahnWagons } from "./german-line";
import { buildLandmarks } from "./landmarks";
import { cutPoints } from "./covered-cut";
import { buildTrenchBanks } from "./trench-banks";
import { lazyMap, onceWork } from "./lazy-map";
import { finish, type Work } from "./engine/sliced-work";
import { vegetationFor } from "./vegetation";
import {
  groundHeight,
  type MapDefinition,
  type Ramp,
  type TerrainRect,
  type Box,
  type TrenchLine,
  type CommunicationRoute,
  type WireSegment,
} from "./map";
import type { Vec } from "./engine/vec";
import { buildTrenchRelief, buildTrenchElevation } from "./terrain-relief";
import { cutHanebeek, hanebeek } from "./ypres-flood";
import { deeperBy, stretchOf, widenBy, widenedBy, straightRear, ypresFront, ypresWiden } from "./ypres-layout";
import type { YpresBend } from "./ypres-bend";
import { rearCuts, rearDug, rearGround, rearStanding } from "./ypres-rear";
import { hinge } from "./ypres-bend-point";
import { laneDistance, ypresFieldRules, ypresFieldStanding, ypresFieldTerrain, bentLanes, ypresLanes } from "./ypres-field";

// Ypres, built with its lines `gap` metres further out than the coordinates
// below were authored in, and `rear` metres more ground behind each side's
// lines (src/ypres-layout.ts).
// Yields between its long steps, so the page can build it in slices (src/lazy-map.ts).
// `bend` carries it all onto the bent front (src/ypres-bend.ts).
export function* buildTrenchMapWork(gap: number, rear = 0, bend?: YpresBend): Work<MapDefinition> {
  const widen = widenBy(gap),
    straight = widenedBy(gap),
    bent = bend ? bend.point : <T extends Vec>(p: T): T => p,
    widened = <T extends Vec>(p: T): T => bent(straight(p));
  const bankHeight = 2.4;
  const ways = bend?.dugWays(bankHeight);
  const spawnDistance = widen(60),
    rearCoverDistance = widen(55);
  // The fought-over area. A dead zone of open ground rings it out to the terrain
  // edge: a barbed-wire belt marks the line, and soldiers past it are shelled.
  // Terrain patches are 8 m and start at whole multiples of 8, so both half
  // extents must be multiples of 8 or the outer patches overhang the edge.
  // The sector is as long along the line as it is deep: each half of the line
  // sits 10 m out from the centre crossing, and the end stretches run on 8 m.
  const playWidth = 160 + gap * 2 + rear * 2,
    playDepth = 160,
    deadZone = 16;
  const width = playWidth + deadZone * 2,
    depth = playDepth + deadZone * 2,
    cellSize = 1;
  const columns = width / cellSize,
    rows = depth / cellSize;
  const floors: (Vec & { w: number; d: number })[] = [];
  const platforms: TerrainRect[] = [];
  const ramps: Ramp[] = [];
  const liningCandidates: (Vec & { w: number; d: number })[] = [];
  const cover: Box[] = [];
  const firingPositions: (Vec & { team: "blue" | "red" })[] = [];
  // Fixed, independently authored lines: long Blue stretches and tighter Red bends.
  // Coordinates also describe the firing steps and communication paths to the AI.
  const trenchLines: TrenchLine[] = [
    {
      team: "blue",
      role: "front",
      sections: [
        { x: -29, z: -63, length: 24 },
        { x: -21, z: -39, length: 24, stepZ: -43 },
        { x: -27, z: -23, length: 8 },
        { x: -21, z: -1, length: 36 },
        { x: -25, z: 27, length: 20 },
        { x: -21, z: 45, length: 16 },
        { x: -29, z: 65, length: 24 },
      ],
    },
    {
      team: "blue",
      role: "rear",
      sections: [
        { x: -45, z: -63, length: 24 },
        { x: -41, z: -41, length: 20 },
        { x: -45, z: -23, length: 16 },
        { x: -37, z: -1, length: 28 },
        { x: -41, z: 23, length: 20 },
        { x: -39, z: 41, length: 16 },
        { x: -45, z: 63, length: 28 },
      ],
    },
    {
      team: "red",
      role: "front",
      sections: [
        { x: 25, z: -65, length: 20 },
        { x: 21, z: -49, length: 12 },
        { x: 22, z: -37, length: 12 },
        { x: 23, z: -25, length: 12 },
        { x: 21, z: -1, length: 36 },
        { x: 29, z: 25, length: 16 },
        { x: 23, z: 41, length: 16 },
        { x: 27, z: 61, length: 24 },
      ],
    },
    {
      team: "red",
      role: "rear",
      sections: [
        { x: 43, z: -63, length: 24 },
        { x: 39, z: -43, length: 16 },
        { x: 45, z: -27, length: 16 },
        { x: 37, z: -1, length: 36 },
        { x: 45, z: 25, length: 16 },
        { x: 41, z: 43, length: 20 },
        { x: 43, z: 65, length: 24 },
      ],
    },
  ];
  // Widened to the 90 m no man's land (src/ypres-layout.ts).
  for (const line of trenchLines) line.sections = bend && line.role === "front" ? bend.fronts[line.team] : line.sections.map(straight);
  const communicationRoutes: CommunicationRoute[] = [];
  const branchRoutes: CommunicationRoute[] = [];
  const shelterBays: (Vec & { team: "blue" | "red" })[] = [];
  for (const line of trenchLines) {
    const side = line.team === "blue" ? -1 : 1;
    const counts = line.team === "blue" ? [8, 8, 4, 8, 8, 7, 7] : [7, 7, 6, 6, 6, 6, 6, 6];
    if (bend) counts.splice(0, 8, ...line.sections.map((s) => s.posts ?? (s.length >= 14 ? 8 : s.length >= 12 ? 6 : 4)));
    line.sections.forEach((section, i) => {
      const { x, z, length } = section;
      floors.push({
        x: x - (line.role === "front" ? side : 0),
        z,
        w: line.role === "front" ? 4 : 2,
        d: length,
      });
      const next = line.sections[i + 1];
      if (next)
        floors.push({
          x: (x + next.x) / 2,
          z: z + length / 2,
          w: Math.abs(x - next.x) + 2,
          d: 2,
        });
      for (const edge of [-1, 1])
        liningCandidates.push({
          x: x + (line.role === "front" && edge === -side ? -side * 3.06 : edge * 1.06),
          z,
          w: 0.12,
          d: Math.max(2, length - 2),
        });
      if (line.role === "front") {
        const stepZ = section.stepZ ?? z;
        // Longer steps fit the doubled roster; the tight Blue setback keeps four posts.
        const stepDepth = section.posts ? Math.ceil(section.posts * 1.2) : line.role === "front" && counts[i] > 4 ? 10 : 6;
        platforms.push({
          x: x - side * 2.5,
          z: stepZ,
          w: 1,
          d: stepDepth,
          h: section.step ?? 0.85,
        });
        ramps.push({
          x: x - side * 1.5,
          z: stepZ,
          w: 1,
          d: stepDepth,
          low: 0,
          high: section.step ?? 0.85,
          direction: -side as -1 | 1,
        });
      }
    });
    if (line.role === "front")
      for (let row = 0; row < Math.max(...counts); row++)
        line.sections.forEach((section, segment) => {
          if (row >= counts[segment]) return;
          firingPositions.push({
            team: line.team,
            x: section.x - side * 2.5,
            z: (section.stepZ ?? section.z) + (row - (counts[segment] - 1) / 2) * 1.2,
          });
        });
  }
  // Wire belts 5 m in front of each front line's parapet, following its zigzag
  // in 4 m segments. Gaps face the defenders' own flags and the centre, where
  // assaults close in; shells and grenades cut more.
  const beltGaps = bend?.gaps ?? { blue: [-43, 45, -1], red: [-37, 41, -1] };
  const wireBelts: WireSegment[] = [];
  for (const line of trenchLines) {
    if (line.role !== "front") continue;
    const side = line.team === "blue" ? -1 : 1;
    for (const s of line.sections) {
      const x = s.x - side * 9.5;
      for (let z = s.z - s.length / 2 + 2; z <= s.z + s.length / 2 - 2; z += 4)
        if (!beltGaps[line.team].some((gap) => Math.abs(z - gap) < 4) && !(bend && ways && bend.nearWays(ways, x, z, 2)))
          wireBelts.push({ id: `belt-${line.team}-${z}`, team: line.team, x, z, w: 3, d: 4 });
    }
  }
  // Every line runs on past the north and south edges of the sector: the front
  // continues beyond the wire. These stubs carry no firing steps or routes.
  const trenchBlocks: (Vec & { w: number })[] = [];
  for (const line of trenchLines) {
    const side = line.team === "blue" ? -1 : 1;
    for (const [section, north] of [
      [line.sections[0], -1],
      [line.sections.at(-1)!, 1],
    ] as const) {
      const end = section.z + (north * section.length) / 2,
        edge = (north * depth) / 2,
        x = section.x - (line.role === "front" ? side : 0),
        w = line.role === "front" ? 4 : 2;
      floors.push({ x, z: (end + edge) / 2, w, d: Math.abs(edge - end) });
      for (const lining of [-1, 1])
        liningCandidates.push({
          x: section.x + (line.role === "front" && lining === -side ? -side * 3.06 : lining * 1.06),
          z: (end + edge) / 2,
          w: 0.12,
          d: Math.abs(edge - end) - 2,
        });
      trenchBlocks.push({ x, z: north * (playDepth / 2 - 0.7), w });
    }
  }
  for (const team of ["blue", "red"] as const) {
    const side = team === "blue" ? -1 : 1;
    const front = trenchLines.find((l) => l.team === team && l.role === "front")!;
    const rear = trenchLines.find((l) => l.team === team && l.role === "rear")!;
    for (const z of (bend?.saps ?? { blue: [-43, -1, 45], red: [-45, -1, 41] })[team]) {
      const near = (line: TrenchLine) => line.sections.find((s) => Math.abs(s.z - z) < s.length / 2)!.x;
      const f = near(front),
        r = near(rear),
        middle = (f + r) / 2;
      floors.push({
        x: (f + middle) / 2,
        z: z - 5,
        w: Math.abs(f - middle) + 2,
        d: 2,
      });
      floors.push({ x: middle, z, w: 2, d: 12 });
      floors.push({
        x: (r + middle) / 2,
        z: z + 5,
        w: Math.abs(r - middle) + 2,
        d: 2,
      });
      const entrance = { x: r + side * 6, z };
      ramps.push({
        ...entrance,
        w: 10,
        d: 4,
        low: 0,
        high: bankHeight,
        direction: side,
      });
      communicationRoutes.push({
        team,
        entrance,
        points: [
          { x: r, z: z + 5 },
          { x: middle, z: z + 5 },
          { x: middle, z: z - 5 },
          { x: f, z: z - 5 },
        ],
      });
    }
    for (const z of [-21, 21])
      cover.push({
        x: side * (rearCoverDistance + 3),
        z,
        w: 8,
        d: 3,
        h: 1.8,
        baseY: bankHeight,
        kind: "bunker",
      });
  }
  // Potsdam's and Vampir's pillboxes stand on the bank between the German
  // trenches (src/landmarks.ts): a ramp out of the support trench leads to each door.
  if (rear)
    ramps.push(
      { x: 65, z: -25, w: 6, d: 3, low: 0, high: bankHeight, direction: -1 },
      { x: 63.75, z: 55, w: 4.5, d: 3, low: 0, high: bankHeight, direction: -1 },
    );
  // Ways over the German support trench, so an attack on Beck House or Borry
  // Farm can go straight at it: with one ramp out each, and Borry Farm's
  // coming up against its pillbox, men walked four times the distance. The
  // trench's wall is broken down beside Borry Farm, and on the British side
  // north of Beck House, and two shelter bays have a way out at the back. The
  // third is where the raid at night digs its dugout (src/missions/raid-ground.ts).
  if (rear)
    ramps.push(
      { x: 69, z: 37.5, w: 6, d: 3, low: 0, high: bankHeight, direction: 1 },
      { x: 63, z: -56, w: 6, d: 4, low: 0, high: bankHeight, direction: -1 },
      ...[-65, 59].map((z) => ({ x: 82, z, w: 6, d: 3, low: 0, high: bankHeight, direction: 1 as const })),
    );
  if (bend) ramps.push(...bend.ramps(bankHeight));
  // Alternate rear connections form short loops around retained earth islands.
  // Recessed bays sit behind the rear line, reached through a two-turn neck.
  const carveRoute = (team: "blue" | "red", points: Vec[]) => {
    branchRoutes.push({ team, entrance: points[0], points });
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i],
        b = points[i + 1];
      floors.push({
        x: (a.x + b.x) / 2,
        z: (a.z + b.z) / 2,
        w: Math.abs(a.x - b.x) + 2,
        d: Math.abs(a.z - b.z) + 2,
      });
    }
  };
  for (const route of communicationRoutes) {
    const side = route.team === "blue" ? -1 : 1,
      middle = route.points[1].x,
      rear = trenchLines.find((l) => l.team === route.team && l.role === "rear")!;
    const atZ = (z: number) =>
      rear.sections.find((s) => Math.abs(s.z - z) < s.length / 2) ??
      rear.sections.reduce((a, b) => (Math.abs(a.z - z) < Math.abs(b.z - z) ? a : b));
    const z =
      [-13, -17, -9, 9, 13, 17, -5]
        .map((offset) => route.entrance.z + offset)
        .find((z) => {
          if (z - 2 < -playDepth / 2 + 2 || z + 2 > playDepth / 2 - 2) return false;
          const section = atZ(z),
            lo = Math.min(section.x, middle) - 0.8,
            hi = Math.max(section.x, middle) + 0.8;
          return (
            !platforms.some((p) => p.x + p.w / 2 > lo && p.x - p.w / 2 < hi && Math.abs(p.z - z) < p.d / 2 + 1.2) &&
            !cover.some((b) => b.x + b.w / 2 > lo && b.x - b.w / 2 < hi && Math.abs(b.z - z) < b.d / 2 + 2)
          );
        }) ?? route.entrance.z - 9;
    const section = atZ(z),
      start = { x: section.x, z };
    const sites =
      route.team === "blue"
        ? [
            { x: -53, z: -62 },
            { x: -49, z: 27 },
            { x: -51, z: 59 },
          ].map(widened)
        : [
            { x: 53, z: -65 },
            { x: 53, z: -25 },
            { x: 53, z: 59 },
          ].map(widened);
    const bay = {
        ...sites[shelterBays.filter((b) => b.team === route.team).length],
        team: route.team,
      },
      rearZ = bay.z + (bay.z < 0 ? 7 : -7),
      bayRear = atZ(rearZ),
      neckX = bayRear.x + side * 4,
      approachZ = bay.z + (rearZ < bay.z ? -2 : 2);
    carveRoute(route.team, [start, { x: middle, z }, { x: middle, z: route.points[2].z }]);
    // The first point remains in an existing rear trench; no new field entrance.
    carveRoute(route.team, [
      { x: bayRear.x, z: rearZ },
      { x: neckX, z: rearZ },
      { x: neckX, z: approachZ },
      { x: bay.x, z: approachZ },
      bay,
    ]);
    floors.push({ ...bay, w: 4, d: 4 });
    shelterBays.push(bay);
  }
  // The bent front's galleries and saps (src/ypres-bend.ts).
  if (ways) {
    floors.push(...ways.floors);
    platforms.push(...ways.platforms);
    ramps.push(...ways.ramps);
    branchRoutes.push(...ways.routes);
  }
  // Light rear-line screens sit away from entry ramps and can be blown apart.
  for (const side of [-1, 1])
    cover.push({
      id: `rear-wood-${side}`,
      x: side * (rearCoverDistance - 4),
      z: side * 19,
      w: 0.25,
      d: 2.5,
      h: 1.2,
      baseY: bankHeight,
      kind: "wood",
    });
  // Sparse, low remnants leave the central crossing exposed. No objective fortresses.
  for (const side of [-1, 1] as const) {
    cover.push({
      ...widened({ x: side * 4, z: side * 28 }),
      w: 3.2,
      d: 0.8,
      h: 0.65,
      baseY: bankHeight,
      kind: "sandbag",
    });
    cover.push({
      ...widened({ x: side * 4, z: side * 58 }),
      w: 6,
      d: 0.7,
      h: 0.65,
      baseY: bankHeight,
      kind: "wire",
    });
  }
  // Hollows authored across the old no man's land widen with it.
  function stretched<T extends Vec & { radiusX: number }>(d: T): T {
    return { ...widened(d), radiusX: Math.abs(d.x) < ypresFront ? d.radiusX * stretchOf(gap) : d.radiusX };
  }
  const inside = (x: number, z: number, r: Vec & { w: number; d: number }) => Math.abs(x - r.x) < r.w / 2 && Math.abs(z - r.z) < r.d / 2;
  const heights = new Float32Array(columns * rows).fill(bankHeight);
  // Each piece sets the cells whose middle it covers, one kind after another.
  const lay = (r: Vec & { w: number; d: number }, h: number, margin = 0) => {
    const first = (at: number, size: number, whole: number) => Math.max(0, Math.floor((at - size / 2 - margin + whole / 2) / cellSize) - 1),
      last = (at: number, size: number, whole: number, count: number) =>
        Math.min(count - 1, Math.ceil((at + size / 2 + margin + whole / 2) / cellSize));
    for (let row = first(r.z, r.d, depth); row <= last(r.z, r.d, depth, rows); row++)
      for (let col = first(r.x, r.w, width); col <= last(r.x, r.w, width, columns); col++) {
        const x = -width / 2 + (col + 0.5) * cellSize,
          z = -depth / 2 + (row + 0.5) * cellSize;
        if (Math.abs(x - r.x) < r.w / 2 + margin && Math.abs(z - r.z) < r.d / 2 + margin) heights[row * columns + col] = h;
      }
  };
  // The ways round behind each side's lines (src/ypres-rear.ts), shallower than a trench.
  const dug = rear > straightRear ? rearDug(bankHeight) : undefined;
  if (dug) ramps.push(...dug.ramps);
  for (const floor of dug?.floors ?? []) lay(floor, floor.h);
  for (const floor of floors) lay(floor, 0);
  for (const platform of platforms) lay(platform, platform.h);
  for (const ramp of ramps) lay(ramp, 0);
  for (const box of cover) lay(box, bankHeight, 0.5);
  // Merge equal-height terrain cells into a small number of static earth blocks.
  const used = new Uint8Array(heights.length);
  const rectangles: TerrainRect[] = [];
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < columns; col++) {
      const index = row * columns + col,
        h = heights[index];
      if (!h || used[index]) continue;
      let w = 1,
        d = 1;
      while (col + w < columns && !used[index + w] && heights[index + w] === h) w++;
      outer: while (row + d < rows) {
        for (let dx = 0; dx < w; dx++)
          if (used[(row + d) * columns + col + dx] || heights[(row + d) * columns + col + dx] !== h) break outer;
        d++;
      }
      for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) used[(row + dz) * columns + col + dx] = 1;
      rectangles.push({
        x: -width / 2 + (col + w / 2) * cellSize,
        z: -depth / 2 + (row + d / 2) * cellSize,
        w: w * cellSize,
        d: d * cellSize,
        h,
      });
    }
  const trenchMap: MapDefinition = {
    id: "trenches",
    name: "Ypres",
    width,
    depth,
    playArea: { width: playWidth, depth: playDepth },
    boundary: { warningTicks: 5 * 30, wireDepth: 3 },
    backdrop: true,
    ...(gap ? { layoutWiden: gap } : {}),
    ...(rear ? { layoutRear: rear } : {}),
    ...(bend ? { layoutBend: true as const } : {}),
    wireBelts,
    navSpacing: 4,
    scoring: "domination",
    spawn: {
      blue: { x: -spawnDistance, z: -1 },
      red: { x: spawnDistance, z: -1 },
    },
    sectors: [
      { id: "A", x: -21, z: -43, home: "blue" as const },
      { id: "B", x: -21, z: 45, home: "blue" as const },
      { id: "C", x: 22, z: -37, home: "red" as const },
      { id: "D", x: 23, z: 41, home: "red" as const },
    ]
      .map(widened)
      .map((s) => ({ ...s, ...bend?.flags[s.id] })),
    boxes: cover,
    terrain: {
      bankHeight,
      firingPositions,
      trenchLines,
      communicationRoutes,
      branchRoutes,
      shelterBays,
      cellSize,
      columns,
      rows,
      heights,
      rectangles,
      ramps,
      lining: [],
      craters: [
        { x: -4, z: -53, radius: 3.6, depth: 0.6 },
        { x: 9, z: -35, radius: 3, depth: 0.55 },
        { x: -10, z: -19, radius: 3.2, depth: 0.65 },
        { x: 8, z: 20, radius: 3.5, depth: 0.6 },
        { x: -7, z: 34, radius: 3, depth: 0.7 },
        { x: 3, z: 52, radius: 4, depth: 0.65 },
      ].map(widened),
      depressions: [
        ...farmDrainage.map(stretched),
        ...[
          { x: -3, z: -49, radiusX: 10, radiusZ: 14, depth: 0.16 },
          { x: 4, z: -27, radiusX: 9, radiusZ: 12, depth: 0.14 },
          { x: -2, z: -1, radiusX: 12, radiusZ: 22, depth: 0.18 },
          { x: 3, z: 39, radiusX: 10, radiusZ: 14, depth: 0.15 },
          { x: -1, z: 61, radiusX: 10, radiusZ: 10, depth: 0.12 },
        ].map(stretched),
      ],
    },
  };

  yield "map";
  trenchMap.terrain!.banks = buildTrenchBanks(trenchMap);
  yield "map";
  // The widened no man's land is filled: crater field, drowned Hanebeek and
  // the derelicts' shell holes (src/ypres-field.ts). The classic layout keeps
  // its six craters.
  const field = gap
    ? ypresFieldTerrain(
        [
          ...trenchMap.terrain!.craters.map((c) => ({ x: c.x, z: c.z, r: c.radius })),
          { ...bent({ x: -13 - (gap * 3) / 4, z: 46 }), r: 7.5 },
          { ...bent({ x: 9 + gap, z: -35 }), r: 6 },
          ...cover.map((b) => ({ x: b.x, z: b.z, r: Math.max(b.w, b.d) / 2 + 2 })),
        ],
        bend && ways && { point: bend.point, clear: (x, z, r) => bend.insideFronts(x, z) > r - 3 && !bend.nearWays(ways, x, z, r + 1) },
      )
    : undefined;
  if (field) trenchMap.terrain!.craters.push(...field.craters);
  // The ground won back there on the longer Ypres is shelled too.
  const behind = rear > straightRear ? rearGround(plotsOf(rear)) : undefined;
  if (behind) trenchMap.terrain!.craters.push(...behind.craters);
  trenchMap.terrain!.shellScars = [
    ...trenchMap.terrain!.craters.map((crater, i) => ({
      ...crater,
      radiusX: crater.radius * (0.84 + (i % 3) * 0.12),
      radiusZ: crater.radius * (1.08 - (i % 3) * 0.08),
      depth: crater.depth!,
      rotation: i * 1.17 + 0.35,
      irregularity: 0.1,
      phase: i * 2.39,
    })),
    ...[
      { x: -7, z: -48, radiusX: 2.2, radiusZ: 1.5, depth: 0.22 },
      { x: 8, z: -52, radiusX: 1.8, radiusZ: 2.3, depth: 0.18 },
      { x: -1, z: -42, radiusX: 2.4, radiusZ: 1.6, depth: 0.24 },
      { x: -3, z: -30, radiusX: 1.6, radiusZ: 2.2, depth: 0.2 },
      { x: 3, z: -15, radiusX: 2.1, radiusZ: 1.4, depth: 0.18 },
      { x: -1, z: 25, radiusX: 2.2, radiusZ: 1.7, depth: 0.24 },
      { x: 7, z: 39, radiusX: 1.5, radiusZ: 2.1, depth: 0.18 },
      { x: -6, z: 56, radiusX: 2.3, radiusZ: 1.5, depth: 0.22 },
      { x: 5, z: 64, radiusX: 1.8, radiusZ: 2.4, depth: 0.2 },
    ]
      .map(widened)
      .map((scar, i) => ({
        ...scar,
        rotation: i * 1.39,
        irregularity: 0.12,
        phase: i * 1.73,
      })),
    ...(field?.scars ?? []),
    ...(behind?.scars ?? []),
  ];
  // Hollows reach to three metres short of the front parapets, which stand
  // `ypresWiden` further out than the layout this was tuned on.
  yield "map";
  trenchMap.terrain!.relief = buildTrenchRelief(
    trenchMap,
    [...trenchMap.terrain!.shellScars, ...trenchMap.terrain!.depressions!],
    behind ? behind.reach : 16 + gap,
    field ? 1.3 : undefined,
    behind ? (x, z) => (Math.abs(x) > behind.from ? Infinity : bend!.insideFronts(x, z)) : bend?.insideFronts,
  );
  yield "map";
  trenchMap.terrain!.elevation = buildTrenchElevation(
    trenchMap,
    30 + gap,
    rear ? riseOf(rear, !!bend) : undefined,
    rear ? [...plotsOf(rear), ...(bend?.plots ?? [])] : [],
  );

  // The Hanebeek floods the middle of the wider no man's land (src/ypres-flood.ts).
  if (rear) {
    yield "map";
    trenchMap.flood = bend ? bend.flood(hanebeek) : hanebeek;
    cutHanebeek(trenchMap, trenchMap.flood, [bend ? hinge : { x: 8.5, z: -4 }]);
    // The old remnants in the middle go down with the ground that was cut from under them.
    for (const b of cover)
      if (Math.abs(b.x) < 16 + gap) b.baseY = Math.min(...[-0.5, 0, 0.5].map((side) => groundHeight(b.x + side * b.w, b.z, trenchMap)));
  }

  // Timber belongs against solid earth, never across a communication trench or ramp.
  // Clip each decorative panel to the actual terrain boundary so its visible shape
  // agrees with the earth collision, including the independently authored communication junctions.
  for (const wall of liningCandidates) {
    const end = wall.z + wall.d / 2;
    let start: number | null = null;
    const addPanel = (to: number) => {
      if (start === null) return;
      trenchMap.terrain!.lining.push({
        ...wall,
        z: (start + to) / 2,
        d: to - start,
      });
      start = null;
    };
    for (let z = wall.z - wall.d / 2; z < end; z += 0.5) {
      const middle = (z + Math.min(z + 0.5, end)) / 2;
      const left = groundHeight(wall.x - 0.2, middle, trenchMap);
      const right = groundHeight(wall.x + 0.2, middle, trenchMap);
      const againstEarth = Math.max(left, right) >= (trenchMap.terrain!.banks ? 0.3 : bankHeight - 0.05) && Math.abs(left - right) > 0.3;
      if (againstEarth) start ??= z;
      else addPanel(z);
    }
    addPanel(end);
  }

  // Sandbag blocks close each continuing trench just inside the boundary. They
  // sit on the trench floor rather than raising the earth beneath them.
  for (const block of trenchBlocks)
    trenchMap.boxes.push({
      id: `trench-block-${block.x}-${block.z}`,
      x: block.x,
      z: block.z,
      w: block.w + 0.6,
      d: 1.1,
      h: 1.3,
      baseY: groundHeight(block.x, block.z, trenchMap),
      kind: "sandbag",
    });

  if (bend && ways) trenchMap.boxes.push(...bend.galleryRoofs(ways, bankHeight));
  yield "map";
  const landmarkLayout = buildLandmarks(trenchMap);
  trenchMap.landmarks = landmarkLayout.landmarks;
  trenchMap.boxes.push(...landmarkLayout.parts);
  for (const sector of trenchMap.sectors) sector.name = trenchMap.landmarks.find((l) => l.id === sector.id)?.name;
  yield "map";
  const farmLayout = buildFarmFront(trenchMap);
  trenchMap.farmland = farmLayout.farm;
  trenchMap.boxes.push(...farmLayout.parts);
  // The German field railway's wagons (src/german-line.ts) on the deeper Ypres.
  yield "map";
  trenchMap.boxes.push(...feldbahnWagons(trenchMap));
  if (field) {
    // Ponds in every bowl that holds water, scattered litter across the
    // whole field, then the stumps, old wire and derelict hulls on top.
    trenchMap.noMansLand = { width: 2 * ypresFieldRules.halfWidth, scarPonds: true };
    const standing = ypresFieldStanding(trenchMap);
    trenchMap.boxes.push(...standing.boxes);
    trenchMap.wireBelts!.push(...standing.wire);
    trenchMap.derelicts = field.derelicts;
    if (behind) {
      trenchMap.boxes.push(...rearStanding(trenchMap));
      (trenchMap.navigationPoints ??= []).push(...rearCuts.flatMap(cutPoints));
    }
  }
  yield "map";
  trenchMap.vegetation = vegetationFor(trenchMap);
  return trenchMap;
}
export const buildTrenchMap = (gap: number, rear = 0): MapDefinition => finish(buildTrenchMapWork(gap, rear));

// Frezenberg stands on a low rise behind the German support trench: the
// ground climbs about 2.4 m between the strongpoints and the village and
// stays up across the village, falling back before the sector's east edge so
// it meets the far scenery level.
// Level plots for the buildings behind each line (src/landmarks.ts
// depthLandmarks): Beck House, Borry Farm's yard and Frezenberg, and the
// same plots turned about the centre for Cross Roads Farm, Mill Cottages
// and Wieltje.
const germanPlots = [
  { x: 79, z: -37, w: 18, d: 16 },
  { x: 81, z: 46, w: 24, d: 24 },
  { x: 110, z: -4, w: 30, d: 66 },
];
const plotsOf = (rear: number) => {
  const { farms, villages } = deeperBy(rear),
    german = germanPlots.map((p, i) => ({ ...p, x: p.x + (i < 2 ? farms : villages) }));
  return [...german, ...german.map((p) => ({ ...p, x: -p.x, z: -p.z }))];
};
const smoothStep = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
// Frezenberg stands on a low rise, and Wieltje on its twin behind the British line.
const villageRise = (x: number, z: number) =>
  2.4 * smoothStep((x - 84) / 14) * smoothStep((134 - x) / 12) * smoothStep((90 - Math.abs(z)) / 20);
const rises = (back: number) => (x: number, z: number) => villageRise(x - back, z) + villageRise(-x - back, -z);
// The railway embankment across no man's land (src/ypres-field.ts
// ypresLanes) stands proud of the mud, a bank a man can shelter behind from
// fire down its length.
const embankment = (r: typeof ypresLanes.railway) => (x: number, z: number) => {
  const { distance, t, length } = laneDistance(r, x, z);
  // The embankment rises out of the ground at its ends rather than stopping in a wall.
  const ends = smoothStep((t * length) / 6) * smoothStep(((1 - t) * length) / 6);
  return r.height * smoothStep((r.top + r.slope - distance) / r.slope) * ends;
};
const railwayRise = embankment(ypresLanes.railway);
export const bentRailwayRise = embankment(bentLanes.railway);
const riseOf = (rear: number, bend: boolean) => {
  const village = rises(deeperBy(rear).villages),
    railway = bend ? bentRailwayRise : railwayRise;
  return (x: number, z: number) => village(x, z) + railway(x, z);
};

// Ypres as played: no man's land about 90 m across, and the German rear
// reaching back to Frezenberg.
export const layYpres = function* (bend?: YpresBend, rear = straightRear) {
  const trenchMap: MapDefinition = { ...(yield* buildTrenchMapWork(ypresWiden, rear, bend)) };
  // The front-trench flags the layout is built round (Plum Farm, Stump Wood,
  // Potsdam, Vampir): attack and defend opens on the German pair.
  const frontFlags = trenchMap.sectors.map((s) => ({ ...s }));
  const flagAt = (id: string, as = id, home?: "blue" | "red") => {
    const l = trenchMap.landmarks!.find((m) => m.id === id)!;
    return { id: as, name: l.name, x: l.x, z: l.z, ...(home ? { home } : {}) };
  };
  // Domination and capture the flag use the whole field too (Cody,
  // 2026-12-08): seven flags from Wieltje in the British rear to Frezenberg in
  // the German, through each side's support-line strongpoints and the
  // Hanebeek culvert in the middle of no man's land, which nobody holds at the
  // start. The front trenches are the ground fought across between them.
  trenchMap.sectors = [
    flagAt("H", "A", "blue"),
    flagAt("I", "B", "blue"),
    flagAt("J", "C", "blue"),
    flagAt("K", "D"),
    flagAt("F", "E", "red"),
    flagAt("E", "F", "red"),
    flagAt("G", "G", "red"),
  ];
  // Each side starts holding its own three.
  trenchMap.homesHeld = true;
  // Dug under the Hanebeek culvert: the middle flag becomes the crater. Each side
  // has an exploder in its own front trench, and may fire it (src/moments.ts).
  Object.assign(trenchMap, ypresMine(trenchMap, bend ? hinge : { x: 8.5, z: -4 }, "either"));
  // The field's stumps and old wire were laid round the front-trench flags:
  // clear them from the new flags' rings.
  const ringClear = (b: { id?: string; x: number; z: number }) =>
    !/^(field-|old-wire-)/.test(b.id ?? "") || trenchMap.sectors.every((s) => Math.hypot(b.x - s.x, b.z - s.z) >= 10);
  trenchMap.boxes = trenchMap.boxes.filter(ringClear);
  trenchMap.wireBelts = trenchMap.wireBelts?.filter(ringClear);
  return { trenchMap, frontFlags, flagAt };
};
const ypres = onceWork(() => layYpres());
export const ypresMine = (map: MapDefinition, at: { x: number; z: number }, by: MomentPlan["by"], more: Partial<MomentPlan> = {}) =>
  mineMoment(map, at, {
    id: "ypres-mine",
    by,
    charge: { x: -45, z: -3 },
    redCharge: { x: 45, z: -3 },
    opens: 60,
    words: {
      name: "THE MINE",
      light: "FIRE THE MINE",
      under: "ON THE MINE",
      done: "THE MINE IS UP",
      weapon: "Mine",
    },
    ...more,
  });
// Ypres on its straight front, as every battle there was fought until Cody
// picked the bent one (src/ypres-map.ts, 2026-12-29). Lights Out is still
// played on it by night (src/night-map.ts). Built on first use (src/lazy-map.ts).
export const straightYpres: MapDefinition = lazyMap({ id: "trenches", name: "Ypres" }, function* () {
  return (yield* ypres()).trenchMap;
});
