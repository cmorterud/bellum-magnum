import { monsPlaces } from "./job-places";
import { groundHeight, type Box, type Canal, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { buildTrenchBanks } from "./trench-banks";
import { lazyMap, mapWork, onceWork } from "./lazy-map";
import { buildCity, citySites, cityStreets } from "./mons-city";
import { addNimyLandmarks, bridgeFalls } from "./nimy-landmarks";

// Mons, on the canal, Sunday 23 August 1914. The 4th Royal Fusiliers held the
// bridges over the Mons-Conde canal and fell back through the town. Cody asked
// for a city map in place of the village of Nimy (2026-12-24): the crossings
// stay as the opening, and everything behind them is streets of houses to
// fight through, back to the Grand-Place (src/mons-city.ts). Authored for play
// from the history, not surveyed: nothing says the houses were fought over.
//
// The attack runs east to west. Germany (red) starts in the coal yards east of
// the canal; Britain (blue) holds the crossings, then the streets, then the
// old town. The fought-over 256 x 160 m sits inside a 16 m dead zone lined
// with wire (as on Verdun): half extents stay multiples of 8 for the terrain
// patches.
const playWidth = 256,
  playDepth = 160,
  deadZone = 16,
  bankHeight = 2.4;
const width = playWidth + deadZone * 2,
  depth = playDepth + deadZone * 2;
const heights = new Float32Array(width * depth).fill(bankHeight);
const boxes: Box[] = [],
  vegetation: Box[] = [];

// The canal: 14 m of water between stone quays, straight past the town. Its
// three crossings are where the fighting starts.
const canalX = 92;
export const villageCanal: Canal = {
  points: [-96, -48, 0, 48, 96].map((z) => ({ x: canalX, z })),
  width: 14,
  bed: 0.4,
  water: 1.55,
  crossings: [
    // The railway bridge (Dease's machine guns held its town end), the road
    // swing bridge, and the lock gates further along.
    { id: "railway-bridge", x: canalX, z: -52, w: 24, d: 8, wreck: 3.3 },
    {
      id: "swing-bridge",
      x: canalX,
      z: 0,
      w: 24,
      d: 9,
      // Swung open along the town bank before the attack; Germany closes it
      // with the gear on that bank (Niemeyer swam over and did).
      swing: { start: "closed", winch: { x: canalX - 9.5, z: 6 }, pivot: { x: canalX - 7.4, z: -3.8 } },
    },
    { id: "lock", x: canalX, z: 52, w: 24, d: 6 },
    // Two coal barges the lightermen left moored across the cut between the
    // crossings: a quiet way over for a few men, one behind the other. The
    // northern one lies clear of the swing span, which reaches to z -22 along
    // the bank while it stands open.
    { id: "barge-north", x: canalX, z: -33, w: 19, d: 3 },
    { id: "barge-south", x: canalX, z: 27, w: 19, d: 3 },
  ],
};
// Shells wear a crossing down slowly: the ground under each deck is a causeway
// (that is what men walk on), and a deck gone in one salvo left a strip of
// meadow across the canal with the bridge's ironwork hanging over it.
const crossingHp = 2400;
const isBarge = (id: string) => id.startsWith("barge");
export const canalCentreX = (z: number) => {
  const p = villageCanal.points;
  for (let i = 1; i < p.length; i++)
    if (z <= p[i].z) {
      const t = (z - p[i - 1].z) / (p[i].z - p[i - 1].z);
      return p[i - 1].x + (p[i].x - p[i - 1].x) * t;
    }
  return p[p.length - 1].x;
};
const segmentDistance = (p: Vec, a: Vec, b: Vec) => {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
};
const canalDistance = (p: Vec) => {
  let d = Infinity;
  for (let i = 1; i < villageCanal.points.length; i++)
    d = Math.min(d, segmentDistance(p, villageCanal.points[i - 1], villageCanal.points[i]));
  return d;
};
const onCrossing = (x: number, z: number) =>
  villageCanal.crossings.some((c) => !c.swing && Math.abs(x - c.x) <= c.w / 2 && Math.abs(z - c.z) <= c.d / 2);
// Landing steps down both quays: where swimmers climb out. Each bank's flight
// runs 4.5 m into the water, leaving 5 m to swim between them. The bridges, the
// lock and the barges cut the canal into lengths, and each has a pair: a man who
// fell in where there was none could never get out.
export const landingSteps = [-68, -40, -26, 14, 38, 66].flatMap((z) =>
  [-1, 1].map((side) => {
    const edge = canalCentreX(z) + (side * villageCanal.width) / 2;
    return {
      id: `steps-${z}-${side < 0 ? "west" : "east"}`,
      x: edge - side * 1.7,
      z,
      w: 5.6,
      d: 3,
      low: villageCanal.bed,
      high: bankHeight,
      direction: side as 1 | -1,
    };
  }),
);

// Every place a flag stands in some mode. Flags take their letters per mode:
// west to east in domination, in the order of the attack's phases.
type Site = NonNullable<MapDefinition["landmarks"]>[number];
export const villageSites = {
  railwayBridge: { id: "railway-bridge", name: "Railway bridge", kind: "bunker", x: 79, z: -52, radius: 8 },
  swingBridge: { id: "swing-bridge", name: "Swing bridge", kind: "relay", x: 78, z: 0, radius: 8 },
  lock: { id: "lock", name: "The lock", kind: "bunker", x: 80, z: 52, radius: 8 },
  ...citySites,
} satisfies Record<string, Site>;
type SiteKey = keyof typeof villageSites;
const allSites: Site[] = Object.values(villageSites);

const site = (key: SiteKey, id: string, home?: "blue" | "red") => {
  const s = villageSites[key];
  return { id, name: s.name, x: s.x, z: s.z, ...(home ? { home } : {}) };
};

// Laid out on first use (src/lazy-map.ts).
const village = onceWork(function* () {
  // The canal cut through the ground.
  for (let row = 0; row < depth; row++)
    for (let col = 0; col < width; col++) {
      const x = col + 0.5 - width / 2,
        z = row + 0.5 - depth / 2;
      if (canalDistance({ x, z }) < villageCanal.width / 2 && !onCrossing(x, z)) heights[row * width + col] = villageCanal.bed;
    }
  const villageMap: MapDefinition = {
    id: "village",
    name: "Mons 1914",
    width,
    depth,
    navSpacing: 4,
    navigationPoints: [],
    buildings: [],
    streets: cityStreets,
    playArea: { width: playWidth, depth: playDepth },
    boundary: { warningTicks: 5 * 30, wireDepth: 3 },
    backdrop: true,
    canal: villageCanal,
    moment: bridgeFalls(villageCanal, bankHeight),
    // 1914: no gas yet, and no flame-throwers on the canal.
    gas: false,
    flamethrower: false,
    era: 1914,
    scoring: "domination",
    spawn: { blue: { x: -122, z: 0 }, red: { x: 123, z: 0 } },
    // Domination: seven flags end to end, the station and the town hall in the
    // British rear to the two bridges on the canal.
    sectors: [
      site("townHall", "A", "blue"),
      site("station", "B", "blue"),
      site("market", "C", "blue"),
      site("church", "D", "red"),
      site("brewery", "E", "red"),
      site("railwayBridge", "F", "red"),
      site("swingBridge", "G", "red"),
    ],
    landmarks: allSites.map((l) => ({ ...l })),
    // Capture the flag: each side has one flag well forward and two in its
    // depth; the carry ends at the side's own end of the town.
    ctfLayout: {
      pickups: [
        { id: "A", team: "blue", name: "Grand-Place", x: -68, z: 4 },
        { id: "B", team: "blue", name: "Station", x: citySites.station.x, z: citySites.station.z },
        { id: "C", team: "blue", name: "Market hall", x: citySites.market.x, z: citySites.market.z },
        { id: "D", team: "red", name: "Railway bridge", x: 79, z: -52 },
        { id: "E", team: "red", name: "Church", x: citySites.church.x, z: citySites.church.z },
        { id: "F", team: "red", name: "The lock", x: 80, z: 52 },
      ],
      drops: { blue: { name: "Town hall steps", x: -74, z: 13.5 }, red: { name: "Bridge street", x: 68, z: 3 } },
    },
    // Soldiers come back in the yards behind each of these their side still
    // holds, in domination, not all the way at the edge of the town.
    deployments: [
      { sector: "C", x: -60, z: 60 },
      { sector: "D", x: 66, z: 22 },
      { sector: "E", x: 66, z: -22 },
      { sector: "F", x: 104, z: -44 },
      { sector: "G", x: 106, z: 4 },
    ],
    boxes,
    vegetation,
    terrain: {
      columns: width,
      rows: depth,
      cellSize: 1,
      heights,
      bankHeight,
      rectangles: [],
      ramps: landingSteps,
      trenchLines: [],
      communicationRoutes: [],
      lining: [],
      craters: [],
      shellScars: [],
    },
  };
  const terrain = villageMap.terrain!;
  yield "map";
  terrain.banks = buildTrenchBanks(villageMap);
  const add = (
    id: string,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    kind: Box["kind"] = "masonry",
    extra: Partial<Box> = {},
  ) => {
    const b: Box = { id: "village-" + id, x, z, w, d, h, kind, baseY: groundHeight(x, z, villageMap), ...extra };
    boxes.push(b);
    return b;
  };

  // Stone quays along both banks: a low kerb the defenders lie behind, in 4 m
  // lengths, left open at each crossing.
  yield "map";
  for (let i = 1; i < villageCanal.points.length; i++) {
    const a = villageCanal.points[i - 1],
      b = villageCanal.points[i],
      length = Math.hypot(b.x - a.x, b.z - a.z);
    const nx = (b.z - a.z) / length,
      nz = -(b.x - a.x) / length;
    for (let s = 2; s < length; s += 4) {
      const t = s / length,
        cx = a.x + (b.x - a.x) * t,
        cz = a.z + (b.z - a.z) * t;
      if (Math.abs(cz) > playDepth / 2 + 4) continue;
      for (const side of [-1, 1]) {
        const x = cx + nx * side * (villageCanal.width / 2 + 0.4),
          z = cz + nz * side * (villageCanal.width / 2 + 0.4);
        if (villageCanal.crossings.some((c) => Math.abs(x - c.x) < c.w / 2 + 1 && Math.abs(z - c.z) < c.d / 2 + 1)) continue;
        if (landingSteps.some((r) => Math.abs(x - r.x) < 6 && Math.abs(z - r.z) < r.d / 2 + 2.2)) continue;
        // Axis-aligned boxes: the canal runs mostly north-south.
        add(`quay-${i}-${s}-${side}`, x, z, 0.8, 4.1, bankHeight - villageCanal.bed + 0.35, "masonry", { baseY: villageCanal.bed });
      }
    }
  }
  // Each crossing: a deck over the cut and parapets down its two sides to the
  // water, so it reads as a bridge from the bank (girders and the swing span
  // come with the landmarks).
  yield "map";
  for (const c of villageCanal.crossings) {
    // The swing span is drawn on its own, turning on its pivot.
    if (c.swing) continue;
    const cut = canalCentreX(c.z),
      span = villageCanal.width + 4;
    if (isBarge(c.id)) {
      const lm = { landmark: c.id },
        long = villageCanal.width + 1;
      add(`${c.id}-deck`, cut, c.z, long, c.d, 0.12, "wood", { ...lm, walkable: true, maxHp: crossingHp, baseY: bankHeight - 0.02 });
      // The hull down into the water, its gunwale a step above the deck.
      for (const side of [-1, 1])
        add(
          `${c.id}-hull-${side < 0 ? "n" : "s"}`,
          cut,
          c.z + side * (c.d / 2 + 0.15),
          long,
          0.3,
          bankHeight - villageCanal.bed + 0.35,
          "wood",
          {
            ...lm,
            maxHp: crossingHp,
            baseY: villageCanal.bed,
          },
        );
      // Coal tubs along the gunwales, to go to ground behind.
      for (const [i, [dx, side]] of [
        [-3.5, -1],
        [3, 1],
      ].entries())
        add(`${c.id}-tub-${i}`, cut + dx, c.z + side * 1.1, 1.3, 0.7, 0.8, "wood", { ...lm, farmProp: "crate", baseY: bankHeight + 0.1 });
      continue;
    }
    // The railway bridge is built in its two halves (src/nimy-landmarks.ts).
    if (c.id === "railway-bridge") continue;
    add(`${c.id}-deck`, cut, c.z, span, c.d, 0.12, "wood", { walkable: true, maxHp: crossingHp, baseY: bankHeight - 0.02 });
    for (const side of [-1, 1])
      add(`${c.id}-parapet-${side}`, cut, c.z + side * (c.d / 2 - 0.25), span, 0.5, bankHeight - villageCanal.water + 1.05, "wood", {
        baseY: villageCanal.water,
        maxHp: crossingHp,
      });
  }

  // The swing span's gear on the town's bank: a cast-iron winch drum.
  yield "map";
  for (const c of villageCanal.crossings)
    if (c.swing) add(`${c.id}-winch`, c.swing.winch.x, c.swing.winch.z, 0.9, 0.9, 1.05, "concrete", { baseY: bankHeight });

  yield "map";
  yield* buildCity(villageMap, add, bankHeight);

  // Cover at the flags that stand in the open: sandbags on the bridgeheads.
  yield "map";
  const bridgeheads: [SiteKey, number[][]][] = [
    [
      "railwayBridge",
      [
        [-4, -4.5, 0.7, 3],
        [3.5, 5, 0.7, 3],
        [0, 6, 3, 0.7],
      ],
    ],
    [
      "swingBridge",
      [
        [-1, -5.4, 3, 0.7],
        [-1, 5.8, 3, 0.7],
        [2.6, -3, 0.7, 2.6],
      ],
    ],
    [
      "lock",
      [
        [-1, -5, 3, 0.7],
        [2.4, 5, 0.7, 3],
      ],
    ],
  ];
  for (const [key, pieces] of bridgeheads) {
    const s = villageSites[key];
    pieces.forEach(([dx, dz, w, d], i) => add(`${s.id}-bags-${i}`, s.x + dx, s.z + dz, w, d, 0.85, "sandbag", { landmark: s.id }));
  }

  // The coal yards the attack forms up in, east of the canal: walls of stacked
  // coal and pit props, high enough to hide the men behind them.
  yield "map";
  [-68, -39, -24, -12, 14, 28, 40, 65].forEach((z, i) =>
    add(`coal-stack-${i}`, 106 + (i % 2) * 4, z, 1.7, 9.5, 2.3, "wood", { farmProp: "timber", maxHp: 260 }),
  );
  [-62, -30, 24, 56].forEach((z, i) =>
    add(`coal-shed-${i}`, 116, z, 6, 11, 4.2, "masonry", {
      maxHp: 500,
      architecture: {
        building: `coal-shed-${i}`,
        part: "wall",
        level: 0,
        style: "hainaut-brick-dark",
        exterior: -1,
        facade: { stories: 1, bays: 3, door: 1 },
      },
    }),
  );

  // The crossings' ironwork and gates (src/nimy-landmarks.ts).
  yield "map";
  addNimyLandmarks(villageMap, add, {
    canalWidth: villageCanal.width,
    bed: villageCanal.bed,
    water: villageCanal.water,
    railCrossing: villageCanal.crossings.find((c) => c.id === "railway-bridge")!,
    lockCrossing: villageCanal.crossings.find((c) => c.id === "lock")!,
  });
  // The bells hang in the belfry of the church tower.
  {
    const tower = villageMap.boxes.find((b) => b.id === "village-church-belfry")!;
    villageMap.bells = { x: tower.x, y: (tower.baseY ?? 0) + 1.5, z: tower.z };
  }

  // Fine waypoints round the flags on the quay and across each crossing, so
  // routes find the bridges.
  for (const s of [villageSites.railwayBridge, villageSites.swingBridge, villageSites.lock])
    for (let x = -8; x <= 8; x += 2) for (let z = -8; z <= 8; z += 2) villageMap.navigationPoints!.push({ x: s.x + x, z: s.z + z });
  for (const c of villageCanal.crossings)
    for (let x = -c.w / 2 - 2; x <= c.w / 2 + 2; x += 2) villageMap.navigationPoints!.push({ x: c.x + x, z: c.z });
  // Down each flight of landing steps and across the water between them.
  for (const r of landingSteps)
    for (let x = -r.w / 2 - 2; x <= r.w / 2 + 3; x += 1) villageMap.navigationPoints!.push({ x: r.x + x * r.direction, z: r.z });
  return villageMap;
});
export const villageMap: MapDefinition = lazyMap({ id: "village", name: "Mons 1914" }, () => village());

// The attack (the default): Germany comes out of the coal yards behind a short
// bombardment and storms the canal crossings; then fights through the streets
// (the brewery, the church, the market hall); then the old town, the town hall
// on the Grand-Place and the station. Britain falls back a line each time.
export const villageOffensiveMap: MapDefinition = lazyMap({ id: "village", name: "Mons 1914" }, function* () {
  yield* mapWork(villageMap);
  return {
    ...villageMap,
    // Over the barges and up the bank, round behind the bridgeheads.
    coveredWays: villageCanal.crossings
      .filter((c) => isBarge(c.id))
      .map(({ z }) => [
        { x: canalCentreX(z) + 22, z },
        { x: canalCentreX(z) - 14, z },
      ]),
    // The attack moves the spawns with the front instead.
    deployments: undefined,
    canal: {
      ...villageCanal,
      crossings: villageCanal.crossings.map((c) => (c.swing ? { ...c, swing: { ...c.swing, start: "open" as const } } : c)),
    },
    sectors: [
      site("railwayBridge", "A", "blue"),
      site("swingBridge", "B", "blue"),
      site("lock", "C", "blue"),
      site("brewery", "D", "blue"),
      site("church", "E", "blue"),
      site("market", "F", "blue"),
      site("townHall", "G", "blue"),
      site("station", "H", "blue"),
    ],
    offensive: {
      jobPlaces: monsPlaces,
      attacker: "red",
      // 40 rather than 50 (Cody, 2026-12-23): in bot matches about six enemies had
      // a line on a man near an open flag instead of nine, and flanking was as common.
      teamSize: 40,
      lull: true,
      phases: [
        { flags: ["A", "B", "C"], spawn: { red: { x: 123, z: 0 }, blue: { x: -4, z: 0 } } },
        { flags: ["D", "E", "F"], spawn: { red: { x: 68, z: 0 }, blue: { x: -80, z: 0 } } },
        { flags: ["G", "H"], spawn: { red: { x: -22, z: 0 }, blue: { x: -120, z: 0 } } },
      ],
      // Each crossing opens the town behind it (src/offensive-lanes.ts).
      lanes: [
        { name: "North", flags: ["A", "D", "H"] },
        { name: "Centre", flags: ["B", "E", "G"] },
        { name: "South", flags: ["C", "F"] },
      ],
      ambush: true,
      // The lanes stay apart; men only gather before each rush on the main effort's
      // flag.
      waves: true,
      // Germany won 10 of 16 bot matches at 40 a side with these, and 13 of 16
      // with 8.25 and 2.25 (2026-12-27).
      pool: { perSoldier: 7, perPhase: 2 },
      // For a battle of some ten minutes (src/battle-length.ts) the clock is far shorter
      // than the 510 and 375 it had, a flag falls in 7 s and the Germans come up 6 to 10 m
      // nearer: they won 3 of 6 so, and 1 of 4 on the clock alone (2027-01-01).
      clock: { start: 450, perPhase: 45 },
      captureTicks: 7 * 30,
      // At the whistle the grey columns march on the canal behind the guns.
      // Sunday morning: the bells ring for mass for the first seconds, until
      // the bombardment opens.
      zeroHour: { bombardSeconds: 25, quietSeconds: 9, creep: { liftMetres: 8, liftSeconds: 2.3 }, columns: { seconds: 90 } },
      // Domination and capture the flag play the seven flags end to end.
      even: () => villageMap,
    },
  };
});
