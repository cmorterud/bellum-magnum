import type { Box, MapDefinition } from "./map";

export const villageStoryHeight = 3.4;
export const villageStairRules = { steps: 16, run: 0.32, topZ: 4.2, laneX: 10.5, width: 3.1 } as const;
export type VillageBuilding = NonNullable<MapDefinition["buildings"]>[number];

// All visible structural panels are also the authoritative blast/ray solids.
// Window and doorway openings are omitted panels, never painted-on textures.
export function buildVillageBuilding(map: MapDefinition, building: VillageBuilding, variant = 0) {
  const parts: Box[] = [];
  const base = building.baseY,
    rise = villageStoryHeight;
  const add = (
    name: string,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    y: number,
    part: NonNullable<Box["architecture"]>["part"],
    level: number,
    kind: Box["kind"] = "masonry",
  ) => {
    const b: Box = {
      id: "village-" + building.id + "-" + name,
      x: building.x + x,
      z: building.z + z,
      w,
      d,
      h,
      baseY: base + y,
      kind,
      landmark: building.flag,
      architecture: { building: building.id, part, level, tint: ["#a5947d", "#b8a68c", "#9b8272", "#a29b87"][variant % 4] },
    };
    parts.push(b);
    return b;
  };
  const walls = (level: number) => {
    const runs = [
      { side: "north", x: 0, z: -building.d / 2, length: building.w, alongX: true },
      { side: "south", x: 0, z: building.d / 2, length: building.w, alongX: true },
      { side: "west", x: -building.w / 2, z: 0, length: building.d, alongX: false },
      { side: "east", x: building.w / 2, z: 0, length: building.d, alongX: false },
      // Internal stone partitions prevent firing through the entire ground floor.
      ...(building.stories > 1
        ? [
            ...[-4.8, 4.8].map((x, i) => ({ side: "hall" + i, x, z: 0, length: building.d - 1, alongX: false })),
            ...[-10, 10].flatMap((x, i) => [-10, 8].map((z, j) => ({ side: "room" + i + j, x, z, length: 9, alongX: true }))),
          ]
        : [{ side: "partition", x: 0, z: 2.5, length: building.w - 1, alongX: true }]),
    ];
    for (const run of runs) {
      const count = Math.ceil(run.length / 2.5),
        width = run.length / count;
      const rows: Box[][] = [[], [], []];
      for (let col = 0; col < count; col++) {
        const offset = -run.length / 2 + (col + 0.5) * width;
        const internal = run.side.startsWith("hall") || run.side.startsWith("room") || run.side === "partition";
        const door = (level === 0 || internal) && (col === Math.floor(count / 2) || (run.side.startsWith("hall") && col === 2));
        if (door)
          for (const n of [-1.3, 0, 1.3])
            map.navigationPoints!.push({
              x: building.x + run.x + (run.alongX ? offset : n),
              z: building.z + run.z + (run.alongX ? n : offset),
              y: base + level * rise,
            });
        const window = !internal && col % 2 === variant % 2 && col > 0 && col < count - 1;
        for (let row = 0; row < 3; row++) {
          if ((door && row < 2) || (window && row === 1)) continue;
          const b = add(
            run.side + "-" + level + "-" + col + "-" + row,
            run.x + (run.alongX ? offset : 0),
            run.z + (run.alongX ? 0 : offset),
            run.alongX ? width : 0.44,
            run.alongX ? 0.44 : width,
            row === 0 ? 1 : row === 1 ? 1.25 : 1.15,
            level * rise + (row === 0 ? 0 : row === 1 ? 1 : 2.25),
            "wall",
            level,
          );
          b.architecture!.bearing = level === 0 && row === 0;
          b.architecture!.wallRow = row;
          if (!internal) b.architecture!.exterior = run.side === "north" || run.side === "west" ? -1 : 1;
          if (!internal && window && !door && (row === 0 || row === 2)) b.architecture!.opening = "window";
          if (door && !internal) b.architecture!.opening = "door";
          if (door && run.side === "north" && level === 0)
            b.architecture!.sign = (
              {
                manor: "ST MARTIN",
                school: "ECOLE",
                inn: "AUBERGE",
                farm: "FERME",
                hall: "MAIRIE",
                stable: "ECURIE",
                bakery: "BOULANGERIE",
                smithy: "FORGE",
                cottage: "MAISON",
              } as Record<string, string>
            )[building.id];
          if (!internal && (col === 0 || col === count - 1)) b.architecture!.corner = col === 0 ? -1 : 1;
          rows[row][col] = b;
        }
      }
      for (let row = 1; row < 3; row++)
        for (let col = 0; col < count; col++) {
          const b = rows[row][col];
          if (!b) continue;
          b.supports = [col, col - 1, col + 1, col - 2, col + 2].map((c) => rows[row - 1][c]?.id).filter((id): id is string => !!id);
        }
      if (level > 0)
        for (const b of rows[0].filter(Boolean)) {
          b.supports = parts
            .filter((p) => p.architecture?.part === "floor" && p.architecture.level === level && Math.hypot(p.x - b.x, p.z - b.z) < 4.2)
            .map((p) => p.id!);
        }
    }
  };
  walls(0);
  // Actual interior floors cover grass and share the building's destruction.
  // Their shallow thickness preserves the existing ground-level capture area.
  const fx = Math.ceil(building.w / 3),
    fz = Math.ceil(building.d / 3),
    fw = building.w / fx,
    fd = building.d / fz;
  for (let ix = 0; ix < fx; ix++)
    for (let iz = 0; iz < fz; iz++) {
      const x = -building.w / 2 + (ix + 0.5) * fw,
        z = -building.d / 2 + (iz + 0.5) * fd;
      const paved = ["stable", "smithy", "bakery", "hall"].includes(building.id);
      const floor = add("ground-floor-" + ix + "-" + iz, x, z, fw, fd, 0.14, -0.12, "floor", 0, paved ? "concrete" : "wood");
      floor.walkable = true;
      floor.architecture!.tint = paved ? "#8a8170" : "#7c674e";
    }
  const supportFor = (x: number, z: number, level: number, reach = 9) =>
    parts
      .filter(
        (p) =>
          p.architecture?.part === "wall" &&
          p.architecture.level === level &&
          (p.baseY ?? 0) + p.h >= base + (level + 1) * rise - 0.02 &&
          Math.hypot(p.x - x, p.z - z) < reach,
      )
      .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))
      .slice(0, 6)
      .map((p) => p.id!);
  if (building.stories > 1) {
    const { steps, run, topZ, laneX, width } = villageStairRules,
      step = rise / steps,
      start = topZ - steps * run;
    const nx = Math.ceil(building.w / 2.4),
      nz = Math.ceil(building.d / 2.4),
      w = building.w / nx,
      d = building.d / nz;
    for (let ix = 0; ix < nx; ix++)
      for (let iz = 0; iz < nz; iz++) {
        const x = -building.w / 2 + (ix + 0.5) * w,
          z = -building.d / 2 + (iz + 0.5) * d;
        // Leave headroom over the shorter flights; close the old long floor gaps.
        if (Math.abs(Math.abs(x) - laneX) < 2 && z > start - 0.5 && z < topZ + 0.7) continue;
        const floor = add("floor-" + ix + "-" + iz, x, z, w, d, 0.22, rise - 0.22, "floor", 1, "wood");
        floor.walkable = true;
        floor.supports = supportFor(floor.x, floor.z, 0);
        if (Math.abs(x) < 7 && Math.abs(z) < 8) building.posts.push({ x: floor.x, z: floor.z, y: base + rise });
      }
    for (const side of [-1, 1]) {
      for (let i = 0; i < steps; i++) {
        const stair = add(
          "stair-" + side + "-" + i,
          side * laneX,
          start + (i + 0.5) * run,
          width,
          run,
          step * (i + 1),
          0,
          "stair",
          0,
          "wood",
        );
        stair.walkable = true;
        // Treads stand on the ground; excavation can undermine them individually.
        map.navigationPoints!.push({ x: stair.x, z: stair.z, y: base + step * (i + 1) });
      }
      // Meet the last tread exactly, rather than putting a slab edge through it.
      const landing = add("stair-landing-" + side, side * laneX, topZ + 1, width, 2, 0.22, rise - 0.22, "floor", 1, "wood");
      landing.walkable = true;
      landing.supports = supportFor(landing.x, landing.z, 0);
      for (const dz of [-0.8, steps * run + 0.8])
        map.navigationPoints!.push({ x: building.x + side * laneX, z: building.z + start + dz, y: base + (dz < 0 ? 0 : rise) });
    }
    walls(1);
  }
  if (building.stories > 1)
    for (const side of [-1, 1])
      for (const col of [2, 4, 6, 8]) {
        const count = Math.ceil(building.d / 2.5),
          z = -building.d / 2 + ((col + 0.5) * building.d) / count;
        building.posts.push({ x: building.x + side * (building.w / 2 - 1.2), z: building.z + z, y: base + rise });
      }
  const roofLevel = building.stories - 1;
  // Closed gable ends sit beneath the pitched roof, rather than exposing a
  // large triangular opening above every otherwise intact house.
  for (const side of [-1, 1]) {
    const count = Math.max(2, Math.round(building.w / 2.5) * 2),
      w = building.w / count;
    for (let i = 0; i < count; i++) {
      const x = -building.w / 2 + (i + 0.5) * w,
        slope = -Math.sign(x) * Math.tan(0.3);
      const h = Math.tan(0.3) * (building.w / 2 - Math.abs(x)) + (Math.abs(slope) * w) / 2 + 0.2;
      const gable = add(
        "gable-" + side + "-" + i,
        x,
        (side * building.d) / 2,
        w,
        0.4,
        h,
        building.stories * rise,
        "wall",
        building.stories,
      );
      gable.architecture!.exterior = side as -1 | 1;
      gable.architecture!.gableSlope = slope;
      gable.supports = supportFor(gable.x, gable.z, roofLevel, 5);
      if (building.id === "hall" && side === -1 && i === Math.floor(count / 2)) gable.architecture!.feature = "clock";
    }
  }
  const nx = Math.ceil(building.w / 3.2),
    nz = Math.ceil(building.d / 3.2),
    w = building.w / nx,
    d = building.d / nz;
  for (let ix = 0; ix < nx; ix++)
    for (let iz = 0; iz < nz; iz++) {
      const x = -building.w / 2 + (ix + 0.5) * w,
        z = -building.d / 2 + (iz + 0.5) * d;
      const pitch = Math.abs(x) < 0.01 ? 0 : -Math.sign(x) * 0.3;
      const roof = add(
        "roof-" + ix + "-" + iz,
        x,
        z,
        w / Math.cos(pitch) + 0.025,
        d + 0.02,
        0.25,
        building.stories * rise + Math.tan(0.3) * (building.w / 2 - Math.abs(x)),
        "roof",
        building.stories,
        "wood",
      );
      roof.architecture!.roofPitch = pitch;
      if (ix === 0 || ix === nx - 1) roof.architecture!.eave = ix === 0 ? -1 : 1;
      if (ix === Math.floor(nx / 2)) roof.architecture!.ridge = nx % 2 === 0 ? -w / 2 + 0.09 : 0;
      roof.supports = supportFor(roof.x, roof.z, roofLevel);
      roof.architecture!.tint = variant % 2 ? "#605c58" : "#68534a";
      if (building.id === "school" && ix === Math.floor(nx / 2) && iz === 0) roof.architecture!.feature = "bell";
      // One ceiling section per pair of roof panels bounds collision/support
      // work. It falls when its remaining roof/rafter supports are breached.
      if (iz % 2 === 0) {
        const span = Math.min(2, nz - iz),
          ceiling = add(
            "ceiling-" + ix + "-" + iz,
            x,
            z + ((span - 1) * d) / 2,
            w,
            d * span,
            0.1,
            building.stories * rise - 0.18,
            "ceiling",
            building.stories - 1,
            "wood",
          );
        ceiling.supports = Array.from({ length: span }, (_, i) => "village-" + building.id + "-roof-" + ix + "-" + (iz + i));
      }
    }
  if (building.flag) {
    const columns = [-3.4, 3.4].map((x, i) => add("porch-column-" + i, x, -building.d / 2 - 1.3, 0.65, 0.65, 2.7, 0, "detail", 0));
    const canopy = add("porch", 0, -building.d / 2 - 1.1, 7.5, 2.6, 0.2, 2.7, "roof", 0, "wood");
    canopy.supports = columns.map((p) => p.id!);
    canopy.architecture!.tint = "#6b6558";
  }
  for (const side of building.id === "manor" || building.id === "hall" ? [-1, 1] : [1]) {
    const x = (side * building.w) / 4,
      z = building.d / 2 - 2;
    const y = building.stories * rise + (Math.tan(0.3) * building.w) / 4;
    const chimney = add("chimney-" + side, x, z, 0.9, 0.9, 1.65, y - 0.4, "detail", building.stories);
    chimney.supports = parts
      .filter((p) => p.architecture!.part === "roof" && Math.hypot(p.x - chimney.x, p.z - chimney.z) < 3)
      .map((p) => p.id!);
    chimney.architecture!.tint = "#7a6658";
  }
  if (building.stories > 1)
    for (const level of [0, 1])
      for (const side of [-1, 1]) {
        const cabinet = add("library-" + level + "-" + side, side * 12, 10.8, 2.2, 1, 2, level * rise, "detail", level, "wood");
        cabinet.architecture!.feature = "bookcase";
        if (level)
          cabinet.supports = parts
            .filter(
              (p) =>
                p.architecture!.part === "floor" && p.architecture!.level === level && Math.hypot(p.x - cabinet.x, p.z - cabinet.z) < 2,
            )
            .map((p) => p.id!);
        cabinet.architecture!.tint = "#564536";
      }
  // Low furniture is substantial cover, with deliberate room and doorway clearance.
  const furnishing =
    building.id === "stable" ? "stall" : building.id === "smithy" ? "hearth" : building.id === "bakery" ? "oven" : "cabinet";
  for (const side of [-1, 1]) {
    const b = add(
      furnishing + side,
      side * (building.w / 2 - 3),
      building.d / 2 - 3,
      2.2,
      1.2,
      1.05,
      0,
      "detail",
      0,
      furnishing === "oven" || furnishing === "hearth" ? "masonry" : "wood",
    );
    b.architecture!.tint = "#685841";
    b.architecture!.feature =
      building.id === "school"
        ? "bed"
        : building.id === "stable"
          ? "stall"
          : building.id === "smithy"
            ? "hearth"
            : building.id === "bakery"
              ? "oven"
              : building.id === "inn"
                ? "counter"
                : building.id === "hall"
                  ? "bookcase"
                  : "cupboard";
  }
  // Distinct room uses, with the center aisle and cross-partition door left clear.
  const furnishingPlan: Record<
    string,
    { feature: NonNullable<Box["architecture"]>["feature"]; z: number; w: number; d: number; h: number; x?: number; level?: number }[]
  > = {
    manor: [
      { feature: "desk", z: -7, w: 1.8, d: 0.9, h: 0.85 },
      { feature: "hearth", x: 12.2, z: -11, w: 1.8, d: 0.75, h: 1.2 },
      { feature: "bed", z: -7, w: 1.8, d: 2.3, h: 0.85, level: 1 },
      { feature: "desk", z: 10, w: 1.6, d: 0.85, h: 0.9, level: 1 },
    ],
    school: [
      { feature: "desk", z: -5, w: 1.65, d: 0.8, h: 0.8 },
      { feature: "desk", z: -1, w: 1.65, d: 0.8, h: 0.8 },
    ],
    farm: [
      { feature: "table", z: -3, w: 1.8, d: 1, h: 0.85 },
      { feature: "hearth", z: -6.5, w: 1.6, d: 0.7, h: 1.2 },
    ],
    inn: [{ feature: "table", z: -4, w: 1.8, d: 1, h: 0.85 }],
    hall: [{ feature: "counter", z: -3, w: 2.5, d: 0.8, h: 1.05 }],
    stable: [{ feature: "stall", z: -3, w: 2, d: 1, h: 1.05 }],
    bakery: [{ feature: "workbench", z: -3, w: 1.8, d: 0.85, h: 0.9 }],
    smithy: [{ feature: "workbench", z: -3, w: 1.8, d: 0.85, h: 0.9 }],
    cottage: [{ feature: "table", z: -3, w: 1.4, d: 0.8, h: 0.8 }],
  };
  for (const [index, item] of (furnishingPlan[building.id] ?? []).entries())
    for (const side of [-1, 1]) {
      const level = item.level ?? 0,
        x = side * (item.x ?? (building.stories > 1 ? 8 : building.w * 0.28));
      const b = add("room-furnishing-" + index + "-" + side, x, item.z, item.w, item.d, item.h, level * rise, "detail", level, "wood");
      b.architecture!.feature = item.feature;
      if (item.feature === "hearth") b.kind = "masonry";
      if (level)
        b.supports = parts
          .filter(
            (p) =>
              p.architecture?.part === "floor" &&
              p.architecture.level === level &&
              Math.abs(p.x - b.x) <= p.w / 2 &&
              Math.abs(p.z - b.z) <= p.d / 2,
          )
          .map((p) => p.id!);
      if (item.feature === "table") {
        const chair = add(
          "dining-chair-" + index + "-" + side,
          x,
          item.z + item.d / 2 + 0.65,
          0.62,
          0.62,
          0.94,
          level * rise,
          "detail",
          level,
          "wood",
        );
        chair.architecture!.feature = "chair";
        chair.supports = b.supports;
      }
    }
  for (const run of [
    [0, -building.d / 2 - 1.8],
    [0, building.d / 2 + 1.8],
    [-building.w / 2 - 1.8, 0],
    [building.w / 2 + 1.8, 0],
  ])
    map.navigationPoints!.push({ x: building.x + run[0], z: building.z + run[1] });
  // Dense authored interior anchors connect doorways without a global fine lattice.
  for (let x = -building.w / 2 + 2; x < building.w / 2; x += 2.5)
    for (let z = -building.d / 2 + 2; z < building.d / 2; z += 2.5) map.navigationPoints!.push({ x: building.x + x, z: building.z + z });
  map.boxes.push(...parts);
  return parts;
}
