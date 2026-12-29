import { springPlaces } from "./job-places";
import { groundHeight, type Box, type MapDefinition, type TrenchLine, type WireSegment } from "./map";
import { seatCover } from "./seat-cover";
import type { Vec } from "./engine/vec";
import type { MomentPlan } from "./moment-plan";
import type { CtfLayout } from "./ctf";
import { buildTrenchBanks } from "./trench-banks";
import { lazyMap, onceWork } from "./lazy-map";
import { finish } from "./engine/sliced-work";
import { buildTrenchElevation, buildTrenchRelief } from "./terrain-relief";
import { buildKitHouse, buildKitTerrace, kitBay, type KitBuilt, type KitPlan } from "./house-kit";
import { bakery, barn, cottage, manor, narrowTownhouse, tenement } from "./house-kit-plans";
import type { OrderPlan } from "./orders";
import { siegeGunBoxes } from "./siege-guns";
import { ruinKitHouse, type KitRuinOptions } from "./kit-ruin";

// Spring Offensive: the St. Quentin front on the morning of 21 March 1918,
// authored for play rather than reconstructed. Britain (blue, west) holds its
// defence in depth: an outpost line forward among three redoubts, a front
// line west of the ruined village, the battle-zone trench and a rear switch
// line. Imperial Germany (red, east) holds its jump-off trench and a support
// line. The open chalk plain to the south is the tank lane, with filled
// crossings left in every line at z 57 to 67. Every mode is played on this
// same ground: attack and defend and its nine flags, domination with ten.
//
// The fought-over 288 x 176 m area sits inside a 16 m dead zone like Verdun's.
// Terrain patches are 8 m and start at whole multiples of 8, so both half
// extents stay multiples of 8.
const playWidth = 288,
  playDepth = 176,
  deadZone = 16,
  bankHeight = 2.4;
const width = playWidth + deadZone * 2,
  depth = playDepth + deadZone * 2;
const halfPlayZ = playDepth / 2;
type Team = "blue" | "red";
const sideOf = (team: Team) => (team === "blue" ? -1 : 1);

// ---------------------------------------------------------------------------
// Trench lines. Each is a zigzag of fire bays and traverses: sections step a
// few metres toward and away from the enemy, joined by short cross floors.
// `gaps` are stretches of z left undug: the tank crossings, and on the British
// outpost line the open ground between posts.
const tankLane = { z0: 57, z1: 67 };
const crossings: [number, number][] = [[tankLane.z0, tankLane.z1]];
type LineSpec = {
  team: Team;
  x: number;
  role: "front" | "rear";
  floor: { offset: number; half: number };
  step: boolean;
  lengths: number[];
  jogs: number[];
  gaps: [number, number][];
  // Wire belts in front: every line but the rearmost of each side.
  wired: boolean;
  // Separate posts rather than a line: a firing step along every wall, so each
  // can be held against men who have come round behind it.
  allRound?: boolean;
};
// The forward-zone redoubts, the brickworks and the brigade HQ.
const sites = {
  quarry: { x: 46, z: -48 },
  hill: { x: 40, z: 0 },
  lane: { x: 46, z: 46 },
  brickworks: { x: -6, z: -50 },
  hq: { x: -90, z: -6 },
  shellDump: { x: 113, z: -34 },
  kitchen: { x: 113, z: 46 },
  howitzer: { x: 115, z: 24 },
};
const lineEnd = halfPlayZ + 12; // lines run on into the dead zone, closed by sandbags at the boundary
// Covered ways (src/covered-ways.ts), east to west: cuts deep enough to hide a
// walking man, each leading an attack round behind the flags of its lane. The
// north hollow passes the quarry and the brickworks and comes into the
// battle-zone trench; the hollow road passes the hill and the sunken lane and
// comes out between the village and the windmill, behind both; the old railway
// cutting leaves the sunken lane and runs behind the windmill into the
// battle-zone trench. From that trench the north and south ways go on by the
// communication trenches to a slope up beside the keep and the railhead.
const coveredFloor = bankHeight - 1.7;
const northHollow: Vec[] = [
  { x: 80, z: -76 },
  { x: 20, z: -77 },
  { x: -28, z: -75 },
  { x: -50, z: -68 },
  { x: -71, z: -72 },
];
const hollowRoad: Vec[] = [
  { x: 78, z: 30 },
  { x: 32, z: 30 },
  { x: 12, z: 34 },
  { x: -10, z: 36 },
  { x: -24, z: 34 },
];
const oldCutting: Vec[] = [
  { x: 44, z: 78 },
  { x: -66, z: 78 },
];
// On from there, along trenches that are dug anyway.
const toKeep: Vec[] = [
  { x: -74.5, z: -72 },
  { x: -74.5, z: -66 },
  { x: -71, z: -66 },
  { x: -71, z: -62 },
  { x: -89, z: -62 },
  { x: -89, z: -58 },
];
const toRailhead: Vec[] = [
  { x: -73, z: 78 },
  { x: -73, z: 76 },
  { x: -92, z: 76 },
];
const lineSpecs: LineSpec[] = (() => {
  const { quarry, hill, lane } = sites;
  return [
    // The British front line west of the village: four posts that face every
    // way, with open ground between them. As one trench it drew both sides up
    // in facing lines.
    {
      team: "blue",
      x: -38,
      role: "front",
      floor: { offset: 1, half: 2.5 },
      step: true,
      wired: true,
      allRound: true,
      lengths: [16],
      jogs: [0, 3, -2, 2],
      gaps: [
        [-lineEnd, -62],
        [-46, -27],
        [-13, 5],
        [19, 28],
        [44, lineEnd],
      ],
    },
    // The battle-zone trench, a wider floor with its own firing step.
    {
      team: "blue",
      x: -72,
      role: "rear",
      floor: { offset: 0.5, half: 1.5 },
      step: true,
      wired: true,
      lengths: [18, 16, 20, 16],
      jogs: [0, 3, -1, 2],
      gaps: [...crossings],
    },
    // The rear switch line, a plain 2 m trench with dugouts.
    {
      team: "blue",
      x: -110,
      role: "rear",
      floor: { offset: 0, half: 1 },
      step: false,
      wired: false,
      lengths: [20, 18, 16, 20],
      jogs: [0, 2, -2, 1],
      gaps: [...crossings],
    },
    // The British outpost line, forward: posts facing east, open where the
    // three redoubts stand and across the tank lane.
    {
      team: "blue",
      x: 38,
      role: "front",
      floor: { offset: 1, half: 2 },
      step: true,
      wired: true,
      lengths: [14, 12, 16, 12],
      jogs: [0, -3, 1, -2],
      gaps: [
        // The covered ways run through at z -76, 30 and 78.
        [-81, -71],
        [quarry.z - 13, quarry.z + 13],
        [hill.z - 14, hill.z + 14],
        [24, tankLane.z1],
        [74, 84],
      ],
    },
    // Germany's jump-off trench, almost unbroken, and the support line behind it.
    {
      team: "red",
      x: 100,
      role: "front",
      floor: { offset: 1, half: 2 },
      step: true,
      wired: true,
      lengths: [12, 14, 12, 16],
      jogs: [0, 2, -2, 3],
      gaps: [[-28, -24], ...crossings],
    },
    {
      team: "red",
      x: 126,
      role: "rear",
      floor: { offset: 0, half: 1 },
      step: false,
      wired: false,
      lengths: [20, 18, 16, 20],
      jogs: [0, 2, -2, 1],
      gaps: [...crossings],
    },
  ];
})();
// A line's sections, and its unbroken runs between gaps.
function lineSections(spec: LineSpec) {
  const s = sideOf(spec.team);
  const sections: TrenchLine["sections"] = [];
  const segments: TrenchLine["sections"][] = [[]];
  let z = -lineEnd,
    i = 0;
  while (z < lineEnd) {
    const length = Math.min(spec.lengths[i % spec.lengths.length], lineEnd - z);
    const z0 = z,
      z1 = z + length;
    const gap = spec.gaps.find(([g0, g1]) => z1 > g0 && z0 < g1);
    if (gap) {
      // Dig up to the gap, then resume beyond it.
      if (gap[0] - z0 >= 4) {
        const section = { x: spec.x + s * spec.jogs[i % spec.jogs.length], z: (z0 + gap[0]) / 2, length: gap[0] - z0 };
        sections.push(section);
        segments.at(-1)!.push(section);
      }
      segments.push([]);
      z = gap[1];
    } else {
      const section = { x: spec.x + s * spec.jogs[i % spec.jogs.length], z: (z0 + z1) / 2, length };
      sections.push(section);
      segments.at(-1)!.push(section);
      z = z1;
    }
    i++;
  }
  return { sections, segments };
}

// The battlefield, the same for every mode: Germany jumps off from trenches
// in the east, the British outpost line stands forward of the village, and
// in attack and defend the assault runs west across the whole map in three
// phases of three flags (src/offensive.ts).
// Yields between its long steps, so the page can build it in slices (src/lazy-map.ts).
function* build() {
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
    // No bot firing posts: as on Verdun, bots fight for the flags rather
    // than manning the steps, which Trench front's two-line layout is built for.
    trenchLines: [],
    communicationRoutes: [],
    branchRoutes: [],
    shelterBays: [],
  };
  const boxes: Box[] = [],
    vegetation: Box[] = [];
  // Raised firing steps, applied after every dig so nothing cuts them away.
  const platforms: { x: number; z: number; w: number; d: number; h: number }[] = [];
  const dig = (x: number, z: number, w: number, d: number, h = 0) => terrain.rectangles.push({ x, z, w, d, h });
  const ramp = (x: number, z: number, w: number, d: number, low: number, high: number, direction: 1 | -1) =>
    terrain.ramps.push({ x, z, w, d, low, high, direction });
  // A 2 m communication trench through axis-aligned turns, as on Verdun.
  function route(points: Vec[], team: Team, h = 0, branch = false) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      dig((a.x + b.x) / 2, (a.z + b.z) / 2, Math.abs(a.x - b.x) + 2, Math.abs(a.z - b.z) + 2, h);
    }
    (branch ? terrain.branchRoutes! : terrain.communicationRoutes!).push({ team, entrance: points[0], points });
  }

  // ---------------------------------------------------------------------------
  // Trench lines (lineSpecs).
  const steps: { team: Team; s: number; x: number; z0: number; z1: number }[] = [];
  const runs: { line: TrenchLine; sections: TrenchLine["sections"] }[] = [];
  const blocks: { x: number; z: number; w: number }[] = [];
  yield "map";
  for (const spec of lineSpecs) {
    const s = sideOf(spec.team);
    const { sections, segments } = lineSections(spec);
    terrain.trenchLines!.push({ team: spec.team, role: spec.role, sections, floor: spec.floor });
    runs.push(...segments.filter((run) => run.length).map((run) => ({ line: terrain.trenchLines!.at(-1)!, sections: run })));
    const floorX = (x: number) => x - s * spec.floor.offset,
      fw = spec.floor.half * 2;
    for (const run of segments)
      run.forEach((section, k) => {
        dig(floorX(section.x), section.z, fw, section.length);
        const next = run[k + 1];
        if (next) {
          const a = floorX(section.x),
            b = floorX(next.x);
          dig((a + b) / 2, section.z + section.length / 2, Math.abs(a - b) + fw, 2);
        }
        const inside = Math.abs(section.z) < halfPlayZ - 2;
        if (spec.step && section.length >= 10 && inside) {
          // A 0.85 m firing step along the enemy wall, with a short ramp up to it.
          // Built once the routes and ramps are known, so it can stop short of their mouths.
          steps.push({
            team: spec.team,
            s,
            x: floorX(section.x) - s * (spec.floor.half - 0.5),
            z0: section.z - section.length / 2 + 2,
            z1: section.z + section.length / 2 - 2,
          });
          if (spec.allRound) {
            steps.push({ ...steps.at(-1)!, s: -s, x: floorX(section.x) + s * (spec.floor.half - 0.5) });
            // Across both ends, up to the corners the side steps stop short of.
            for (const end of [-1, 1] as const) {
              const wall = section.z + (end * section.length) / 2;
              platforms.push({ x: floorX(section.x), z: wall - end * 0.5, w: fw, d: 1, h: 0.85 });
              terrain.ramps.push({
                x: floorX(section.x),
                z: wall - end * 1.5,
                w: fw,
                d: 1,
                low: 0,
                high: 0.85,
                direction: end,
                axis: "z",
              });
            }
          }
        }
      });
    // Sandbag blocks close each line where it leaves the play area.
    for (const end of [-1, 1]) {
      const at = end * (halfPlayZ - 0.7);
      const section = sections.find((q) => Math.abs(q.z - at) <= q.length / 2);
      if (section) blocks.push({ x: floorX(section.x), z: at, w: fw });
    }
  }
  const lines = terrain.trenchLines!;
  // A side's lines, in lineSpecs order: the British outpost line forward comes
  // last (index 3), after the three British lines west of the village.
  const lineOf = (team: Team, n: number): TrenchLine | undefined => lines.filter((l) => l.team === team)[n];
  // The floor centre of a line at z, or undefined where the line has a gap.
  function floorAt(line: TrenchLine, z: number) {
    const section = line.sections.find((q) => Math.abs(q.z - z) <= q.length / 2 - 1);
    return section && section.x - sideOf(line.team) * (line.floor?.offset ?? 0);
  }
  // The floor nearest z, within 3 m, clear of a bend or gap.
  function fit(line: TrenchLine, z: number) {
    for (let dz = 0; dz <= 3; dz += 0.5)
      for (const sign of [1, -1]) {
        const x = floorAt(line, z + sign * dz);
        if (x !== undefined) return { x, z: z + sign * dz };
      }
    throw Error(`Spring Offensive: no ${line.team} ${line.role} floor near z ${z}`);
  }

  // ---------------------------------------------------------------------------
  // Communication trenches join the lines with a dogleg, as on Verdun, and the
  // rear line has ramps up to the spawn ground behind it.
  const commZ: Record<Team, [number[], number[]]> = {
    blue: [
      // The old railway cutting serves the south.
      [-50, -18, 34],
      [-62, -20, 24, 76],
    ],
    red: [
      [-52, -12, 28, 76],
      [-64, -18, 20, 78],
    ],
  };
  yield "map";
  for (const team of ["blue", "red"] as const) {
    const s = sideOf(team);
    for (const [n, zs] of commZ[team].entries()) {
      const near = lineOf(team, n),
        far = lineOf(team, n + 1);
      if (!near || !far) continue;
      for (const z of zs) {
        const a = fit(near, z),
          b = fit(far, z + 4);
        const mid = Math.round((a.x + b.x) / 2);
        route([b, { x: mid, z: b.z }, { x: mid, z: a.z }, a], team);
      }
    }
    // Ramps out of the rear line toward the spawn ground.
    const rear = (lineOf(team, 2) ?? lineOf(team, 1))!;
    for (const target of [-44, 0, 40]) {
      const { x, z } = fit(rear, target);
      ramp(x + s * 5.5, z, 9, 3, 0, bankHeight, s as 1 | -1);
    }
    // Sally ramps out of the first and second lines toward the enemy.
    for (const [n, zs] of [
      [0, team === "blue" ? [-52, -20, 40] : [-40, 8, 44]],
      [1, [-36, 12, 48]],
    ] as const) {
      const line = lineOf(team, n)!;
      for (const target of zs) {
        const { x, z } = fit(line, target);
        const half = line.floor!.half;
        ramp(x - s * (half + 4), z, 9, 3, 0, bankHeight, -s as 1 | -1);
      }
    }
    // Dugout bays behind the second and third lines.
    for (const [n, zs] of [
      [1, [-48, 6, 52]],
      [2, [-28, 22, 70]],
    ] as const) {
      const line = lineOf(team, n);
      if (!line) continue;
      for (const target of zs) {
        const { x, z } = fit(line, target);
        const bay = { x: x + s * (line.floor!.half + 2.5), z: z + 4, team };
        dig(x + s * (line.floor!.half + 1), z + 4, 3, 2);
        dig(bay.x, bay.z, 4, 4);
        terrain.shelterBays!.push(bay);
      }
    }
  }

  {
    // The brigade HQ's block is boxed in by the battle-zone trench, the switch
    // line and two communication trenches: ramps up into it from both lines.
    const l1 = lineOf("blue", 1)!,
      l2 = lineOf("blue", 2)!;
    for (const target of [-2, 18]) {
      const { x, z } = fit(l1, target);
      ramp(x - (l1.floor!.half + 4), z, 9, 3, 0, bankHeight, -1);
    }
    const { x, z } = fit(l2, -4);
    ramp(x + l2.floor!.half + 4, z, 9, 3, 0, bankHeight, 1);
  }

  // Every unbroken run of trench gets a way out: a run with no communication
  // trench or ramp of its own (an isolated outpost) gets a ramp up its rear wall.
  yield "map";
  for (const run of runs) {
    const s = sideOf(run.line.team),
      half = run.line.floor!.half;
    const z0 = run.sections[0].z - run.sections[0].length / 2,
      z1 = run.sections.at(-1)!.z + run.sections.at(-1)!.length / 2;
    if (z1 < -halfPlayZ + 4 || z0 > halfPlayZ - 4) continue;
    const lineX = run.sections[0].x;
    const served =
      [...terrain.communicationRoutes!, ...terrain.branchRoutes!].some((r) =>
        r.points.some((p) => p.z > z0 && p.z < z1 && Math.abs(p.x - lineX) < 8),
      ) || terrain.ramps.some((r) => r.w > 2 && r.d > 1 && r.z > z0 && r.z < z1 && Math.abs(r.x - lineX) < 10);
    if (served) continue;
    const { x, z } = fit(run.line, Math.max(-halfPlayZ + 6, Math.min(halfPlayZ - 6, (z0 + z1) / 2)));
    ramp(x + s * (half + 4), z, 9, 3, 0, bankHeight, s as 1 | -1);
  }

  // ---------------------------------------------------------------------------
  // Objectives, lettered west to east: the British rear zone (A-C) behind the
  // battle-zone trench, the battle zone (D-F) round the village, and the
  // forward-zone redoubts (G-I) in front of Germany's jump-off trench. In
  // domination each side's home flags are its own end's three.
  const { quarry, hill, lane, brickworks, hq, shellDump, kitchen, howitzer } = sites;
  const sectors: MapDefinition["sectors"] = [
    { id: "A", name: "Battle-zone keep", x: -88, z: -44, home: "blue" },
    { id: "B", name: "Brigade HQ", ...hq, home: "blue" },
    { id: "C", name: "Railhead", x: -88, z: 48, home: "blue" },
    { id: "D", name: "Brickworks", ...brickworks },
    { id: "E", name: "Ruined village", x: 0, z: 0 },
    { id: "F", name: "Windmill crossroads", x: 4, z: 52 },
    { id: "G", name: "Chalk quarry", ...quarry, home: "red" },
    { id: "H", name: "Hill Redoubt", ...hill, home: "red" },
    { id: "I", name: "Sunken lane", ...lane, home: "red" },
  ];
  const flag = (id: string) => sectors.find((s) => s.id === id)!;
  // Domination's ten, lettered from the west: two home flags a side deep in
  // its rear and six to fight over between them. On the attack's nine every
  // German flag stood 40 m from the middle, so nine deaths in ten fell in the
  // village and nobody had a reason to go into the eastern third (map review,
  // 2026-12-22).
  const domination: MapDefinition["sectors"] = [
    ...[flag("A"), flag("C"), flag("D"), flag("E"), flag("F"), flag("G"), flag("H"), flag("I")].map(({ home, ...s }, i) => ({
      ...s,
      id: "ABCDEFGH"[i],
      ...(home === "blue" ? { home } : {}),
    })),
    { id: "I", name: "Shell dump", ...shellDump, home: "red" },
    { id: "J", name: "Field kitchen", ...kitchen, home: "red" },
  ];

  // Every place kept clear of scattered trees, craters and cover.
  const places = [...sectors, shellDump, kitchen];

  // A: Battle-zone keep. A half-depth earthwork behind the British battle zone,
  // joined to both lines, with a concrete machine-gun post in its west corner.
  {
    const { x, z } = flag("A");
    dig(x, z, 14, 12, 1.2);
    ramp(x + 9, z - 3, 4, 3, 1.2, bankHeight, 1);
    ramp(x - 9, z + 3, 4, 3, 1.2, bankHeight, -1);
    const l2 = fit(lineOf("blue", 1)!, z + 4),
      l3 = fit(lineOf("blue", 2)!, z - 3);
    route([l2, { x: x + 9, z: l2.z }], "blue", 0, true);
    ramp(x + 8.5, l2.z, 3, 2, 0, 1.2, -1);
    route([{ x: x - 9, z: l3.z }, l3], "blue", 0, true);
    ramp(x - 8.5, l3.z, 3, 2, 0, 1.2, 1);
  }
  // C: Railway cutting. The line from the British railhead runs east in a
  // shallow cutting; a derailed wagon and the stores stand at its east end.
  {
    const { z } = flag("C");
    dig(-111, z, 58, 6, 1.3);
    ramp(-80, z, 4, 6, 1.3, bankHeight, 1);
    // Inside the cutting's west end (it is dug from x -140), so the British
    // spawn ground beside it has a way down and back up.
    ramp(-138, z, 4, 6, 1.3, bankHeight, -1);
  }
  // H: Hill Redoubt. A square ring trench around a ruined blockhouse, open in
  // the middle of each face so soldiers can walk in over the top, on a chalk
  // knoll in the British forward zone.
  {
    const { x, z } = hill;
    for (const end of [-1, 1]) {
      for (const half of [-1, 1]) {
        dig(x + half * 6.5, z + end * 10, 7, 2);
        dig(x + end * 10, z + half * 6.5, 2, 7);
      }
    }
  }
  {
    // The knoll: 3.2 m of chalk rising over 14 m, the forward zone's high
    // ground. A hillside field under everything, so the ring trench follows it.
    const radius = 14,
      top = 3.2,
      spacing = 2,
      n = 17;
    const originX = hill.x - (n - 1),
      originZ = hill.z - (n - 1);
    const values = new Float32Array(n * n);
    for (let row = 0; row < n; row++)
      for (let col = 0; col < n; col++) {
        const r = Math.hypot(originX + col * spacing - hill.x, originZ + row * spacing - hill.z) / radius;
        values[row * n + col] = r < 1 ? top * (1 - r * r) ** 2 : 0;
      }
    terrain.hill = { originX, originZ, spacing, columns: n, rows: n, values };
  }
  // G: Chalk quarry. A two-step working pit on the north flank of the British
  // forward zone.
  {
    const { x, z } = quarry;
    dig(x, z, 22, 18, 1.4);
    dig(x, z, 12, 10, 0.5);
    ramp(x - 13, z + 5, 4, 4, 1.4, bankHeight, -1);
    ramp(x + 13, z - 5, 4, 4, 1.4, bankHeight, 1);
    ramp(x - 7.5, z, 3, 4, 0.5, 1.4, -1);
    ramp(x + 7.5, z, 3, 4, 0.5, 1.4, 1);
  }
  // I: Sunken lane. An old lane cut 1.2 m into the chalk, slanting south-east
  // past the British outposts' south end; the tanks cross it on the tank lane.
  const sunkenRoad: Vec[] = [];
  {
    for (let k = 0; k <= 8; k++) {
      const zk = 34 + k * 8,
        x = lane.x - 1.8 + k * 1.2;
      dig(x, zk + 4, 5, 8 + 0.01, 1.2);
      if (k) dig(x - 0.6, zk, 6.2, 2, 1.2);
      sunkenRoad.push({ x, z: zk + 4 });
    }
    // Ramps up either bank: east toward the German lines, west to the outposts.
    ramp(48.2, 38, 4, 4, 1.2, bankHeight, 1);
    ramp(43.5, 52, 4, 4, 1.2, bankHeight, -1);
  }
  // The covered ways: a flat floor between steep banks, with a slope up at
  // each open end and ways out to the flags on the way.
  {
    const slope = 6;
    const cut = (points: Vec[], w: number) => {
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i],
          n = Math.ceil(Math.abs(a.x - b.x) / 4);
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n;
          dig(a.x + (b.x - a.x) * t, Math.round((a.z + (b.z - a.z) * t) * 2) / 2, Math.abs(a.x - b.x) / n + 1, w, coveredFloor);
        }
      }
    };
    const end = (p: Vec, direction: 1 | -1, w: number) =>
      ramp(p.x + (direction * slope) / 2, p.z, slope, w, coveredFloor, bankHeight, direction);
    // Out of the side at x, its foot `off` metres from the middle.
    const out = (x: number, z: number, direction: 1 | -1, off: number) =>
      terrain.ramps.push({
        x,
        z: z + direction * (off + slope / 2),
        w: 4,
        d: slope,
        low: coveredFloor,
        high: bankHeight,
        direction,
        axis: "z",
      });
    cut(northHollow, 4);
    end(northHollow[0], 1, 4);
    for (const [x, z] of [
      [58, -76.5],
      // Behind the quarry, then behind the brickworks.
      [31, -77],
      [6, -76.5],
      [-22, -75],
      [-54, -69],
    ])
      out(x, z, 1, 2);
    cut(hollowRoad, 4);
    end(hollowRoad[0], 1, 4);
    end(hollowRoad.at(-1)!, -1, 4);
    out(26, 31, -1, 2);
    out(20, 32.5, 1, 2);
    // Into the orchard behind the village, and behind the windmill.
    out(-11, 36, -1, 2);
    out(-14, 35.5, 1, 2);
    cut(oldCutting, 5);
    // Out of the sunken lane's floor.
    ramp(46, 78, 4, 5, coveredFloor, 1.2, 1);
    // Down into the battle-zone trench.
    const intoTrench = (from: Vec, w: number) => {
      const wall = fit(lineOf("blue", 1)!, from.z).x + lineOf("blue", 1)!.floor!.half;
      dig((wall + from.x) / 2, from.z, from.x - wall + 1, w, coveredFloor);
      ramp(wall + 1.5, from.z, 3, w, 0, coveredFloor, 1);
    };
    intoTrench(northHollow.at(-1)!, 4);
    intoTrench(oldCutting[1], 5);
    // And up out of the communication trenches beyond it: into the keep's own
    // floor, and beside the railhead.
    terrain.ramps.push({ x: -89, z: -54, w: 3, d: 7, low: 0, high: 1.2, direction: 1, axis: "z" });
    dig(-89, -53, 3, 7, 1.2);
    terrain.ramps.push({ x: -92, z: 71, w: 4, d: 8, low: 0, high: bankHeight, direction: -1, axis: "z" });
    // 2 m off the middle, not 2.5: a lip of bank half a metre thick stood
    // across the foot of each, and nobody could walk out (until 2026-12-29).
    for (const x of [16, -18, -48]) out(x, 78, -1, 2);
  }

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
  yield "map";
  for (const r of terrain.rectangles) bake(r, r.h);
  // A firing step never crosses the mouth of a communication trench or a sally ramp.
  const junctions = [
    ...[...terrain.communicationRoutes!, ...terrain.branchRoutes!].flatMap((r) =>
      r.points.slice(1).map((b, i) => {
        const a = r.points[i];
        return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, w: Math.abs(a.x - b.x) + 2, d: Math.abs(a.z - b.z) + 2 };
      }),
    ),
    ...terrain.ramps.filter((r) => r.w > 2 && r.d > 1),
  ];
  const atJunction = (x: number, z: number, margin: number) =>
    junctions.some((j) => Math.abs(j.x - x) < j.w / 2 + margin && Math.abs(j.z - z) < j.d / 2 + margin);
  // Split each firing step around any junction it would cross; keep pieces of 3 m or more.
  yield "map";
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
  yield "map";
  for (const p of platforms) bake(p, p.h, true);

  // ---------------------------------------------------------------------------
  // The village: a Vermandois street village of brick and limewashed chalk,
  // razed by German pioneers in Operation Alberich in March 1917 and shelled for
  // a year since. Every house is a house-kit building (docs/HOUSE_KIT.md) left
  // as a ruin by src/kit-ruin.ts: roofs gone, walls standing at uneven heights
  // with breaches, rubble where the rooms were. Only one house on the Grande Rue
  // keeps an upper floor. Fronts face the street; North is the plan's street side.
  type VillagePlot = {
    id: string;
    name: string;
    plan: KitPlan;
    x: number;
    z: number;
    turns?: 0 | 1 | 2 | 3;
    style: string;
    // No ruin: the building stands whole, roof and all.
    terrace?: number;
    ruin?: Omit<KitRuinOptions, "seed" | "clear">;
  };
  const villagePlots: VillagePlot[] = [
    {
      id: "so-grande-rue",
      name: "Grande Rue",
      plan: narrowTownhouse,
      x: -14,
      z: 10.75,
      style: "picardy-brick",
      terrace: 2,
      ruin: { keepLevels: 2, open: 0.1, sill: 0.3, topless: 0.5, rubble: 3, ceiling: 0.75 },
    },
    {
      id: "so-bakery",
      name: "Bakery",
      plan: bakery,
      x: -13,
      z: -9.5,
      turns: 2,
      style: "picardy-chalk",
      ruin: { keepLevels: 1, open: 0.15, sill: 0.3, topless: 0.3, ceiling: 0.8 },
    },
    {
      id: "so-presbytery",
      name: "Presbytery",
      plan: cottage,
      x: -14,
      z: -22.5,
      turns: 1,
      style: "picardy-brick-dark",
      ruin: { keepLevels: 1, open: 0.1, sill: 0.35, topless: 0.3, ceiling: 0.8 },
    },
    // The farm: a barn on the street, its courtyard walled in behind it.
    // The barn still has its roof: the one roof left in the village, a dark
    // ridge you can pick out from either line.
    { id: "so-farm-barn", name: "Farm barn", plan: barn, x: 17, z: -12, turns: 2, style: "stable" },
    // The mairie on the St Quentin road: three stories of chalk-rendered
    // brick, the two lower ones still floored, the top a jagged shell. The
    // village's tall house, on the German side to balance the Grande Rue.
    {
      id: "so-mairie",
      name: "Mairie",
      plan: tenement,
      x: 13.5,
      z: 11.25,
      style: "picardy-chalk",
      ruin: { keepLevels: 2, open: 0.1, sill: 0.25, topless: 0.55, rubble: 3, ceiling: 0.6 },
    },
    // The forge took a heavy shell: knocked down to its sills, a rubble field
    // with the chimney breast standing.
    {
      id: "so-forge",
      name: "Forge",
      plan: bakery,
      x: 10,
      z: 24,
      turns: 3,
      style: "picardy-brick-dark",
      ruin: { keepLevels: 1, open: 0.4, sill: 0.5, topless: 0.1, rubble: 5 },
    },
  ];
  // B: the brigade HQ, a brick manor behind the British switch line,
  // its front on the forecourt where flag B stands. Shelled, but it keeps its
  // upper floor; built with the village but not one of its houses.
  const hqPlot: VillagePlot = {
    id: "so-hq-manor",
    name: "Brigade HQ",
    plan: manor,
    x: hq.x - 4,
    z: hq.z + 12.25,
    style: "picardy-brick-dark",
    ruin: { keepLevels: 2, open: 0.1, sill: 0.2, topless: 0.35, rubble: 2 },
  };
  const plots = [...villagePlots, hqPlot];
  const plotSize = (p: VillagePlot) => {
    const w = p.plan.bays.x * kitBay * (p.terrace ?? 1),
      d = p.plan.bays.z * kitBay;
    return (p.turns ?? 0) % 2 ? { w: d, d: w } : { w, d };
  };
  const villageFootprints = plots.map((p) => ({ x: p.x, z: p.z, ...plotSize(p) }));

  let even!: MapDefinition;
  // Its great moment (src/moments.ts): a charge at the foot of the church tower, or
  // enough heavy shells, brings it down across the square, the Virgin before it.
  // What is left shuts the street through the village to tanks and is cover from
  // side to side of the square, with gaps a man gets through.
  const heap = (n: number, x: number, z: number, w: number, d: number, h: number): Box => ({
    id: `so-fallen-tower-${n}`,
    x,
    z,
    w,
    d,
    h,
    kind: "rubble",
    landmark: "E",
    rubbleStyle: "picardy-chalk",
    maxHp: 900,
  });
  const churchFalls: MomentPlan = {
    id: "church-tower",
    by: "either",
    charge: { x: 3.2, z: -21 },
    opens: 60,
    light: 5,
    cut: 3,
    fuse: 14,
    strength: 420,
    pieces: "so-church-tower-",
    // Long enough for the Virgin to be down before the belfry comes over on her.
    drop: 3.2,
    fall: {
      kind: "topple",
      foot: { x: 0, z: -19.2 },
      toward: { x: 0.28, z: 0.96 },
      figure: "so-church-tower-virgin",
      lies: "so-fallen-virgin",
    },
    leaves: [
      // Close in under the tower, where a thing that falls off it lands.
      { id: "so-fallen-virgin", x: -2.5, z: -14.3, w: 1.5, d: 6.4, h: 1.15, kind: "rubble", landmark: "E", maxHp: 600 },
      heap(0, 0, -16, 2.4, 2.2, 1.3),
      heap(1, 2.2, -11.4, 3, 2.6, 2.4),
      heap(2, -0.6, -7.4, 2.8, 1.8, 1.25),
      heap(3, 3, -5.8, 2.8, 2, 1.3),
      // Across the street.
      heap(6, 4.4, -2.2, 3.2, 2.6, 2.7),
      heap(7, 5.7, 1.4, 3, 3.4, 3.1),
      // The stump of the tower.
      heap(4, -1.2, -21.6, 2.6, 3.6, 2.1),
      heap(5, 1.3, -21, 2.4, 3.2, 1.5),
    ],
    danger: { a: { x: 0, z: -19 }, b: { x: 4.6, z: 0 }, r: 3.6, when: "landing" },
    middle: { x: 1.8, y: 4, z: -11 },
    words: {
      name: "THE CHURCH TOWER",
      light: "BRING DOWN THE TOWER",
      under: "UNDER THE TOWER",
      done: "THE CHURCH TOWER IS DOWN",
      weapon: "Falling masonry",
    },
  };
  const map: MapDefinition = {
    id: "spring-offensive",
    name: "Spring Offensive",
    width,
    depth,
    navSpacing: 4,
    scoring: "domination",
    playArea: { width: playWidth, depth: playDepth },
    boundary: { warningTicks: 5 * 30, wireDepth: 3 },
    backdrop: true,
    moment: churchFalls,
    // 64 a side is the target once frame time allows it; today's matches start at 50.
    defaultTeamSize: 64,
    maxTeamSize: 64,
    navigationPoints: [],
    spawn: { blue: { x: -60, z: 0 }, red: { x: 80, z: 0 } },
    // Attack and defend by default; domination and capture the flag are played
    // on the same ground (src/offensive.ts, src/ctf.ts). 21 March 1918 opened with Bruchmüller's short, crushing
    // bombardment and a Feuerwalze the storm troops followed in. Germany forms
    // up in front of its jump-off trench, as the stormtroopers did in the fog,
    // and storms the three redoubts of the British forward zone; then the
    // battle zone (brickworks, village, windmill); then the rear zone behind
    // the switch line (keep, brigade HQ, railhead). Each lane goes through the
    // three on its own, so the front bends instead of moving as one line.
    offensive: {
      attacker: "red",
      // 40 rather than 64 (Cody, 2026-12-23): in bot matches about seven enemies had
      // a line on a man near an open flag instead of twelve, and flanking was as common.
      teamSize: 40,
      lull: true,
      goRound: 2,
      jobPlaces: springPlaces,
      // The balance: with squads coming round behind each flag Germany won 20 of 24
      // bot matches at equal levels (16 of 24 before them), some three minutes sooner,
      // even with its men coming back 10 m farther off for the second and third flags of a
      // lane. So it has less time than it had, 460 s and 280 (2026-12-29).
      phases: [
        { flags: ["G", "H", "I"], spawn: { blue: { x: -62, z: 0 }, red: { x: 92, z: 0 } } },
        { flags: ["D", "E", "F"], spawn: { blue: { x: -80, z: 0 }, red: { x: 60, z: 0 } } },
        { flags: ["A", "B", "C"], spawn: { blue: { x: -134, z: 0 }, red: { x: -34, z: 0 } } },
      ],
      lanes: [
        { name: "North", flags: ["G", "D", "A"] },
        { name: "Centre", flags: ["H", "E", "B"] },
        { name: "South", flags: ["I", "F", "C"] },
      ],
      pool: { perSoldier: 5.5, perPhase: 3 },
      clock: { start: 460, perPhase: 280 },
      // 25 s of shelling, then a barrage lifting 8 m every 3 s in front of
      // each phase. The British reserves wait 14 m back from it.
      zeroHour: { bombardSeconds: 25, creep: { liftMetres: 8, liftSeconds: 3 }, spawnClearance: 14 },
      even: () => even,
      scenes: [
        { flags: ["G", "H", "I"], title: "The outpost line has fallen" },
        { flags: ["E"], title: "The village has fallen" },
        { flags: ["D", "E", "F"], title: "The battle zone has fallen" },
      ],
    },
    // The Mark IV and the A7V come up the open plain to the south, on the tank lane.
    tankDepot: { blue: { x: -130, z: 62 }, red: { x: 130, z: 62 } },
    boxes,
    vegetation,
    terrain,
    sectors,
    coveredWays: [[...northHollow, ...toKeep], hollowRoad, [...oldCutting, ...toRailhead]],
    streets: [
      {
        points: [
          { x: -60, z: -3 },
          { x: -20, z: -2 },
          { x: 20, z: 2 },
          { x: 60, z: 3 },
        ],
        width: 5,
      },
      {
        points: [
          { x: 0, z: -30 },
          { x: 0, z: 0 },
          { x: 2, z: 30 },
          { x: 4, z: 52 },
          { x: 2, z: 86 },
        ],
        width: 4,
      },
    ],
    landmarks: [
      { id: "A", name: "Battle-zone keep", kind: "bunker", x: -88, z: -44, radius: 8 },
      { id: "B", name: "Brigade HQ", kind: "farmhouse", ...hq, radius: 9 },
      { id: "C", name: "Railhead", kind: "farmhouse", x: -88, z: 48, radius: 8 },
      { id: "D", name: "Brickworks", kind: "gunpit", ...brickworks, radius: 10 },
      { id: "E", name: "Ruined village", kind: "farmhouse", x: 0, z: 0, radius: 16 },
      { id: "F", name: "Windmill crossroads", kind: "relay", x: 4, z: 52, radius: 9 },
      { id: "G", name: "Chalk quarry", kind: "gunpit", ...quarry, radius: 11 },
      { id: "H", name: "Hill Redoubt", kind: "bunker", ...hill, radius: 11 },
      { id: "I", name: "Sunken lane", kind: "woodland", ...lane, radius: 8 },
    ],
    // No forward deployment: the spawns stand behind each side's trenches.
    deployments: [],
  };
  yield "map";
  terrain.banks = buildTrenchBanks(map);
  // The houses stand on level plots: the rolling ground is flattened under them.
  // So do the tall landmarks, so each stage of a tower sits square on the one below.
  const landmarkPads = [
    { x: 0, z: -21.4, w: 4.4, d: 4.4 }, // church tower
    { x: -5, z: 48, w: 4.8, d: 4.8 }, // tower mill
    { x: -97, z: 40, w: 3.8, d: 3.8 }, // railhead water tower
  ];
  yield "map";
  terrain.elevation = buildTrenchElevation({
    ...map,
    boxes: [...villageFootprints, ...landmarkPads].map((f) => ({ ...f, w: f.w + 3, d: f.d + 3, h: 1, kind: "building" as const })),
  });

  // ---------------------------------------------------------------------------
  // Structures and cover. `add` places a box on the finished ground.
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
    const b: Box = { id: `so-${id}`, x, z, w, d, h, kind, ...extra };
    boxes.push(b);
    return b;
  };
  // A shelled house: broken walls, two wide doorways, a chimney stack and one
  // roof fragment resting on what is left.
  function ruinedHouse(id: string, cx: number, cz: number, flip: 1 | -1, landmark: string) {
    const parts: Box[] = [];
    const wall = (n: string, x: number, z: number, w: number, d: number, h: number, kind: Box["kind"] = "masonry") =>
      parts.push(add(`${id}-${n}`, cx + x * flip, cz + z, w, d, h, kind, { landmark }));
    for (const z of [-3.5, 3.5])
      for (const x of [-3, -1, 1, 3]) {
        if ((z < 0 && x === 1) || (z > 0 && x === -1)) continue;
        wall(`wall-${x}-${z}`, x, z, 1.8, 0.48, x === -3 ? 2.4 : x === 3 ? 0.9 : 1.5);
      }
    for (const x of [-4, 4])
      for (const z of [-2.4, 0, 2.4]) {
        if (x === 4 && z === 0) continue;
        wall(`end-${x}-${z}`, x, z, 0.48, 1.8, z === 0 ? 2.6 : 1.2);
      }
    wall("chimney", -2.7, 2.3, 1.1, 1.1, 4.6);
    wall("timber", -3.4, 1, 0.22, 0.25, 2.9, "wood");
    const support = parts.filter((b) => b.id === `so-${id}-end--4-0` || b.id === `so-${id}-timber`);
    add(`${id}-roof`, cx - 3 * flip, cz, 2.5, 3.6, 0.18, "wood", { landmark, baseY: 2.4, supports: support.map((b) => b.id!) });
    for (const [k, [dx, dz]] of [
      [5.8, 1],
      [-1, 5.4],
    ].entries())
      add(`${id}-rubble-${k}`, cx + dx * flip, cz + dz, 1.8, 1.2, 0.55, "rubble", { landmark });
  }

  // The assault's own works: the forward zone's quarry headframe and lane
  // calvary, the battle zone's brickworks and the rear zone's brigade HQ. Each
  // gets one shape that names it from across the field.
  function assaultWorks() {
    // G: a timber headframe over the quarry's north rim, its sheave wheel 9 m
    // up, and the spoil heaps tipped east of the pit.
    {
      const lm = { landmark: "G" },
        hx = quarry.x - 2,
        hz = quarry.z - 12,
        legs: string[] = [];
      for (const [i, [dx, dz]] of (
        [
          [-1.2, -1.2],
          [1.2, -1.2],
          [-1.2, 1.2],
          [1.2, 1.2],
        ] as const
      ).entries()) {
        legs.push(`so-headframe-leg-${i}`);
        add(`headframe-leg-${i}`, hx + dx, hz + dz, 0.35, 0.35, 7.5, "wood", lm);
      }
      add("headframe-deck", hx, hz, 3, 3, 0.4, "wood", { ...lm, baseY: 7.5, supports: legs });
      for (const side of [-1, 1]) add(`headframe-post-${side < 0 ? "n" : "s"}`, hx, hz + side * 1.3, 0.25, 0.25, 9.8, "wood", lm);
      add("headframe-wheel", hx, hz, 0.3, 2.2, 2.2, "wood", {
        ...lm,
        baseY: 7.9,
        supports: ["so-headframe-post-n", "so-headframe-post-s", "so-headframe-deck"],
      });
      for (const [i, [dx, dz, w, d, h]] of [
        [16, 4, 5, 4, 0.7],
        [17.5, -1, 3.5, 3, 0.55],
        [14.5, 10, 3, 2.5, 0.5],
      ].entries())
        add(`quarry-spoil-${i}`, quarry.x + dx, quarry.z + dz, w, d, h, "rubble", { ...lm, walkable: true });
    }
    // I: a wayside calvary on the lane's bank, the cross standing over the cut.
    {
      const lm = { landmark: "I" },
        cx = lane.x + 6.5,
        cz = lane.z - 12;
      add("calvary-plinth", cx, cz, 1.4, 1.4, 1.1, "masonry", lm);
      add("calvary-cross", cx, cz, 0.3, 0.3, 5.2, "wood", lm);
    }
    // D: the brickworks. An 18 m kiln chimney, the tallest thing in the battle
    // zone; the long Hoffmann kiln beside it, its firing arches open on both
    // faces; open drying sheds on posts south of the flag.
    {
      const lm = { landmark: "D" },
        { x, z } = brickworks;
      add("brick-chimney", x - 13, z - 9, 1.9, 1.9, 18, "masonry", lm);
      const kx = x - 2,
        kz = z - 9,
        half = 7;
      add("kiln-core", kx, kz, half * 2 - 2, 1.2, 2.6, "masonry", lm);
      for (const side of [-1, 1]) {
        for (let k = 0; k < 5; k++)
          add(`kiln-${side < 0 ? "n" : "s"}-${k}`, kx - half + 1 + k * 3, kz + side * 2.6, 2, 0.8, 3, "masonry", lm);
        add(`kiln-end-${side < 0 ? "w" : "e"}`, kx + side * (half + 0.4), kz, 0.8, 6, 3, "masonry", lm);
      }
      for (const [n, sx, sz, along] of [
        ["0", x - 8, z + 9, true],
        ["1", x + 9, z + 2, false],
      ] as const) {
        const w = along ? 10 : 4,
          d = along ? 4 : 10,
          posts: string[] = [];
        for (const px of [-1, 0, 1])
          for (const pz of [-1, 1]) {
            const id = `brick-shed-${n}-${px}-${pz}`;
            posts.push(`so-${id}`);
            add(
              id,
              sx + (along ? px * (w / 2 - 0.3) : pz * (w / 2 - 0.3)),
              sz + (along ? pz * (d / 2 - 0.3) : px * (d / 2 - 0.3)),
              0.3,
              0.3,
              2.6,
              "wood",
              lm,
            );
          }
        add(`brick-shed-${n}-roof`, sx, sz, w + 0.4, d + 0.4, 0.2, "wood", { ...lm, baseY: 2.6, supports: posts });
        add(`brick-stack-${n}`, sx, sz, along ? 5 : 1.4, along ? 1.4 : 5, 0.9, "masonry", lm);
      }
      for (const [i, [dx, dz]] of [
        [7, -4],
        [-4, 6],
      ].entries())
        add(`brick-bags-${i}`, x + dx, z + dz, 2.6, 0.7, 0.75, "sandbag", lm);
    }
    // B: the brigade's wireless mast in the manor's forecourt, a sandbagged
    // signal post and the staff's carts.
    {
      const lm = { landmark: "B" },
        { x, z } = hq;
      add("hq-mast", x + 7, z - 3, 0.35, 0.35, 14, "wood", lm);
      add("hq-mast-hut", x + 8.6, z - 5, 2.2, 1.8, 2, "wood", lm);
      for (const [i, [dx, dz, w, d]] of [
        [-4, -4, 2.6, 0.7],
        [-5.6, -2.6, 0.7, 2.4],
        [2, 4.5, 2.6, 0.7],
      ].entries())
        add(`hq-bags-${i}`, x + dx, z + dz, w, d, 0.8, "sandbag", lm);
      add("hq-cart", x - 7, z + 3, 2.6, 1.4, 1.2, "wood", { ...lm, farmProp: "cart" });
      add("hq-crates", x + 3, z - 6, 1.2, 0.9, 0.8, "wood", { ...lm, farmProp: "crate" });
    }
  }

  // A: a British concrete pillbox in the keep's west corner, the last phase's
  // hard point: loopholes on its three fighting faces, its door in the rear
  // wall behind a sandbag blast wall, sandbags on the keep's east lip.
  {
    const { x, z } = flag("A");
    const cx = x - 4.3,
      cz = z - 3.3,
      half = 2.2,
      t = 0.9,
      slit = { low: 1.35, high: 1.85, top: 2.5 };
    const lm = { landmark: "A" };
    // Rear (west) wall in two pieces either side of the door.
    for (const [i, [z0, z1]] of (
      [
        [cz - half, cz - 0.5],
        [cz + 0.5, cz + half],
      ] as const
    ).entries())
      add(`keep-pillbox-rear-${i}`, cx - half + t / 2, (z0 + z1) / 2, t, z1 - z0, slit.top, "concrete", lm);
    const rear = ["so-keep-pillbox-rear-0", "so-keep-pillbox-rear-1"];
    // East, north and south faces: a loophole slit between a low wall and a
    // lintel course resting on the corners.
    const faces: [string, number, number, number, number][] = [
      ["east", cx + half - t / 2, cz, t, half * 2],
      ["north", cx, cz - half + t / 2, half * 2 - t * 2, t],
      ["south", cx, cz + half - t / 2, half * 2 - t * 2, t],
    ];
    for (const [name, fx, fz, w, d] of faces) {
      add(`keep-pillbox-${name}`, fx, fz, w, d, slit.low, "concrete", lm);
      add(`keep-pillbox-${name}-lintel`, fx, fz, w, d, slit.top - slit.high, "concrete", { ...lm, baseY: slit.high, supports: rear });
    }
    add("keep-pillbox-roof", cx, cz, half * 2 + 0.6, half * 2 + 0.6, 0.6, "concrete", {
      ...lm,
      baseY: slit.top,
      supports: [...rear, ...faces.map(([name]) => `so-keep-pillbox-${name}-lintel`)],
    });
    // A sandbag traverse off the door, clear of the trench that comes in from the west.
    add("keep-blast-wall", cx - half - 1.2, cz - 2.1, 0.8, 1.6, 1.2, "sandbag", lm);
    add("keep-bags-0", x + 7.6, z + 1, 0.8, 2.6, 0.75, "sandbag", lm);
    for (const [i, dx] of [-1, 3.5].entries()) add(`keep-bags-${i + 1}`, x + dx, z + 6.7, 2.6, 0.8, 0.75, "sandbag", lm);
    add("keep-ammo", x + 3, z + 4.2, 0.9, 0.7, 0.55, "wood", { ...lm, farmProp: "crate" });
    add("keep-crates", x - 1.5, z + 4.6, 1.4, 0.8, 0.6, "wood", { ...lm, farmProp: "barrels" });
  }
  // B: railhead stores and a derailed wagon in the cutting.
  {
    const { x, z } = flag("C");
    add("rail-wagon", x - 8, z - 1.2, 5.2, 2.2, 1.9, "wood", { landmark: "C", farmProp: "cart" });
    // A railway gun run up from the base, firing over the whole field: west of
    // the British rear line, whose crossing of the cutting must stay open. A
    // man can still pass down either side of it.
    map.siegeGuns = [{ model: "railway-gun", x: x - 36, z, facing: 1, first: 16, every: 40 }];
    boxes.push(...siegeGunBoxes(map.siegeGuns, map));
    add("rail-sleepers", x + 6, z + 2, 2.4, 1.2, 0.7, "wood", { landmark: "C", farmProp: "timber" });
    add("rail-crates", x + 5, z - 2.2, 1.2, 0.9, 0.8, "wood", { landmark: "C", farmProp: "crate" });
    add("rail-barrels", x - 3, z + 2.3, 1.2, 0.9, 0.9, "wood", { landmark: "C", farmProp: "barrels" });
    add("rail-bags", x + 2, z - 2.4, 2.6, 0.7, 0.7, "sandbag", { landmark: "C" });
    // A signal box on the bank above the cutting.
    ruinedHouse("signal-box", x + 2, z - 9, 1, "C");
    // The railhead itself: the running rails along the cutting floor to a
    // buffer stop, and the brick water tower that fed the engines, its iron
    // tank holed but standing: the shape that says "railhead" from the far
    // side of the field.
    const lm = { landmark: "C" };
    for (const side of [-1, 1])
      add(`rail-${side < 0 ? "north" : "south"}`, -109, z + side * 0.72, 50, 0.12, 0.14, "concrete", { ...lm, walkable: true });
    add("rail-buffer", -134.6, z, 0.6, 2.2, 1.1, "wood", { ...lm, farmProp: "timber" });
    const tx = x - 9,
      tz = z - 8;
    add("water-tower-west", tx - 0.8, tz, 1.4, 3, 5, "masonry", lm);
    add("water-tower-east", tx + 0.8, tz, 1.4, 3, 5, "masonry", lm);
    add("water-tower-tank", tx, tz, 3.8, 3.8, 2.4, "concrete", {
      ...lm,
      baseY: 5,
      supports: ["so-water-tower-west", "so-water-tower-east"],
    });
    add("water-tower-spout", tx + 0.8, tz + 2.4, 0.3, 2, 0.3, "wood", {
      ...lm,
      baseY: 5.6,
      supports: ["so-water-tower-tank", "so-water-tower-east"],
    });
  }
  // Hill Redoubt's ruined blockhouse and a wire apron round the ring.
  {
    const { x, z } = hill;
    for (const [i, [dx, dz, w, d, h]] of [
      [-4.5, -4.2, 1.3, 1.2, 2.6],
      [-4.5, -0.8, 1.3, 1.4, 1.1],
      [-1.6, -4.5, 2.6, 0.9, 2.3],
      [1.6, -4.5, 1.6, 0.9, 1.2],
      [3.6, -3.2, 1, 1.6, 1.8],
    ].entries())
      add(`redoubt-concrete-${i}`, x + dx, z + dz, w, d, h, "concrete", { landmark: "H" });
    add("redoubt-roof", x - 2.6, z - 3.4, 3.6, 2.6, 0.4, "concrete", {
      landmark: "H",
      baseY: 2.25,
      supports: ["so-redoubt-concrete-0", "so-redoubt-concrete-2"],
    });
    for (const [i, [dx, dz, w, d]] of [
      [4, 3, 2.2, 0.7],
      [-3, 4, 2.2, 0.7],
      [5, 0, 0.7, 2],
    ].entries())
      add(`redoubt-bags-${i}`, x + dx, z + dz, w, d, 0.8, "sandbag", { landmark: "H" });
    // The apron's open corners face the enemy, east.
    for (const [i, [dx, dz, w, d]] of [
      [-8, -15, 6, 0.7],
      [8, -15, 6, 0.7],
      [-8, 15, 6, 0.7],
      [8, 15, 6, 0.7],
      [-15, -8, 0.7, 6],
      [15, 8, 0.7, 6],
    ].entries())
      add(`redoubt-wire-${i}`, x - dx, z + dz, w, d, 0.65, "wire", { landmark: "H" });
  }
  // D: the ruined village round its church square (the houses are built below,
  // once the ground is final).
  {
    // The church: a roofless nave north of the square and the stump of its tower.
    const cx = 0,
      cz = -11;
    for (const [i, [dx, dz, w, d, h]] of [
      [-4, -4, 0.6, 5, 3.4],
      [-4, 3, 0.6, 3, 2.2],
      [4, -3, 0.6, 6, 2.8],
      [4, 4, 0.6, 2, 1.4],
      [-2.6, -7, 3, 0.6, 3.8],
      [2.6, -7, 3, 0.6, 2.6],
    ].entries())
      add(`church-wall-${i}`, cx + dx, cz + dz, w, d, h, "masonry", { landmark: "E" });
    // The tower north of the nave: the tallest thing on the field, seen from
    // both start lines over the fog. Walls to the belfry with the door toward
    // the nave, four belfry piers and a shell-torn cornice.
    {
      const tx = cx,
        tz = cz - 10.4,
        half = 2.2,
        t = 0.8,
        belfry = 8.6,
        cornice = 14.4;
      const lm = { landmark: "E" };
      add("church-tower-west", tx - half + t / 2, tz, t, half * 2, 9.5, "masonry", lm);
      add("church-tower-east", tx + half - t / 2, tz, t, half * 2, 8.8, "masonry", lm);
      add("church-tower-north", tx, tz - half + t / 2, half * 2 - t * 2, t, 10.2, "masonry", lm);
      for (const side of [-1, 1])
        add(`church-tower-south-${side < 0 ? "w" : "e"}`, tx + side * 1.0, tz + half - t / 2, 0.8, t, 9.2, "masonry", lm);
      add("church-tower-lintel", tx, tz + half - t / 2, 1.2, t, 6.6, "masonry", {
        ...lm,
        baseY: 2.6,
        supports: ["so-church-tower-south-w", "so-church-tower-south-e"],
      });
      // The piers run up into the cornice, so their broken tops never leave it hanging.
      const piers: string[] = [];
      for (const [i, [px, pz]] of (
        [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const
      ).entries()) {
        piers.push(`so-church-tower-pier-${i}`);
        add(`church-tower-pier-${i}`, tx + px * (half - 0.45), tz + pz * (half - 0.45), 0.9, 0.9, cornice + 0.4 - belfry, "masonry", {
          ...lm,
          baseY: belfry,
          supports: [
            px < 0 ? "so-church-tower-west" : "so-church-tower-east",
            pz < 0 ? "so-church-tower-north" : `so-church-tower-south-${px < 0 ? "w" : "e"}`,
          ],
        });
      }
      // The cornice in two halves, the east one torn short by a shell.
      add("church-tower-cornice-w", tx - 1.15, tz, 2.3, half * 2 + 0.4, 0.4, "masonry", { ...lm, baseY: cornice, supports: piers });
      add("church-tower-cornice-e", tx + 1.0, tz - 0.4, 2.0, half * 2 - 0.4, 0.4, "masonry", { ...lm, baseY: cornice, supports: piers });
      // On it the dome, and the gilded Virgin knocked over from her feet and
      // hanging out over the square. She was Albert's, thirty miles off and
      // the best-known sight on the whole Somme; both armies said the war
      // would end when she fell, and here a shell in the tower brings her down.
      add("church-tower-dome", tx, tz, 3, 3, 3.2, "masonry", {
        ...lm,
        baseY: cornice + 0.4,
        supports: ["so-church-tower-cornice-w", "so-church-tower-cornice-e"],
      });
      add("church-tower-virgin", tx, tz + 3.1, 1.6, 6.6, 2.8, "masonry", {
        ...lm,
        baseY: cornice + 2.9,
        supports: ["so-church-tower-dome"],
      });
    }
    for (const [i, [dx, dz]] of [
      [-1.5, 0],
      [2, -3],
      [1, 2.5],
    ].entries())
      add(`church-rubble-${i}`, cx + dx, cz + dz, 1.8, 1.4, 0.6, "rubble", { landmark: "E", rubbleStyle: "picardy-chalk" });
    // Square cover: a dry well, a cart and a sandbag post.
    add("square-well", 5, 4, 1.4, 1.4, 0.9, "masonry", { landmark: "E" });
    add("square-cart", -6, 5, 2.6, 1.4, 1.2, "wood", { landmark: "E", farmProp: "cart" });
    add("square-bags", -2, 7.5, 3, 0.7, 0.75, "sandbag", { landmark: "E" });
    add("square-trough", 7, -4, 1.8, 0.6, 0.6, "wood", { landmark: "E", farmProp: "trough" });
  }
  // The farm courtyard behind the barn: broken brick walls with the gateway
  // (the porche) onto the lane to the church, a dung heap and a cart.
  {
    const wall = (n: string, x: number, z: number, w: number, d: number, h: number) =>
      add(`farmyard-${n}`, x, z, w, d, h, "masonry", { landmark: "E" });
    const west = 10,
      east = 24.2,
      northZ = -27;
    for (const [i, [z0, z1, h]] of (
      [
        [-26.8, -24.2, 1.9],
        [-20.4, -17.8, 1.3],
      ] as const
    ).entries())
      wall(`west-${i}`, west, (z0 + z1) / 2, 0.45, z1 - z0, h);
    for (const [i, [dz, h]] of (
      [
        [-24, 2.6],
        [-20.6, 2.6],
      ] as const
    ).entries())
      wall(`gate-${i}`, west, dz, 0.7, 0.7, h);
    for (const [i, [x0, x1, h]] of (
      [
        [10, 13.4, 1.6],
        [14.2, 17.6, 2.1],
        [19.6, 24.2, 0.9],
      ] as const
    ).entries())
      wall(`north-${i}`, (x0 + x1) / 2, northZ, x1 - x0, 0.45, h);
    for (const [i, [z0, z1, h]] of (
      [
        [-27, -23.6, 1.2],
        [-21.4, -17.6, 1.8],
      ] as const
    ).entries())
      wall(`east-${i}`, east, (z0 + z1) / 2, 0.45, z1 - z0, h);
    add("farmyard-dung", 18, -22.5, 2.6, 2, 0.7, "rubble", { landmark: "E", walkable: true });
    add("farmyard-cart", 13.5, -21, 1.4, 2.6, 1.2, "wood", { landmark: "E", farmProp: "cart" });
  }
  // Alberich: the pioneers felled every orchard. Stumps cut at waist height
  // and the trunks left where they fell, south-west of the Grande Rue.
  yield "map";
  for (const [i, [x, z, fallen]] of (
    [
      [-24, 22, 1],
      [-20, 25, 0],
      [-16, 22.5, 1],
      [-12, 26, 0],
      [-22, 29, 1],
      [-8, 29.5, 0],
      [-17, 31, 1],
    ] as const
  ).entries()) {
    add(`orchard-stump-${i}`, x, z, 0.45, 0.45, 0.85, "stump", { landmark: "E" });
    if (fallen) add(`orchard-trunk-${i}`, x + 2.4, z + (i % 2 ? 0.6 : -0.6), 3.6, 0.42, 0.42, "log", { landmark: "E" });
  }
  // E: the crossroads tower mill, brick to the cap, one pair of sails still on
  // the windshaft facing the German lines and the other pair fallen in the
  // field: a silhouette nobody mistakes, the south's own skyline.
  {
    const { x, z } = flag("F");
    const mx = x - 9,
      mz = z - 4,
      lm = { landmark: "F" };
    const ring = (
      stage: string,
      half: number,
      t: number,
      h: number,
      baseY: number | undefined,
      supports: (side: string) => string[] | undefined,
      door: boolean,
    ) => {
      const walls: [string, number, number, number, number][] = [
        ["n", mx, mz - half + t / 2, half * 2, t],
        ["s", mx, mz + half - t / 2, half * 2, t],
        ["w", mx - half + t / 2, mz, t, half * 2 - t * 2],
        ["e", mx + half - t / 2, mz, t, half * 2 - t * 2],
      ];
      for (const [side, wx, wz, w, d] of walls) {
        const extra = { ...lm, ...(baseY === undefined ? {} : { baseY, supports: supports(side) }) };
        if (door && side === "s") {
          // The door onto the crossroads, a lintel over it.
          for (const k of [-1, 1])
            add(`mill-${stage}-s-${k < 0 ? "w" : "e"}`, mx + (k * (half + 0.6)) / 2, wz, half - 0.6, d, h, "masonry", extra);
          add(`mill-${stage}-s-lintel`, mx, wz, 1.4, d, h - 2.3, "masonry", {
            ...lm,
            baseY: 2.3,
            supports: [`so-mill-${stage}-s-w`, `so-mill-${stage}-s-e`],
          });
        } else add(`mill-${stage}-${side}`, wx, wz, w, d, h, "masonry", extra);
      }
    };
    ring("base", 2.4, 0.7, 6.5, undefined, () => undefined, true);
    // The upper stage steps in: each wall rests on the two below beside it.
    const below: Record<string, string[]> = {
      n: ["so-mill-base-n", "so-mill-base-w"],
      s: ["so-mill-base-s-w", "so-mill-base-s-e"],
      w: ["so-mill-base-w", "so-mill-base-n"],
      e: ["so-mill-base-e", "so-mill-base-n"],
    };
    ring("upper", 1.9, 0.6, 3, 6.5, (side) => below[side], false);
    const upper = ["so-mill-upper-n", "so-mill-upper-s", "so-mill-upper-w", "so-mill-upper-e"];
    add("mill-cap", mx, mz, 3.2, 4.2, 1.4, "wood", { ...lm, baseY: 9.5, supports: upper });
    // The windshaft out of the cap's east face and the cross of sails on it.
    add("mill-shaft", mx + 2.4, mz, 2.2, 0.6, 0.6, "log", { ...lm, baseY: 9.5, supports: ["so-mill-cap", "so-mill-upper-e"] });
    const hub = { x: mx + 3.3, y: 9.8 };
    add("mill-sail-up", hub.x, mz, 0.3, 1.1, 9, "wood", { ...lm, baseY: hub.y - 4.5, supports: ["so-mill-shaft", "so-mill-cap"] });
    add("mill-sail-across", hub.x, mz, 0.3, 9, 1.1, "wood", { ...lm, baseY: hub.y - 0.55, supports: ["so-mill-shaft", "so-mill-cap"] });
    // The other pair, torn off and lying in the field.
    add("mill-sail-0", mx + 4.5, mz + 6, 0.45, 7, 0.4, "wood", lm);
    add("mill-sail-1", mx - 5, mz + 6, 6, 0.45, 0.4, "wood", lm);
    add("crossroads-shrine", x + 4.5, z - 5, 1, 1, 2, "masonry", { landmark: "F" });
    for (const [i, [dx, dz, w, d]] of [
      [5, 4, 2.6, 0.7],
      [-3, 6, 0.7, 2.4],
    ].entries())
      add(`crossroads-bags-${i}`, x + dx, z + dz, w, d, 0.7, "sandbag", { landmark: "F" });
  }
  // The quarry's chalk boulders, stores and a winch frame.
  {
    const { x, z } = quarry;
    for (const [i, [dx, dz, w, d, h]] of [
      [-8.5, -6.5, 2, 1.6, 1.2],
      [8.6, 6, 1.6, 2, 1],
      [-3, 6.6, 2.2, 1.4, 0.9],
      [4, -6.8, 1.8, 1.4, 1.1],
      [9, -6.5, 1.4, 1.4, 0.8],
    ].entries())
      add(`quarry-chalk-${i}`, x + dx, z + dz, w, d, h, "rubble", { landmark: "G" });
    add("quarry-cart", x + 2.5, z + 3, 2.6, 1.4, 1.2, "wood", { landmark: "G", farmProp: "cart" });
    add("quarry-timber", x - 3, z - 3.2, 2.4, 1, 0.7, "wood", { landmark: "G", farmProp: "timber" });
    add("quarry-crates", x - 4, z + 3, 1, 0.8, 0.7, "wood", { landmark: "G", farmProp: "crate" });
    add("quarry-bench", x + 9.5, z + 1, 2, 0.8, 0.9, "wood", { landmark: "G", farmProp: "worktable" });
    for (const [i, [dx, dz]] of [
      [-5, -9.7],
      [3, 9.7],
    ].entries())
      add(`quarry-bags-${i}`, x + dx, z + dz, 3, 0.8, 0.75, "sandbag", { landmark: "G" });
  }
  // The old cutting's sleepers, stacked where the pioneers left them.
  for (const [i, [x, dz]] of [
    [30, 1.7],
    [-4, 1.7],
    [-34, -1.7],
  ].entries())
    add(`cutting-sleepers-${i}`, x, 78 + dz, 2.4, 1, 0.8, "wood", { farmProp: "timber" });
  // The lane's cart, a wayside shrine and stores in the cut.
  {
    const { x, z } = lane;
    add("lane-cart", x - 1, z - 6, 1.4, 2.6, 1.2, "wood", { landmark: "I", farmProp: "cart" });
    add("lane-crates", x + 1.4, z + 4, 0.9, 1.2, 0.7, "wood", { landmark: "I", farmProp: "crate" });
    add("lane-barrels", x + 1.6, z + 8, 0.9, 1.2, 0.9, "wood", { landmark: "I", farmProp: "barrels" });
    add("lane-shrine", x + 5, z - 2, 1, 1, 2.1, "masonry", { landmark: "I" });
    add("lane-bags", x - 3.3, z + 1, 0.7, 2.6, 0.75, "sandbag", { landmark: "I" });
  }
  // Germany's rear, between its two lines: a shell dump and a field kitchen,
  // domination's two German home flags.
  {
    const { x, z } = shellDump;
    const lm = { landmark: "shell-dump" };
    for (const [i, [dx, dz]] of [
      [-4.5, -3.4],
      [-4.5, 0.4],
      [3.6, -4.2],
      [4.4, 3.4],
    ].entries())
      add(`dump-shells-${i}`, x + dx, z + dz, 2.2, 1.2, 1.1, "wood", { ...lm, farmProp: "crate" });
    for (const [i, [dx, dz, w, d]] of [
      [-7, -1.5, 0.8, 4.4],
      [0, -7, 4.4, 0.8],
      [0.5, 7, 4.4, 0.8],
    ].entries())
      add(`dump-bags-${i}`, x + dx, z + dz, w, d, 0.9, "sandbag", lm);
    add("dump-limber", x + 1.5, z + 4.6, 2.6, 1.4, 1.2, "wood", { ...lm, farmProp: "cart" });
  }
  {
    const { x, z } = kitchen;
    const lm = { landmark: "field-kitchen" };
    add("kitchen-cart", x - 1.5, z - 4.4, 3, 1.6, 1.5, "wood", { ...lm, farmProp: "cart" });
    add("kitchen-stove", x + 1.6, z - 4.6, 1, 1, 1.9, "masonry", lm);
    add("kitchen-barrels", x + 5.2, z - 0.6, 0.9, 1.6, 0.9, "wood", { ...lm, farmProp: "barrels" });
    add("kitchen-stores", x + 4.6, z - 3.6, 1.8, 1.1, 0.9, "wood", { ...lm, farmProp: "crate" });
    add("kitchen-logs", x - 3.6, z + 4.4, 2.6, 0.9, 0.8, "log", lm);
    for (const [i, [dx, dz, w, d]] of [
      [-7, 1.5, 0.8, 4.4],
      [0, 7.2, 4.4, 0.8],
    ].entries())
      add(`kitchen-bags-${i}`, x + dx, z + dz, w, d, 0.9, "sandbag", lm);
  }
  // Rear-line bunkers and screens, as on Trench front; behind Germany's
  // support line.
  yield "map";
  for (const team of ["blue", "red"] as const) {
    const s = sideOf(team),
      back = team === "red" ? 16 : 0;
    for (const z of [-66, 62 + 12, 14]) add(`${team}-bunker-${z}`, s * (122 + back), z, 8, 3, 1.8, "bunker");
    add(`${team}-screen-0`, s * (118 + back), -14, 0.25, 2.5, 1.2, "wood");
    add(`${team}-screen-1`, s * (120 + back), 26, 2.5, 0.25, 1.2, "wood");
  }
  assaultWorks();
  // Scraps of cover across no-man's land: shallow scrapes and broken pickets.
  yield "map";
  for (let i = 0; i < 22; i++) {
    const x = -26 + (i % 6) * 10 + (i % 2) * 3,
      z = -80 + Math.floor(i / 6) * 44 + ((i * 7) % 11);
    if (places.some((f) => Math.hypot(f.x - x, f.z - z) < 13)) continue;
    if (villageFootprints.some((f) => Math.abs(f.x - x) < f.w / 2 + 3 && Math.abs(f.z - z) < f.d / 2 + 3)) continue;
    if ([...terrain.rectangles, ...terrain.ramps].some((q) => Math.abs(q.x - x) < q.w / 2 + 2 && Math.abs(q.z - z) < q.d / 2 + 1)) continue;
    add(`nml-${i}`, x, z, i % 3 ? 2.4 : 3.2, 0.8, i % 3 ? 0.7 : 0.6, i % 4 === 0 ? "log" : "sandbag");
  }
  // Sandbag blocks close every line at the boundary.
  yield "map";
  for (const block of blocks) add(`trench-block-${block.x}-${block.z}`, block.x, block.z, block.w + 0.6, 1.1, 1.3, "sandbag", { baseY: 0 });

  // Shell scars: the bombardment fell heaviest on the British outpost line and in no-man's land.
  let seed = 21;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const clearOfWork = (x: number, z: number, r: number) =>
    !places.some((f) => Math.hypot(f.x - x, f.z - z) < 10 + r) &&
    !boxes.some((b) => Math.abs(b.x - x) < b.w / 2 + r + 1 && Math.abs(b.z - z) < b.d / 2 + r + 1) &&
    !villageFootprints.some((b) => Math.abs(b.x - x) < b.w / 2 + r + 2 && Math.abs(b.z - z) < b.d / 2 + r + 2) &&
    !terrain.rectangles.some((q) => Math.abs(q.x - x) < q.w / 2 + r + 1.5 && Math.abs(q.z - z) < q.d / 2 + r + 1.5) &&
    !terrain.ramps.some((q) => Math.abs(q.x - x) < q.w / 2 + r + 1.5 && Math.abs(q.z - z) < q.d / 2 + r + 1.5);
  yield "map";
  for (let tries = 0, placed = 0; placed < 64 && tries < 900; tries++) {
    const x = (rand() * 2 - 1) * (tries % 3 ? 33 : 62),
      z = (rand() * 2 - 1) * (halfPlayZ - 6);
    const r = 2 + rand() * 1.8;
    if (Math.abs(z - (tankLane.z0 + tankLane.z1) / 2) < 6 && rand() < 0.6) continue;
    if (!clearOfWork(x, z, r)) continue;
    terrain.shellScars!.push({
      x,
      z,
      radiusX: r * (0.85 + rand() * 0.3),
      radiusZ: r * (0.85 + rand() * 0.3),
      depth: 0.45 + rand() * 0.35,
      rotation: rand() * 3,
      irregularity: 0.13,
      phase: rand() * 6,
    });
    if (placed % 4 === 0) terrain.craters.push({ x, z, radius: r, depth: 0.6 });
    placed++;
  }
  terrain.depressions!.push(
    { x: -6, z: -40, radiusX: 12, radiusZ: 10, depth: 0.16 },
    { x: 14, z: 38, radiusX: 10, radiusZ: 9, depth: 0.14 },
    { x: -14, z: 70, radiusX: 16, radiusZ: 10, depth: 0.12 },
    { x: 20, z: -74, radiusX: 12, radiusZ: 10, depth: 0.15 },
  );
  yield "map";
  terrain.relief = buildTrenchRelief(map, [...terrain.shellScars!, ...terrain.depressions!]);
  yield "map";
  for (const b of boxes) b.baseY = groundHeight(b.x, b.z, map) - 0.03 + (b.baseY ?? 0);
  // Roof pieces carry their height above the ground in baseY; walls stand on it.

  // The village houses, on the finished ground. A house's floor sits on the
  // highest ground under it, so no corner of the plot is buried.
  const villageClear = [
    ...places.map((f) => ({ x: f.x, z: f.z, r: 3.2 })),
    ...map.streets!.flatMap((st) => st.points.map((p) => ({ ...p, r: 2.2 }))),
  ];
  const village: KitBuilt[] = [];
  yield "map";
  for (const [i, plot] of plots.entries()) {
    const f = villageFootprints[i];
    let baseY = -Infinity;
    for (let dx = -f.w / 2; dx <= f.w / 2; dx += 1)
      for (let dz = -f.d / 2; dz <= f.d / 2; dz += 1) baseY = Math.max(baseY, groundHeight(plot.x + dx, plot.z + dz, map));
    const at = { id: plot.id, name: plot.name, x: plot.x, z: plot.z, baseY, style: plot.style, variant: i };
    const built = plot.terrace
      ? buildKitTerrace(map, plot.plan, { ...at, count: plot.terrace })
      : [buildKitHouse(map, plot.plan, { ...at, turns: plot.turns })];
    // Only the first house of a terrace keeps the options' upper story.
    built.forEach((house, k) => {
      if (plot.ruin)
        ruinKitHouse(map, house, {
          furniture: 0.45,
          ...plot.ruin,
          keepLevels: k ? 1 : plot.ruin.keepLevels,
          seed: 31 + i * 7 + k,
          clear: villageClear,
        });
      for (const part of house.parts) part.landmark = plot === hqPlot ? "B" : "E";
    });
    if (plot !== hqPlot) village.push(...built);
  }

  // Revetment along every dug wall, as on Verdun.
  yield "map";
  for (const line of lines) {
    const half = line.floor!.half,
      s = sideOf(line.team);
    for (const section of line.sections)
      for (const edge of [-1, 1]) {
        const x = section.x - s * line.floor!.offset + edge * (half + 0.15);
        for (let z = section.z - section.length / 2 + 1; z < section.z + section.length / 2; z += 2)
          if (groundHeight(x + edge * 0.25, z, map) > 0.3 && groundHeight(x - edge * 0.35, z, map) < 0.1)
            terrain.lining.push({ x, z, w: 0.12, d: 1.8 });
      }
  }

  // ---------------------------------------------------------------------------
  // Vegetation: two shattered copses on the flanks, bare trees about the village
  // and hedge brush along the sunken road's banks.
  const plantClear = (x: number, z: number, r: number) => {
    for (const s of Object.values(map.spawn)) if (Math.hypot(x - s.x, z - s.z) < 16) return false;
    if (places.some((f) => Math.hypot(f.x - x, f.z - z) < 6)) return false;
    if (boxes.some((b) => Math.abs(x - b.x) < b.w / 2 + r + 0.3 && Math.abs(z - b.z) < b.d / 2 + r + 0.3)) return false;
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++)
        if (
          Math.abs(groundHeight(x + dx, z + dz, map) - groundHeight(x, z, map)) > 0.4 ||
          groundHeight(x + dx, z + dz, map) < bankHeight - 0.6
        )
          return false;
    return true;
  };
  const styles: Box["treeStyle"][] = ["bare", "snapped", "sparse", "bare"];
  let trees = 0;
  const plant = (x: number, z: number, h: number) => {
    if (!plantClear(x, z, 0.4)) return;
    vegetation.push({
      id: `tree-so-${trees}`,
      x,
      z,
      w: 0.65,
      d: 0.65,
      h,
      kind: "tree",
      treeStyle: styles[trees % 4],
      baseY: groundHeight(x, z, map) - 0.025,
    });
    trees++;
  };
  yield "map";
  for (const [cx, cz, n] of [
    [-52, -74, 16],
    [118, -72, 14],
    [-124, 74, 10],
    [60, 80, 10],
    [-40, 80, 8],
  ] as const)
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        r = 2 + (i % 5) * 1.9;
      plant(cx + Math.cos(a) * r, cz + Math.sin(a) * r * 0.8, 3.4 + (i % 4) * 1.4);
    }
  yield "map";
  for (const [x, z] of [
    [-22, -18],
    [21, -19],
    [-23, 18],
    [22, 18],
    [-10, 24],
    [12, -26],
    [-30, -10],
    [30, 10],
  ])
    plant(x, z, 4 + (Math.abs(x + z) % 3));
  let brush = 0;
  yield "map";
  for (const p of sunkenRoad)
    for (const edge of [-1, 1]) {
      const x = p.x + edge * 4.2,
        z = p.z + (edge > 0 ? 2 : -2);
      if (Math.abs(z - (tankLane.z0 + tankLane.z1) / 2) < 7 || !plantClear(x, z, 0.6)) continue;
      vegetation.push({ id: `brush-so-${brush++}`, x, z, w: 1.4, d: 2.2, h: 0.55, kind: "brush", baseY: groundHeight(x, z, map) - 0.025 });
    }

  // ---------------------------------------------------------------------------
  // Wire belts about 9 m in front of the first and second lines, 4 m segments
  // only the enemy is slowed by. A segment is left out near any dug route, ramp
  // or cover, near a flag, and across the tank lane, so every exit stays open.
  const wireBelts: WireSegment[] = [];
  const near = (b: { x: number; z: number; w: number; d: number }, x: number, z: number, w: number, d: number, margin: number) =>
    Math.abs(b.x - x) < (b.w + w) / 2 + margin && Math.abs(b.z - z) < (b.d + d) / 2 + margin;
  yield "map";
  for (const line of lines.filter((_, i) => lineSpecs[i].wired)) {
    const s = sideOf(line.team),
      front = line.role === "front";
    for (const section of line.sections) {
      const x = section.x - s * (front ? 9.5 : 8);
      for (let z = section.z - section.length / 2 + 2; z <= section.z + section.length / 2 - 2; z += 4) {
        if (Math.abs(z) > halfPlayZ - 3) continue;
        if (z > tankLane.z0 - 4 && z < tankLane.z1 + 4) continue;
        if (terrain.rectangles.some((r) => near(r, x, z, 3, 4, 2))) continue;
        if (terrain.ramps.some((r) => near(r, x, z, 3, 4, 2))) continue;
        if ([...boxes, ...vegetation].some((b) => b.kind !== "brush" && near(b, x, z, 3, 4, 0.6))) continue;
        if (places.some((f) => Math.hypot(f.x - x, f.z - z) < 10)) continue;
        if (groundHeight(x, z, map) < bankHeight - 1.2) continue;
        wireBelts.push({ id: `belt-${line.team}-${line.role}-${Math.round(section.x)}-${z}`, team: line.team, x, z, w: 3, d: 4 });
      }
    }
  }
  yield "map";
  map.wireBelts = wireBelts;
  seatCover(map);
  map.noMansLand = { width: 84, scarPonds: true };

  // Fine waypoints through the flag works and the village to the coarse field graph.
  yield "map";
  for (const f of places)
    for (let x = -10; x <= 10; x += 2) for (let z = -10; z <= 10; z += 2) map.navigationPoints!.push({ x: f.x + x, z: f.z + z });
  yield "map";
  for (const r of [...terrain.communicationRoutes!, ...terrain.branchRoutes!])
    for (const point of r.points) map.navigationPoints!.push({ ...point });
  yield "map";
  for (const r of terrain.ramps.filter((q) => q.w > 2 && q.d > 1))
    for (const k of [-0.5, 0, 0.5])
      map.navigationPoints!.push(r.axis === "z" ? { x: r.x, z: r.z + k * r.d } : { x: r.x + k * r.w, z: r.z });
  // Along the covered ways, which the coarse lattice only brushes.
  for (const way of map.coveredWays!)
    for (let i = 1; i < way.length; i++) {
      const a = way[i - 1],
        b = way[i],
        n = Math.ceil(Math.abs(a.x - b.x) / 3);
      for (let k = i > 1 ? 1 : 0; k <= n; k++)
        map.navigationPoints!.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
    }
  yield "map";
  for (const d of map.deployments!) map.navigationPoints!.push({ x: d.x, z: d.z });
  // The railway cutting is 6 m wide but the 4 m lattice puts one row in it, and
  // the wagons stand across that row: two lanes let soldiers walk round them and
  // out by the east ramp instead of being stranded at the west end.
  yield "map";
  for (let x = -138; x <= -82; x += 2) for (const z of [flag("C").z - 1.6, flag("C").z + 1.6]) map.navigationPoints!.push({ x, z });

  // Capture the flag: each side has one flag deep in its rear and two well
  // forward, its drop at the front between those two, and its spawn at the far
  // end of the field. Britain's forward pair stand on its line west of the
  // village, Germany's at the quarry and the sunken lane. With all three on a
  // line of trench, 175 m from home and right in front of the spawn, bots
  // scored once in eight minutes; laid out so, five or six times (2026-12-22).
  const front = lineOf("blue", 0)!;
  const floorNear = (line: TrenchLine, z: number) => {
    for (let dz = 0; dz < 20; dz++)
      for (const sign of [1, -1]) {
        const x = floorAt(line, z + sign * dz);
        // Stand on the rear half of the floor, clear of the firing step's ramp;
        // the posts have steps on both sides, so in the middle.
        if (x !== undefined) return { x: x + (line === front ? 0 : sideOf(line.team) * 0.8), z: z + sign * dz };
      }
    throw Error(`Spring Offensive: no floor near ${z}`);
  };
  const ctf: CtfLayout = {
    pickups: [
      { id: "A", team: "blue", name: "Brigade HQ", x: hq.x, z: hq.z },
      { id: "B", team: "blue", name: "North post", ...floorNear(front, -48) },
      { id: "C", team: "blue", name: "South post", ...floorNear(front, 44) },
      { id: "D", team: "red", name: "Chalk quarry", x: quarry.x, z: quarry.z },
      { id: "E", team: "red", name: "Sunken lane", x: lane.x, z: lane.z },
      { id: "F", team: "red", name: "Jump-off trench", ...floorNear(lineOf("red", 0)!, 2) },
    ],
    drops: {
      blue: { name: "Front trench", ...floorNear(front, 2) },
      red: { name: "Hill Redoubt", x: hill.x, z: hill.z },
    },
    spawn: { blue: { x: -128, z: 0 }, red: { x: 138, z: 0 } },
  };

  // A gun is raided from the far side of the field it fires over; its own men
  // come back at the other corner of their rear.
  const raid: OrderPlan = {
    kind: "raid",
    sites: {
      blue: { flag: "A", spawn: { blue: { x: -130, z: 12, half: 24 }, red: { x: -32, z: 40, half: 34 } } },
      red: { flag: "F", spawn: { red: { x: 134, z: -44, half: 24 }, blue: { x: 48, z: 20, half: 34 } } },
    },
  };
  map.ctfLayout = ctf;
  // Changing Orders (src/orders.ts), west to east: Britain's railway gun and
  // its brigade HQ, the village and the windmill between the lines, and a
  // German dump and howitzer as deep in Germany's rear.
  map.ordersLayout = {
    teamSize: 24,
    sectors: [
      { id: "A", name: "Railway gun", x: -124, z: 53, home: "blue" },
      { id: "B", name: "Brigade HQ", ...hq, home: "blue" },
      { id: "C", name: "Ruined village", x: 0, z: 0 },
      { id: "D", name: "Windmill crossroads", x: 4, z: 52 },
      { id: "E", name: "Shell dump", ...shellDump, home: "red" },
      { id: "F", name: "Heavy howitzer", ...howitzer, home: "red" },
    ],
    siegeGuns: [{ model: "howitzer-42cm", x: howitzer.x, z: howitzer.z - 5.5, facing: -1, first: 31, every: 47 }],
    guns: { A: 0, F: 1 },
    orders: [
      { kind: "hold", site: { flag: "C", spawn: { blue: { x: -66, z: 0 }, red: { x: 62, z: 0 } } } },
      raid,
      {
        kind: "defend",
        sites: {
          blue: {
            blue: { flag: "B", spawn: { blue: { x: -132, z: 3, half: 24 }, red: { x: -36, z: -6, half: 40 } } },
            red: { flag: "B", spawn: { red: { x: -54, z: -6, half: 34 }, blue: { x: -130, z: 42, half: 24 } } },
          },
          red: {
            red: { flag: "E", spawn: { red: { x: 135, z: -8, half: 24 }, blue: { x: 58, z: -30, half: 40 } } },
            blue: { flag: "E", spawn: { blue: { x: 78, z: -30, half: 34 }, red: { x: 133, z: 6, half: 24 } } },
          },
        },
      },
      { kind: "hold", site: { flag: "D", spawn: { blue: { x: -66, z: 20 }, red: { x: 62, z: 20 } } } },
      raid,
    ],
  };
  const { offensive: _, ...ground } = map;
  // Britain and Germany start about as far from the six flags between them. A
  // half metre here decides who takes the first ones: that much further west,
  // Germany won four bot matches in four; that much further east, Britain did.
  even = { ...ground, sectors: domination, spawn: { blue: { x: -62.5, z: 0 }, red: { x: 89.5, z: 0 } } };
  // The attack has Germany's howitzer too, for a co-op squad to raid
  // (src/squad-job.ts); the other modes are laid out without it above.
  const heavy = map.ordersLayout.siegeGuns;
  map.siegeGuns = [...map.siegeGuns!, ...heavy];
  map.boxes = [...boxes, ...siegeGunBoxes(heavy, map, 1)];
  map.offensive!.guns = { blue: { gun: 0, x: -124, z: 50.2 }, red: { gun: 1, x: howitzer.x, z: howitzer.z - 2.3 } };
  return { map, village, ctf };
}

// One battlefield for every mode: attack and defend by default, domination
// and capture the flag on the same ground.
// Laid out on first use (src/lazy-map.ts).
const built = onceWork(build);
export const springOffensiveMap: MapDefinition = lazyMap({ id: "spring-offensive", name: "Spring Offensive" }, function* () {
  return (yield* built()).map;
});
export const springOffensiveVillage = (): KitBuilt[] => finish(built()).village;
export const springOffensiveCtf = () => finish(built()).ctf;
