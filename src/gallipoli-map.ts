import { gallipoliPlaces } from "./job-places";
import { nekSlides, slideWay } from "./gallipoli-slide";
import { groundHeight, hillHeight, type Box, type MapDefinition, type TrenchLine } from "./map";
import { seatCover } from "./seat-cover";
import type { Vec } from "./engine/vec";
import { buildTrenchBanks } from "./trench-banks";
import { lazyMap, onceWork } from "./lazy-map";
import { coastalRules } from "./coastal-scenery";
import { gallipoliTurrets } from "./fleet";
import { cliffPath, gullyLines, gallipoliGround, gallipoliHeight, shoreX } from "./gallipoli-terrain";
import { gallipoliLandmarkClearings, landmarkSpots as spot } from "./gallipoli-dressing";

// Gallipoli: Anzac, 6 to 8 August 1915, authored for play rather than
// reconstructed. ANZAC (blue) lands on the beach on the west and climbs; the
// Ottoman army (red) holds the ridge and the summit on the east, with its
// spawn on the reverse slope below Battleship Hill. The ground is
// src/gallipoli-terrain.ts: a 45 m climb through scrub gullies, baked into
// the terrain's `hill` field so the trenches below follow it.
//
// Two lanes climb side by side. North: Table Top (A), the Nek (E), Baby 700
// (F), Chunuk Bair (G). South: Owen's Gully (B), Lone Pine (D), Scrubby
// Knoll (H). Plugge's Plateau divides them below the ridge and Monash Valley
// joins them behind it, with Quinn's Post (C) on its rim between the lanes.
// On the ridge the two sides' trenches are 16 to 25 m apart.
//
// The fought-over 208 x 144 m area sits inside a 16 m dead zone. Terrain
// patches are 8 m and start at whole multiples of 8, so both half extents stay
// multiples of 8. The sea is part of the terrain on the west and closed to
// movement by the coast.
const playWidth = 208,
  playDepth = 144,
  deadZone = 16,
  bankHeight = 2.4;
const width = playWidth + deadZone * 2,
  depth = playDepth + deadZone * 2;
type Team = "blue" | "red";
const sideOf = (team: Team) => (team === "blue" ? -1 : 1);

// The hillside under everything, at the terrain's 2 m triangles. Ground on a
// flat map stands at the bank height; here it stands at its height above the
// sea, plus the sea's level.
// Laid out on first use (src/lazy-map.ts).
const gallipoli = onceWork(function* () {
  const spacing = 2,
    hillColumns = width / spacing + 1,
    hillRows = depth / spacing + 1;
  const hillValues = new Float32Array(hillColumns * hillRows);
  yield "map";
  for (let row = 0; row < hillRows; row++)
    for (let col = 0; col < hillColumns; col++)
      hillValues[row * hillColumns + col] =
        gallipoliHeight(col * spacing - width / 2, row * spacing - depth / 2) + coastalRules.seaLevel - bankHeight;

  const heights = new Float32Array(width * depth).fill(bankHeight);
  const terrain: NonNullable<MapDefinition["terrain"]> = {
    bankHeight,
    cellSize: 1,
    columns: width,
    rows: depth,
    heights,
    rectangles: [],
    ramps: [],
    lining: [],
    craters: [],
    shellScars: [],
    depressions: [],
    trenchLines: [],
    communicationRoutes: [],
    branchRoutes: [],
    shelterBays: [],
    hill: { originX: -width / 2, originZ: -depth / 2, spacing, columns: hillColumns, rows: hillRows, values: hillValues },
  };
  const boxes: Box[] = [],
    vegetation: Box[] = [];
  const platforms: { x: number; z: number; w: number; d: number; h: number }[] = [];
  const dig = (x: number, z: number, w: number, d: number, h = 0) => terrain.rectangles.push({ x, z, w, d, h });
  const ramp = (x: number, z: number, w: number, d: number, low: number, high: number, direction: 1 | -1) =>
    terrain.ramps.push({ x, z, w, d, low, high, direction });
  // A 2 m communication trench through axis-aligned turns.
  function route(points: Vec[], team: Team, h = 0, branch = false) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      dig((a.x + b.x) / 2, (a.z + b.z) / 2, Math.abs(a.x - b.x) + 2, Math.abs(a.z - b.z) + 2, h);
    }
    (branch ? terrain.branchRoutes! : terrain.communicationRoutes!).push({ team, entrance: points[0], points });
  }

  // ---------------------------------------------------------------------------
  // The flags, on the places the ground was shaped for.
  const place = gallipoliGround.places;
  // Lettered in the order the attack takes them, two to a phase.
  const sectors: MapDefinition["sectors"] = [
    { id: "A", name: "Table Top", x: place.tableTop.x, z: place.tableTop.z, home: "blue" },
    { id: "B", name: "Owen's Gully", x: place.owensGully.x, z: place.owensGully.z, home: "blue" },
    { id: "C", name: "Quinn's Post", x: place.quinnsPost.x, z: place.quinnsPost.z },
    { id: "D", name: "Lone Pine", x: place.lonePine.x, z: place.lonePine.z },
    { id: "E", name: "The Nek", x: place.nek.x, z: place.nek.z },
    { id: "F", name: "Baby 700", x: place.baby700.x, z: place.baby700.z },
    { id: "G", name: "Chunuk Bair", x: place.chunukBair.x, z: place.chunukBair.z, home: "red" },
    { id: "H", name: "Scrubby Knoll", x: place.scrubbyKnoll.x, z: place.scrubbyKnoll.z, home: "red" },
  ];
  const flag = (id: string) => sectors.find((s) => s.id === id)!;

  // ---------------------------------------------------------------------------
  // Trench lines: zigzags of fire bays, as on the Western Front maps, but short
  // and set on the ridge's two plateaus. ANZAC holds Russell's Top facing the
  // Nek and the line in front of Lone Pine; the Ottoman front trenches face them
  // 20 to 25 m away, with more lines behind up to the summit.
  type LineSpec = {
    team: Team;
    x: number;
    role: "front" | "rear";
    z0: number;
    z1: number;
    floor: { offset: number; half: number };
    step: boolean;
    lengths: number[];
    jogs: number[];
  };
  const lineSpecs: LineSpec[] = [
    // The Nek: Russell's Top and the Ottoman trenches across the saddle.
    {
      team: "blue",
      x: -6,
      role: "front",
      z0: -56,
      z1: -28,
      floor: { offset: 1, half: 2 },
      step: true,
      lengths: [9, 10, 9],
      jogs: [0, -2, 1],
    },
    {
      team: "red",
      x: 18,
      role: "front",
      z0: -56,
      z1: -28,
      floor: { offset: 1, half: 2 },
      step: true,
      lengths: [10, 8, 10],
      jogs: [0, 2, -1],
    },
    // Lone Pine: the ANZAC jump-off line and the Ottoman front trench, roofed in
    // the real one; the open trenches behind it.
    {
      team: "blue",
      x: -8,
      role: "front",
      z0: 20,
      z1: 66,
      floor: { offset: 1, half: 2 },
      step: true,
      lengths: [12, 10, 14, 10],
      jogs: [0, -2, 1, -1],
    },
    {
      team: "red",
      x: 14,
      role: "front",
      z0: 22,
      z1: 64,
      floor: { offset: 1, half: 2 },
      step: true,
      lengths: [10, 12, 10, 10],
      jogs: [0, 2, -1, 1],
    },
    {
      team: "red",
      x: 27,
      role: "rear",
      z0: 24,
      z1: 62,
      floor: { offset: 0.5, half: 1.5 },
      step: true,
      lengths: [12, 14, 12],
      jogs: [0, -2, 1],
    },
    // Behind the Nek, under Baby 700.
    {
      team: "red",
      x: 34,
      role: "rear",
      z0: -58,
      z1: -26,
      floor: { offset: 0.5, half: 1.5 },
      step: true,
      lengths: [10, 12, 10],
      jogs: [0, 2, -1],
    },
    // The summit line, west of Chunuk Bair and Scrubby Knoll.
    {
      team: "red",
      x: 52,
      role: "rear",
      z0: -62,
      z1: -22,
      floor: { offset: 0, half: 1 },
      step: false,
      lengths: [14, 12, 14],
      jogs: [0, -2, 1],
    },
    {
      team: "red",
      x: 52,
      role: "rear",
      z0: 20,
      z1: 60,
      floor: { offset: 0, half: 1 },
      step: false,
      lengths: [12, 14, 14],
      jogs: [0, 2, -1],
    },
    // Quinn's Post: the ANZAC line on the lip of Monash Valley and the Ottoman
    // trench 16 m across from it, at the head of the valley between the lanes.
    { team: "blue", x: -7, role: "front", z0: -8, z1: 14, floor: { offset: 1, half: 2 }, step: true, lengths: [8, 7, 7], jogs: [0, 1, -1] },
    { team: "red", x: 9, role: "front", z0: -10, z1: 16, floor: { offset: 1, half: 2 }, step: true, lengths: [9, 8, 9], jogs: [0, -1, 1] },
  ];
  const steps: { team: Team; s: number; x: number; z0: number; z1: number }[] = [];
  yield "map";
  for (const spec of lineSpecs) {
    const s = sideOf(spec.team),
      sections: TrenchLine["sections"] = [];
    for (let z = spec.z0, i = 0; z < spec.z1 - 2; i++) {
      const length = Math.min(spec.lengths[i % spec.lengths.length], spec.z1 - z);
      sections.push({ x: spec.x + s * spec.jogs[i % spec.jogs.length], z: z + length / 2, length });
      z += length;
    }
    terrain.trenchLines!.push({ team: spec.team, role: spec.role, sections, floor: spec.floor });
    const floorX = (x: number) => x - s * spec.floor.offset,
      fw = spec.floor.half * 2;
    sections.forEach((section, k) => {
      dig(floorX(section.x), section.z, fw, section.length);
      const next = sections[k + 1];
      if (next) {
        const a = floorX(section.x),
          b = floorX(next.x);
        dig((a + b) / 2, section.z + section.length / 2, Math.abs(a - b) + fw, 2);
      }
      if (spec.step && section.length >= 8)
        steps.push({
          team: spec.team,
          s,
          x: floorX(section.x) - s * (spec.floor.half - 0.5),
          z0: section.z - section.length / 2 + 1.5,
          z1: section.z + section.length / 2 - 1.5,
        });
    });
  }
  const lines = terrain.trenchLines!;
  function floorAt(line: TrenchLine, z: number) {
    const section = line.sections.find((q) => Math.abs(q.z - z) <= q.length / 2 - 1);
    return section && section.x - sideOf(line.team) * (line.floor?.offset ?? 0);
  }
  function fit(line: TrenchLine, z: number) {
    for (let dz = 0; dz <= 4; dz += 0.5)
      for (const sign of [1, -1]) {
        const x = floorAt(line, z + sign * dz);
        if (x !== undefined) return { x, z: z + sign * dz };
      }
    throw Error(`Gallipoli: no ${line.team} floor near z ${z}`);
  }
  // In lineSpecs' order.
  const [nekAnzac, nekOttoman, pineAnzac, pineOttoman, pineRear, baby700, summitNorth, summitSouth, quinnsAnzac, quinnsOttoman] = lines;

  // Ottoman communication trenches: from each front up through the lines behind
  // it to the summit, and out of the summit lines toward the spawn.
  yield "map";
  for (const [near, far, zs] of [
    [nekOttoman, baby700, [-48, -34]],
    [baby700, summitNorth, [-52, -27]],
    [pineOttoman, pineRear, [30, 50]],
    [pineRear, summitSouth, [34, 54]],
  ] as const)
    for (const z of zs) {
      const a = fit(near, z),
        b = fit(far, z + 3),
        mid = Math.round((a.x + b.x) / 2);
      route([b, { x: mid, z: b.z }, { x: mid, z: a.z }, a], "red");
    }
  yield "map";
  for (const [line, zs] of [
    [summitNorth, [-54, -30]],
    [summitSouth, [28, 52]],
    [quinnsOttoman, [-2, 8]],
  ] as const)
    for (const target of zs) {
      const { x, z } = fit(line, target);
      ramp(x + 5.5, z, 9, 3, 0, bankHeight, 1);
    }
  // Ramps out of the rear of each ANZAC line, down toward Monash Valley, and
  // sally ramps forward out of every front line.
  yield "map";
  for (const [line, zs] of [
    [nekAnzac, [-50, -34]],
    [pineAnzac, [26, 44, 60]],
    [quinnsAnzac, [-4, 10]],
  ] as const)
    for (const target of zs) {
      const { x, z } = fit(line, target);
      ramp(x - 5.5, z, 9, 3, 0, bankHeight, -1);
    }
  yield "map";
  for (const [line, zs] of [
    [nekAnzac, [-46, -38]],
    [nekOttoman, [-50, -34]],
    [pineAnzac, [34, 54]],
    [pineOttoman, [26, 58]],
    [pineRear, [44]],
    [baby700, [-55, -38]],
    [quinnsOttoman, [-5, 11]],
    [summitNorth, [-44, -36]],
  ] as const)
    for (const target of zs) {
      const { x, z } = fit(line, target),
        s = sideOf(line.team);
      ramp(x - s * (line.floor!.half + 4), z, 9, 3, 0, bankHeight, -s as 1 | -1);
    }

  // A, G and H: shallow pits on the spur and knoll tops, with a ramp in from each side.
  yield "map";
  for (const id of ["A", "G", "H"]) {
    const { x, z } = flag(id);
    dig(x, z, 14, 12, 1.2);
    ramp(x - 9, z + 3, 4, 3, 1.2, bankHeight, -1);
    ramp(x + 9, z - 3, 4, 3, 1.2, bankHeight, 1);
  }
  // Baby 700's trench (F stands in it, as the Nek's flag does in its own)
  // opens out of its rear onto the slope up to the summit line, so the attack
  // can go on through it.
  {
    const { x, z } = fit(baby700, -33);
    ramp(x + 5.5, z, 9, 3, 0, bankHeight, 1);
  }
  // G and H join the summit line behind them.
  yield "map";
  for (const id of ["G", "H"]) {
    const { x, z } = flag(id),
      line = id === "H" ? summitSouth : summitNorth,
      a = fit(line, z - 4);
    route([a, { x: x - 7, z: a.z }], "red", 0, true);
    // The ramp runs right up to the pit: the branch is dug a metre past its
    // end, and a ramp that stopped short left a pocket a bot could not climb out of.
    ramp(x - 7.5, a.z, 3, 2, 0, 1.2, 1);
  }
  // B: a bombing sap from the head of Owen's Gully up toward Lone Pine.
  {
    const { x, z } = flag("B");
    route(
      [
        { x: x + 9, z: z - 4 },
        { x: x + 9, z: z - 12 },
        { x: x + 22, z: z - 12 },
      ],
      "red",
      0,
      true,
    );
    ramp(x + 6.5, z - 4, 3, 2, 0, bankHeight, -1);
  }

  // Lone Pine: the ANZAC tunnels. Two covered saps run out under no man's land
  // from the front line and break surface 7 to 9 m short of the Ottoman trench,
  // so the attack can come up close without crossing the whole plateau in the
  // open. The ramp out is long, because the plateau rises toward the Ottomans.
  const tunnels = [37.5, 44].map((z) => {
    const a = fit(pineAnzac, z),
      mouth = 1.5;
    route(
      [
        { x: a.x, z: a.z },
        { x: mouth, z: a.z },
      ],
      "blue",
      0,
      true,
    );
    ramp(mouth + 2, a.z, 4, 2.4, 0, bankHeight, 1);
    return { from: a.x + 2, to: mouth, z: a.z };
  });
  // Bake the dug rectangles, then the firing steps on top of them.
  const bake = (r: { x: number; z: number; w: number; d: number }, h: number, raise = false) => {
    const c0 = Math.max(0, Math.ceil(r.x - r.w / 2 + width / 2 - 0.5)),
      c1 = Math.min(width - 1, Math.floor(r.x + r.w / 2 + width / 2 - 0.5));
    const r0 = Math.max(0, Math.ceil(r.z - r.d / 2 + depth / 2 - 0.5)),
      r1 = Math.min(depth - 1, Math.floor(r.z + r.d / 2 + depth / 2 - 0.5));
    for (let row = r0; row <= r1; row++)
      for (let col = c0; col <= c1; col++) {
        const cx = col + 0.5 - width / 2,
          cz = row + 0.5 - depth / 2;
        if (Math.abs(cx - r.x) < r.w / 2 && Math.abs(cz - r.z) < r.d / 2)
          heights[row * width + col] = raise ? h : Math.min(heights[row * width + col], h);
      }
  };
  for (const r of terrain.rectangles) bake(r, r.h);
  const junctions = [
    ...[...terrain.communicationRoutes!, ...terrain.branchRoutes!].flatMap((r) =>
      r.points.slice(1).map((b, i) => {
        const a = r.points[i];
        return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, w: Math.abs(a.x - b.x) + 2, d: Math.abs(a.z - b.z) + 2 };
      }),
    ),
    ...terrain.ramps.filter((r) => r.w > 2),
  ];
  const atJunction = (x: number, z: number, margin: number) =>
    junctions.some((j) => Math.abs(j.x - x) < j.w / 2 + margin && Math.abs(j.z - z) < j.d / 2 + margin);
  // A 0.85 m firing step along the enemy wall, split around every junction.
  for (const step of steps) {
    let start: number | null = null;
    const finish = (end: number) => {
      if (start !== null && end - start >= 3) {
        const z = (start + end) / 2,
          d = end - start;
        platforms.push({ x: step.x, z, w: 1, d, h: 0.85 });
        ramp(step.x + step.s, z, 1, d, 0, 0.85, -step.s as 1 | -1);
      }
      start = null;
    };
    for (let z = step.z0; z < step.z1; z += 0.5) {
      if (atJunction(step.x, z + 0.25, 0.8) || atJunction(step.x + step.s, z + 0.25, 0.8)) finish(z);
      else start ??= z;
    }
    finish(step.z1);
  }
  for (const p of platforms) bake(p, p.h, true);

  // The coastline: the land east of the waterline, closed beyond the terrain
  // edges where nothing is drawn and no edge is near enough to close ground.
  const coast: Vec[] = [];
  for (let z = -100; z <= 100; z += 4) coast.push({ x: shoreX(z), z });
  coast.push({ x: 200, z: 100 }, { x: 200, z: -100 });

  const gallipoliMap: MapDefinition = {
    id: "gallipoli",
    name: "Gallipoli",
    width,
    depth,
    navSpacing: 4,
    scoring: "domination",
    playArea: { width: playWidth, depth: playDepth },
    boundary: { warningTicks: 5 * 30, wireDepth: 3 },
    backdrop: true,
    // Neither side used gas at Gallipoli, and the flame kit stays home.
    gas: false,
    flamethrower: false,
    defaultTeamSize: 50,
    maxTeamSize: 64,
    coast,
    // The fleet offshore is ANZAC's artillery, and cannot reach dead ground.
    navalGunfire: { team: "blue", guns: gallipoliTurrets() },
    navigationPoints: [],
    // ANZAC on the beach; the Ottoman army behind the crest, out of sight of the sea.
    spawn: { blue: { x: -85, z: 0 }, red: { x: 96, z: 0 } },
    // Attack and defend by default (?mode=domination for flags both ways). The
    // Ottoman line comes forward to hold the first spurs, then falls back to the
    // crest; ANZAC follows up behind each line it takes.
    offensive: {
      attacker: "blue",
      // 40 rather than 50 (Cody, 2026-12-23): in bot matches a man near an open
      // flag had about a quarter fewer enemies with a line on him (docs/MATCH_ANALYTICS.md).
      teamSize: 40,
      lull: true,
      jobPlaces: gallipoliPlaces,
      // August 1915 in order: the foothills, Lone Pine and Quinn's Post as the
      // diversion, the Nek and Baby 700, then the summit. The fight swings
      // south and centre, then north, then up.
      phases: [
        { flags: ["A", "B"], spawn: { red: { x: 48, z: 0 } } },
        { flags: ["C", "D"], spawn: { blue: { x: -16, z: 0 }, red: { x: 90, z: 0 } } },
        // One hill at a time, with ANZAC coming up behind it.
        { flags: ["E"], spawn: { blue: { x: -6, z: -34, half: 24 }, red: { x: 96, z: 0 } } },
        { flags: ["F"], spawn: { blue: { x: 6, z: -34, half: 24 }, red: { x: 96, z: 0 } } },
        // Scrubby Knoll alone, then the summit alone: the whole battle ends on
        // Chunuk Bair, with the Dardanelles in sight beyond it.
        { flags: ["H"], spawn: { blue: { x: 32, z: 38, half: 22 }, red: { x: 96, z: 0 } } },
        { flags: ["G"], spawn: { blue: { x: 32, z: -40, half: 22 }, red: { x: 96, z: 0 } } },
      ],
      waves: true,
      goRound: 3,
      // Four men in a line, ANZAC coming up 8 to 12 m nearer and a flag falling in 10 s, since
      // the whole attack has about eight minutes (src/battle-length.ts). With the ways round it
      // won 5 of 8 bot battles so, and 7 of 8 with half a minute more (2027-01-02).
      stand: 4,
      // With the quiet after each flag and the Nek's cliff to blow, ANZAC won 9 of 10
      // bot matches at 40 a side with 4.5 and 1.25, 5 of 16 with 3.5 and 1, and 9 of 14 with these (2026-12-28).
      pool: { perSoldier: 3.5, perPhase: 1.25 },
      clock: { start: 420, perPhase: 10 },
      captureTicks: 10 * 30,
      // August 1915: the ships and the few guns ashore shelled the Ottoman
      // trenches, then lifted at zero hour and the line went over. There was no
      // creeping barrage yet; whoever crossed did it in the open.
      // Each later line gets its own short shelling from the ships before the
      // whistles blow again.
      zeroHour: { bombardSeconds: 20, phaseBombard: 8 },
    },
    moment: nekSlides(),
    // Round the north of the Nek and on behind Chunuk Bair, and round the south of Scrubby Knoll.
    coveredWays: [[...cliffPath.points.map(({ x, z }) => ({ x, z })), ...gullyLines[0].slice(1)], gullyLines[1]],
    boxes,
    vegetation,
    terrain,
    sectors,
    landmarks: [
      { id: "A", name: "Table Top", kind: "gunpit", x: flag("A").x, z: flag("A").z, radius: 9 },
      { id: "B", name: "Owen's Gully", kind: "woodland", x: flag("B").x, z: flag("B").z, radius: 9 },
      { id: "C", name: "Quinn's Post", kind: "bunker", x: flag("C").x, z: flag("C").z, radius: 10 },
      { id: "D", name: "Lone Pine", kind: "bunker", x: flag("D").x, z: flag("D").z, radius: 12 },
      { id: "E", name: "The Nek", kind: "bunker", x: flag("E").x, z: flag("E").z, radius: 10 },
      { id: "F", name: "Baby 700", kind: "bunker", x: flag("F").x, z: flag("F").z, radius: 10 },
      { id: "G", name: "Chunuk Bair", kind: "gunpit", x: flag("G").x, z: flag("G").z, radius: 9 },
      { id: "H", name: "Scrubby Knoll", kind: "relay", x: flag("H").x, z: flag("H").z, radius: 9 },
    ],
  };
  const map = gallipoliMap;
  terrain.banks = buildTrenchBanks(map);
  // Height of the dug-out ground under the hillside, so the rules written for
  // flat maps (a trench is below the bank) still read the same.
  const local = (x: number, z: number) => groundHeight(x, z, map) - hillHeight(x, z, map);

  // ---------------------------------------------------------------------------
  // Cover. `add` places a box on the finished ground.
  const add = (
    id: string,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    kind: Box["kind"] = "sandbag",
    extra: Partial<Box> = {},
  ) => {
    const b: Box = { id: `gp-${id}`, x, z, w, d, h, kind, ...extra };
    boxes.push(b);
    return b;
  };
  // A: sandbags round the Table Top outpost's west and north lips.
  {
    const { x, z } = flag("A");
    add("tabletop-bags-0", x - 7.6, z - 1, 0.8, 3, 0.75, "sandbag", { landmark: "A" });
    add("tabletop-bags-1", x - 2, z - 6.7, 3, 0.8, 0.75, "sandbag", { landmark: "A" });
    add("tabletop-bags-2", x + 3, z + 6.7, 3, 0.8, 0.75, "sandbag", { landmark: "A" });
  }
  // B: Ottoman sniper posts on the spurs either side of the gully head.
  for (const [i, [dx, dz]] of [
    [-6, -13],
    [-4, 14],
  ].entries()) {
    const { x, z } = flag("B");
    add(`sniper-${i}-0`, x + dx, z + dz, 2.4, 0.8, 0.8, "sandbag", { landmark: "B" });
    add(`sniper-${i}-1`, x + dx - 1.6, z + dz + (dz < 0 ? 1.1 : -1.1), 0.8, 2, 0.8, "sandbag", { landmark: "B" });
  }
  // H: the command post's dugout walls; G: sandbags round the summit pit.
  {
    const { x, z } = flag("H");
    add("knoll-post-0", x + 3, z - 2.5, 3, 0.6, 1.6, "wood", { landmark: "H" });
    add("knoll-post-1", x + 4.6, z - 0.6, 0.6, 3.2, 1.6, "wood", { landmark: "H" });
    add("knoll-bags", x - 3, z + 6.7, 3, 0.8, 0.75, "sandbag", { landmark: "H" });
  }
  {
    const { x, z } = flag("G");
    add("summit-bags-0", x - 7.6, z, 0.8, 3, 0.75, "sandbag", { landmark: "G" });
    add("summit-bags-1", x + 1, z - 6.7, 3, 0.8, 0.75, "sandbag", { landmark: "G" });
  }
  // The beach: stacked stores and a sandbag wall at each end of the ANZAC line,
  // lighters drawn up on the sand, and dugouts terraced into the foot of the slope.
  for (const [i, [x, z, w, d, h, kind]] of (
    [
      [-88, -30, 2.4, 1.4, 1.1, "wood"],
      [-86, -27, 1.4, 1.2, 0.9, "wood"],
      [-82, 12, 2.6, 1.6, 1.2, "wood"],
      [-84, 30, 1.6, 1.2, 0.9, "wood"],
      [-83, -52, 3, 0.8, 0.8, "sandbag"],
      [-83, 58, 3, 0.8, 0.8, "sandbag"],
      [-89, 18, 1.2, 1.2, 0.7, "wood"],
      [-87, 20.5, 2, 1.2, 1, "wood"],
      [-88, -12, 1.6, 2.4, 0.9, "wood"],
      [-86, 44, 1.2, 1.6, 0.8, "wood"],
      [-89, -40, 2.2, 1.2, 1, "wood"],
    ] as const
  ).entries())
    add(`beach-${i}`, x, z, w, d, h, kind, kind === "wood" ? { farmProp: "crate" } : {});
  for (const [i, z] of [-20, 36].entries()) {
    const x = shoreX(z) + 4.5;
    add(`lighter-${i}`, x, z, 2.4, 7, 0.95, "wood", { landmark: "beach" });
  }
  for (const [i, z] of [-46, -24, -6, 8, 26, 50].entries()) {
    // A sandbag front and a timber lintel where the beach meets the first slope.
    const x = -77.5;
    add(`dugout-${i}-bags`, x - 0.4, z, 0.8, 2.6, 0.9, "sandbag", { landmark: "beach" });
    add(`dugout-${i}-lintel`, x - 0.1, z, 0.3, 2.2, 0.22, "wood", {
      landmark: "beach",
      baseY: 1.25,
      supports: [0, 1].map((j) => `gp-dugout-${i}-post-${j}`),
    });
    add(`dugout-${i}-post-0`, x - 0.1, z - 1.05, 0.22, 0.22, 1.25, "wood", { landmark: "beach" });
    add(`dugout-${i}-post-1`, x - 0.1, z + 1.05, 0.22, 0.22, 1.25, "wood", { landmark: "beach" });
  }
  for (const b of boxes) b.baseY = groundHeight(b.x, b.z, map) - 0.03 + (b.baseY ?? 0);

  // Lone Pine: the Ottoman trenches, front and support, roofed with pine logs, earthed over and
  // flush with the ground, in short lengths with gaps between them where the
  // attackers dropped in. The roof covers the rear half of the floor, so the
  // firing step and the ramp up to it stay open along the front wall, and the
  // flag pole stands in a gap. Each length rests on log posts
  // against the rear wall: shell the posts away and the roof comes down.
  {
    const d = flag("D");
    for (const line of [pineOttoman, pineRear]) {
      const s = sideOf(line.team),
        half = line.floor!.half;
      for (const section of line.sections) {
        const floorX = section.x - s * line.floor!.offset;
        const x0 = floorX + s * (line === pineRear ? 0 : 0.3),
          x1 = floorX + s * half,
          cx = (x0 + x1) / 2,
          w = Math.abs(x1 - x0);
        for (let z = section.z - section.length / 2 + 0.6; z + 3 <= section.z + section.length / 2 - 0.6; z += 4) {
          const cz = z + 1.5;
          if (Math.hypot(cx - d.x, cz - d.z) < 3.8 || atJunction(cx, z, 0.6) || atJunction(cx, z + 3, 0.6)) continue;
          const floor = groundHeight(cx, cz, map),
            id = `pine-roof-${boxes.length}`;
          const posts = [z + 0.15, z + 2.85].map((pz, j) =>
            add(`${id}-post-${j}`, x1 - s * 0.12, pz, 0.22, 0.22, bankHeight - 0.25, "log", { landmark: "D", baseY: floor - 0.03 }),
          );
          add(id, cx, cz, w, 3, 0.25, "log", { landmark: "D", baseY: floor + bankHeight - 0.25, supports: posts.map((b) => b.id!) });
        }
      }
    }
  }
  // The tunnels' roofs: pine logs earthed over, flush with the plateau, on a
  // post either side of each length; shell the posts and the length comes down.
  // Laid back from the mouth, so the roof ends short of the ramp out and a
  // man stands clear of it where the floor starts to climb.
  for (const [t, tunnel] of tunnels.entries())
    for (let x = tunnel.to - 1.5; x - 2 >= tunnel.from - 0.01; x -= 2) {
      // The floor climbs with the plateau, so each length is set by its higher,
      // eastern end (and a man's reach past it): it never comes down on a head.
      const cx = x - 1,
        floor = groundHeight(cx, tunnel.z, map),
        top = groundHeight(x + 0.6, tunnel.z, map),
        id = `tunnel-${t}-roof-${Math.round(x * 10)}`;
      const posts = [-1, 1].map((side) =>
        add(`${id}-post-${side < 0 ? "n" : "s"}`, cx, tunnel.z + side * 0.92, 0.18, 0.18, top - floor + bankHeight - 0.25, "log", {
          landmark: "D",
          baseY: floor - 0.03,
        }),
      );
      add(id, cx, tunnel.z, 2, 2.4, 0.25, "log", { landmark: "D", baseY: top + bankHeight - 0.25, supports: posts.map((b) => b.id!) });
    }
  // The Nek: sandbag parados along the rear lip of both lines, broken where a
  // route or ramp leaves, so the step's view over the front lip stays clear.
  for (const line of [nekAnzac, nekOttoman]) {
    const s = sideOf(line.team),
      half = line.floor!.half;
    for (const section of line.sections) {
      const x = section.x - s * line.floor!.offset + s * (half + 1.05);
      for (let z = section.z - section.length / 2 + 0.6; z + 1.6 <= section.z + section.length / 2; z += 2.2) {
        if (atJunction(x, z + 0.8, 0.6)) continue;
        add(`nek-parados-${boxes.length}`, x, z + 0.8, 0.9, 1.6, 0.6, "sandbag", {
          landmark: "E",
          baseY: groundHeight(x, z + 0.8, map) - 0.03,
        });
      }
    }
  }
  // Landmarks for the south and centre flags, so each reads from a distance:
  // what stands on the bank is cover; the finer work (tents, netting, the
  // spring, loophole plates) is drawn by gallipoli-dressing and never collides.
  const on = (x: number, z: number) => groundHeight(x, z, map) - 0.03;
  const landmarkTrees: Box[] = [];
  // Ground kept free of scrub round the landmarks and the dressing beside them.
  const clearings = gallipoliLandmarkClearings(sectors);
  // D: the lone pine itself, left standing on the plateau when the Ottomans
  // felled the rest for their trench roofs: a tall trunk, splintered at the top,
  // and the stumps of the others across the open ground.
  {
    const d = flag("D"),
      x = d.x + spot.lonePine[0],
      z = d.z + spot.lonePine[1];
    landmarkTrees.push({
      id: "gp-lone-pine",
      landmark: "D",
      kind: "tree",
      treeStyle: "pine",
      x,
      z,
      w: 0.7,
      d: 0.7,
      h: 9.5,
      baseY: groundHeight(x, z, map),
      maxHp: 260,
    });
    for (const [i, [dx, dz]] of spot.stumps.entries())
      add(`pine-stump-${i}`, d.x + dx, d.z + dz, 0.55, 0.55, 0.45 + (i % 3) * 0.15, "stump", {
        landmark: "D",
        baseY: on(d.x + dx, d.z + dz),
      });
  }
  // C: Quinn's Post, clinging to the lip of Monash Valley: a sandbag tower
  // behind the ANZAC line for the snipers and periscopes.
  {
    const c = flag("C"),
      x = c.x + spot.quinnsTower[0],
      z = c.z + spot.quinnsTower[1];
    // Built up from the low side of the slope it stands on.
    const top = on(x, z) + 2.6,
      foot = Math.min(...[-1, 1].flatMap((dx) => [-1, 1].map((dz) => on(x + dx, z + dz))));
    add("quinns-tower", x, z, 2, 2, top - foot, "sandbag", { landmark: "C", baseY: foot });
  }
  // B: brush screens in front of the Ottoman sniper hides, and a dead tree
  // over the spring in the gully floor.
  for (const [i, [dx, dz]] of spot.snipers.entries()) {
    const b = flag("B"),
      x = b.x + dx - 2.6,
      z = b.z + dz;
    vegetation.push({
      id: `gp-sniper-screen-${i}`,
      landmark: "B",
      kind: "brush",
      x,
      z,
      w: 1.2,
      d: 2.6,
      h: 1.15,
      baseY: groundHeight(x, z, map) - 0.025,
    });
  }
  {
    const b = flag("B"),
      x = b.x + spot.snag[0],
      z = b.z + spot.snag[1];
    landmarkTrees.push({
      id: "gp-gully-snag",
      landmark: "B",
      kind: "tree",
      treeStyle: "bare",
      x,
      z,
      w: 0.55,
      d: 0.55,
      h: 6.5,
      baseY: groundHeight(x, z, map),
    });
  }
  // A: brush-roofed shelters on the outpost's reverse side, on log posts.
  for (const [i, [dx, dz]] of spot.shelters.entries()) {
    const a = flag("A"),
      x = a.x + dx,
      z = a.z + dz;
    for (const [j, [px, pz]] of [
      [-1.3, -1.1],
      [1.3, -1.1],
      [-1.3, 1.1],
      [1.3, 1.1],
    ].entries())
      add(`shelter-${i}-post-${j}`, x + px, z + pz, 0.16, 0.16, 1.7, "wood", { landmark: "A", baseY: on(x + px, z + pz) });
  }
  vegetation.push(...landmarkTrees);
  // E: stepped Ottoman sandbag nests on the Nek's front lip, low in front and
  // rising behind, so a second rank fires over the first.
  for (const [i, [dx, dz]] of spot.nekNests.entries()) {
    const e = flag("E"),
      x = e.x + dx,
      z = e.z + dz;
    for (const [j, h] of [0.6, 1.0, 1.4].entries())
      add(`nek-nest-${i}-${j}`, x - 0.9 + j * 0.9, z, 0.9, 2.4, h, "sandbag", { landmark: "E", baseY: on(x - 0.9 + j * 0.9, z) });
  }
  // F: the Baby 700 machine-gun redoubt: log walls round three sides, open to
  // the rear, and a sandbag shelf on the front wall for the gun.
  {
    const f = flag("F"),
      x = f.x + spot.redoubt[0],
      z = f.z + spot.redoubt[1],
      base = on(x, z);
    const front = add("redoubt-front", x - 1.75, z, 0.5, 4, 1.3, "log", { landmark: "F", baseY: base });
    for (const side of [-1, 1])
      add(`redoubt-side-${side < 0 ? "n" : "s"}`, x, z + side * 1.75, 3, 0.5, 1.1, "log", { landmark: "F", baseY: base });
    add("redoubt-shelf", x - 1.75, z, 0.9, 2.4, 0.5, "sandbag", { landmark: "F", baseY: base + 1.3, supports: [front.id!] });
  }
  // G: the summit cairn, two courses of stone; The Farm on the shelf below, a
  // stone-walled field with a gap at each end and a roofless hut in one corner.
  {
    const g = flag("G"),
      x = g.x + spot.cairn[0],
      z = g.z + spot.cairn[1],
      base = on(x, z);
    const lower = add("cairn", x, z, 1.7, 1.7, 1.0, "masonry", { landmark: "G", baseY: base });
    add("cairn-top", x, z, 1.0, 1.0, 0.7, "masonry", { landmark: "G", baseY: base + 1.0, supports: [lower.id!] });
    const fx = g.x + spot.farm[0],
      fz = g.z + spot.farm[1],
      w = 10,
      d = 8;
    const wall = (id: string, cx: number, cz: number, ww: number, dd: number, h = 0.9) =>
      add(`farm-${id}`, cx, cz, ww, dd, h, "masonry", { landmark: "G", baseY: on(cx, cz) });
    for (const side of [-1, 1]) {
      // North and south walls in two lengths with a shell gap; west and east with a gate.
      wall(`ns-${side}-a`, fx - w / 4 - 0.6, fz + (side * d) / 2, w / 2 - 1.2, 0.5, side < 0 ? 0.9 : 0.7);
      wall(`ns-${side}-b`, fx + w / 4 + 0.6, fz + (side * d) / 2, w / 2 - 1.2, 0.5);
      wall(`we-${side}-a`, fx + (side * w) / 2, fz - d / 4 - 0.6, 0.5, d / 2 - 1.2);
      wall(`we-${side}-b`, fx + (side * w) / 2, fz + d / 4 + 0.6, 0.5, d / 2 - 1.2, side < 0 ? 0.6 : 0.9);
    }
    const hx = fx - 2.4,
      hz = fz + 1.6;
    wall("hut-w", hx - 1.5, hz, 0.4, 3, 1.8);
    wall("hut-n", hx, hz + 1.3, 3, 0.4, 1.6);
    wall("hut-e", hx + 1.5, hz + 0.6, 0.4, 1.8, 1.2);
  }
  // H: posts for Kemal's headquarters tent and the observation post's legs.
  {
    const h = flag("H"),
      x = h.x + spot.hqTent[0],
      z = h.z + spot.hqTent[1];
    for (const [j, [px, pz]] of [
      [-2.4, -1.7],
      [2.4, -1.7],
      [-2.4, 1.7],
      [2.4, 1.7],
    ].entries())
      add(`hq-post-${j}`, x + px, z + pz, 0.14, 0.14, 1.6, "wood", { landmark: "H", baseY: on(x + px, z + pz) });
    const lx = h.x + spot.lookout[0],
      lz = h.z + spot.lookout[1];
    for (const [j, [px, pz]] of [
      [-1.1, -1.1],
      [1.1, -1.1],
      [-1.1, 1.1],
      [1.1, 1.1],
    ].entries())
      add(`lookout-leg-${j}`, lx + px, lz + pz, 0.2, 0.2, 2.9, "log", { landmark: "H", baseY: on(lx + px, lz + pz) });
  }

  // Watson's pier, run out from the beach into the sea on piles.
  {
    const z = 2,
      x0 = shoreX(z) + 3,
      length = 30,
      deck = coastalRules.seaLevel + 0.7;
    add("pier-deck", x0 - length / 2, z, length, 2.6, 0.18, "wood", { landmark: "beach", baseY: deck, walkable: true });
    for (let x = x0 - 2; x > x0 - length; x -= 4)
      for (const dz of [-1.1, 1.1])
        add(`pier-pile-${boxes.length}`, x, z + dz, 0.25, 0.25, deck + 3, "wood", { landmark: "beach", baseY: -3 });
  }

  seatCover(map);

  // Revetment along the dug walls of the front lines.
  for (const line of lines.filter((l) => l.role === "front")) {
    const half = line.floor!.half,
      s = sideOf(line.team);
    for (const section of line.sections)
      for (const edge of [-1, 1]) {
        const x = section.x - s * line.floor!.offset + edge * (half + 0.15);
        for (let z = section.z - section.length / 2 + 1; z < section.z + section.length / 2; z += 2)
          if (local(x + edge * 0.25, z) > 0.3 && local(x - edge * 0.35, z) < 0.1) terrain.lining.push({ x, z, w: 0.12, d: 1.8 });
      }
  }

  // ---------------------------------------------------------------------------
  // Scrub: low holly-oak brush over the spurs and gully sides, thinner on the
  // ridge plateaus and the summit. Concealment, not cover.
  let seed = 1915;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const plantClear = (x: number, z: number) => {
    for (const s of Object.values(map.spawn)) if (Math.hypot(x - s.x, z - s.z) < 14) return false;
    if (x < shoreX(z) + gallipoliGround.beachWidth + 2) return false;
    if (sectors.some((f) => Math.hypot(f.x - x, f.z - z) < 8)) return false;
    if (boxes.some((b) => Math.abs(x - b.x) < b.w / 2 + 1 && Math.abs(z - b.z) < b.d / 2 + 1.4)) return false;
    if (clearings.some((c) => Math.hypot(x - c.x, z - c.z) < c.r)) return false;
    for (let dx = -1.5; dx <= 1.5; dx += 1.5)
      for (let dz = -1.5; dz <= 1.5; dz += 1.5) if (local(x + dx, z + dz) < bankHeight - 0.3) return false;
    return true;
  };
  for (let tries = 0; vegetation.length < 280 && tries < 5000; tries++) {
    const x = -76 + rand() * 172,
      z = (rand() * 2 - 1) * (playDepth / 2 - 2);
    // Thickest in the gully country, sparse on the ridge.
    if (rand() > (x < -20 ? 0.9 : x < 40 ? 0.35 : 0.55)) continue;
    if (!plantClear(x, z)) continue;
    const w = 1.1 + rand() * 1.2;
    vegetation.push({
      id: `scrub-gp-${vegetation.length}`,
      x,
      z,
      w,
      d: w * (1.2 + rand() * 0.6),
      h: 0.5 + rand() * 0.35,
      kind: "brush",
      baseY: groundHeight(x, z, map) - 0.025,
    });
  }

  // None on a face too steep to hold a bush: it stood out from the cliff into the air.
  map.vegetation = vegetation.filter((b) => {
    if (b.kind !== "brush") return true;
    const around = [-0.7, 0, 0.7].flatMap((dx) => [-0.7, 0, 0.7].map((dz) => groundHeight(b.x + dx, b.z + dz, map)));
    return Math.max(...around) - Math.min(...around) < 1.5;
  });

  // Fine waypoints through the flag works and every trench route, joined to the coarse field graph.
  map.navigationPoints!.push(...slideWay());
  for (const f of sectors)
    for (let x = -10; x <= 10; x += 2) for (let z = -10; z <= 10; z += 2) map.navigationPoints!.push({ x: f.x + x, z: f.z + z });
  for (const r of [...terrain.communicationRoutes!, ...terrain.branchRoutes!])
    for (const point of r.points) map.navigationPoints!.push({ ...point });
  for (const r of terrain.ramps.filter((q) => q.w > 2))
    for (const x of [r.x - r.w / 2, r.x, r.x + r.w / 2]) map.navigationPoints!.push({ x, z: r.z });
  return gallipoliMap;
});
export const gallipoliMap: MapDefinition = lazyMap({ id: "gallipoli", name: "Gallipoli" }, gallipoli);
