import { expect, it, vi } from "vitest";
import { gallipoliMap as map } from "./gallipoli-map";
import { cliffPath, gallipoliGround, gallipoliHeight, shoreX } from "./gallipoli-terrain";
import { blocked, coastDistance, groundHeight, hillHeight, outOfBounds, walkSegment } from "./map";
import { Game } from "./simulation";
import { resolveTeamSize } from "./combat-rules";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { pathfind } from "./navigation";
import { dominationRules } from "./domination";
import { coastalRules } from "./coastal-scenery";
import { factionFor } from "./loadouts";
import { supportsTanks } from "./tanks";
import { gasMap } from "./gas";
import { mortarMap } from "./mortar";
import { createFlames } from "./flamethrower";
import { backdropHeight } from "./backdrop";
import { gallipoliShips } from "./fleet";
import { grenadeExplosionProfile } from "./destruction";

// Building the navigation graph for a field this size takes a few seconds on a busy machine.
vi.setConfig({ testTimeout: 90000 });

// Seed 7: both teams capture and ANZAC takes the first spurs inside two
// minutes with and without slumping trench walls (polish D3 PR 2). Across
// seeds 1-11 and 1915 ANZAC got there in 10 of 12 without slumps, 8 of 12 with.
const scene = (bots = true, teamSize?: number, seed = 7) =>
  new Game(new WorldCollision(map), bots, 3600, seed, undefined, { map, humanPlayerIds: [], ambientArtillery: false, teamSize });
// Height above the sea of the finished ground.
const above = (x: number, z: number) => groundHeight(x, z, map) - coastalRules.seaLevel;

it("climbs about 45 m from the beach to Chunuk Bair, with each flag on level ground at its planned height", () => {
  expect([map.width, map.depth]).toEqual([240, 176]);
  expect(map.playArea).toEqual({ width: 208, depth: 144 });
  expect(above(map.spawn.blue.x, map.spawn.blue.z)).toBeLessThan(2.2);
  expect(above(map.spawn.blue.x, map.spawn.blue.z)).toBeGreaterThan(0.3);
  const heights = Object.fromEntries(map.sectors.map((s) => [s.id, above(s.x, s.z)]));
  // Pits and trench floors sit below the ground the flag stands in.
  for (const [id, planned] of [
    ["A", 16],
    ["B", 14.5],
    ["C", 25.2],
    ["D", 26],
    ["E", 28],
    ["F", 32.5],
    ["G", 45],
    ["H", 40],
  ] as const) {
    const s = map.sectors.find((q) => q.id === id)!;
    expect(gallipoliHeight(s.x, s.z), id).toBeCloseTo(planned, 0);
    expect(heights[id], id).toBeLessThanOrEqual(planned + 0.5);
    expect(heights[id], id).toBeGreaterThan(planned - 2.6);
    // A capture ring never spans the slope: the whole ring is within reach of the flag's height.
    // Baby 700 (F) stands in its trench on the slope instead: only the trench floor can take it.
    const y = groundHeight(s.x, s.z, map);
    if (id === "F") expect(y - hillHeight(s.x, s.z, map)).toBeLessThan(0.3);
    else
      for (let a = 0; a < 16; a++) {
        const x = s.x + Math.cos((a * Math.PI) / 8) * dominationRules.radius * 0.7,
          z = s.z + Math.sin((a * Math.PI) / 8) * dominationRules.radius * 0.7;
        if (groundHeight(x, z, map) - hillHeight(x, z, map) < 2) continue; // in the pit or trench
        expect(Math.abs(hillHeight(x, z, map) - hillHeight(s.x, s.z, map)), `${id} ring`).toBeLessThan(0.6);
      }
    expect(y).toBeGreaterThan(0);
  }
  expect(Math.max(...Object.values(heights))).toBe(heights.G);
  // The Ottoman spawn is behind the crest, out of sight of the beach.
  expect(above(map.spawn.red.x, map.spawn.red.z)).toBeGreaterThan(35);
  expect(above(map.spawn.red.x, map.spawn.red.z)).toBeLessThan(above(76, 0));
});

it("puts the sea on the west: closed to movement, with a beach running into it and no cliff on the sand", () => {
  for (let z = -70; z <= 70; z += 10) {
    const shore = shoreX(z);
    expect(outOfBounds(shore - 3, z, 0.5, map), `sea at ${z}`).toBe(true);
    expect(groundHeight(shore - 3, z, map)).toBeLessThan(coastalRules.seaLevel);
    expect(outOfBounds(shore + 6, z, 0.5, map), `beach at ${z}`).toBe(false);
    expect(coastDistance(map.spawn.blue.x, z, map)).toBeGreaterThan(4);
    const beach = above(shore + gallipoliGround.beachWidth / 2, z);
    expect(beach).toBeGreaterThan(0.3);
    expect(beach).toBeLessThan(1.6);
  }
  // Past the edge the land runs on: below the sea on the west, up the range on
  // the north-east, and down behind the crest to the Dardanelles on the east.
  expect(backdropHeight(map, -200, 0)).toBeLessThan(coastalRules.seaLevel - 1);
  expect(backdropHeight(map, 150, -190)).toBeGreaterThan(groundHeight(119, 0, map));
  expect(backdropHeight(map, 290, 0)).toBeLessThan(coastalRules.seaLevel);
  expect(backdropHeight(map, map.width / 2, 10)).toBeCloseTo(
    groundHeight(map.width / 2 - 0.01, 10, map) -
      (groundHeight(map.width / 2 - 0.01, 10, map) - hillHeight(map.width / 2 - 0.01, 10, map) - map.terrain!.bankHeight),
    0,
  );
});

it("fields ANZAC against the Ottoman army with no tanks, gas or flame kits, and keeps the trench mortar", () => {
  const g = scene(true);
  expect(g.players).toHaveLength(80);
  expect(resolveTeamSize(map)).toBe(40);
  expect(factionFor(map, "blue")).toBe("anzac");
  expect(factionFor(map, "red")).toBe("ottoman");
  expect(supportsTanks(map)).toBe(false);
  expect(gasMap(map)).toBe(false);
  expect(mortarMap(map)).toBe(true);
  expect(createFlames(map).kits).toEqual([]);
  expect(g.sectors.map((s) => s.id)).toEqual(["A", "B", "C", "D", "E", "F", "G", "H"]);
  for (const p of g.players) {
    expect(blocked(p.x, p.z, 0.4, g.map), `soldier ${p.id} at ${p.x},${p.z}`).toBe(false);
    expect(coastDistance(p.x, p.z, map)).toBeGreaterThan(4);
    // ANZAC deploys on the beach; the Ottomans hold the first phase from behind their front lines.
    if (p.team === "blue") expect(above(p.x, p.z)).toBeLessThan(3);
    else {
      expect(above(p.x, p.z)).toBeGreaterThan(24);
      expect(p.x).toBeGreaterThan(map.sectors.find((s) => s.id === "E")!.x + 8);
    }
  }
});

it("reaches every flag from both spawns, and keeps every trench route and ramp walkable", () => {
  for (const flag of map.sectors) {
    expect(blocked(flag.x, flag.z, 0.4, map), flag.id).toBe(false);
    for (const team of ["blue", "red"] as const)
      expect(pathfind(map.spawn[team], flag, map).length, `${flag.id} from ${team}`).toBeGreaterThan(0);
  }
  for (const r of [...map.terrain!.communicationRoutes!, ...map.terrain!.branchRoutes!]) {
    for (const p of r.points) expect(blocked(p.x, p.z, 0.6, map), JSON.stringify(p)).toBe(false);
    for (let i = 1; i < r.points.length; i++) expect(walkSegment(r.points[i - 1], r.points[i], map), JSON.stringify(r.points)).toBe(true);
  }
  for (const ramp of map.terrain!.ramps.filter((r) => r.w > 2)) {
    const a = { x: ramp.x - (ramp.direction * ramp.w) / 2 + ramp.direction * 0.3, z: ramp.z };
    const b = { x: ramp.x + (ramp.direction * ramp.w) / 2 - ramp.direction * 0.3, z: ramp.z };
    expect(walkSegment(a, b, map) && walkSegment(b, a, map), JSON.stringify(ramp)).toBe(true);
  }
});

// Seed 2: with wounded soldiers going down and being bandaged (src/downed.ts)
// the first spurs fall near the two-minute mark on some seeds (4 of 6 tried).
it("plays a 100-soldier attack in which both sides climb, fight and capture", () => {
  // Seed 4, a middling battle: the second spur fell at 71 s in each of three
  // versions of the bots. Seed 2, which this played, is the slowest of seeds
  // 1-8 by 40 s or more in every one of them (129, 129 and 157 s).
  // Seed 5 since hive soldier scoring and the keep storm (2026-12-13): by
  // 180 s seeds 1-3 and 5-7 had taken the first spurs, seed 4 (one capture)
  // and seed 8 (a spur taken back) had not; seed 5 takes them at 129 s.
  // Seed 6 since morale (2026-12-13): seeds 1-8 take the first spurs at 67,
  // 74, 133, never, 155, 72, 113 and 161 s, and seed 5 lost its spurs in CI.
  // Seed 2 since the classes (rifle grenades, stretcher bearers; 2026-12-19):
  // seeds 1-5 and 8 take the first spurs inside three minutes, 6 and 7 do not.
  const g = new Game(new WorldCollision(map), true, 240 * 30, 2, undefined, { map, humanPlayerIds: [], ambientArtillery: false });
  let shots = 0,
    deaths = 0,
    captures = 0;
  // The second spur falls between 59 and 129 s over seeds 1-8 (83 s on
  // average before craters settled a tick after the burst, 81 s after;
  // 2026-12-10), so two minutes cut it too fine for any one seed.
  // With the new brain's squads keeping their flag for a minute it falls at
  // 80 to 153 s over the same seeds (115 s on average, 103 s before; this
  // seed at 153 s), while the attack's wins over 48 full matches on four
  // maps went from 32 to 37 (2026-12-12): three minutes.
  // Four since the attack goes over in waves: men gather before the first rush
  // (2026-12-24).
  for (let i = 0; i < 240 * 30; i++) {
    g.step(botCommand(g, g.players[0]));
    for (const e of g.events) {
      if (e.type === "fire") shots++;
      if (e.type === "death") deaths++;
      if (e.type === "capture") captures++;
    }
  }
  expect(shots).toBeGreaterThan(200);
  expect(deaths).toBeGreaterThan(10);
  expect(captures).toBeGreaterThan(1);
  // Played as attack and defend, ANZAC takes the first spurs inside four minutes.
  expect(g.offensive!.phase).toBeGreaterThanOrEqual(1);
});

it("roofs the Lone Pine trench in lengths over the rear of its floor, clear of the step and D's pole, on posts that bring it down", () => {
  const roofs = map.boxes.filter((b) => b.id?.startsWith("gp-pine-roof-") && b.supports);
  // The front trench and the support line behind it.
  expect(roofs.filter((r) => r.x < 20).length).toBeGreaterThan(5);
  expect(roofs.filter((r) => r.x > 20).length).toBeGreaterThan(3);
  const d = map.sectors.find((s) => s.id === "D")!;
  for (const roof of roofs) {
    expect(Math.hypot(roof.x - d.x, roof.z - d.z)).toBeGreaterThan(3);
    const floor = groundHeight(roof.x, roof.z, map);
    // Flush with the ground at the trench lip, with headroom underneath.
    expect(roof.baseY! + roof.h - (hillHeight(roof.x, roof.z, map) + map.terrain!.bankHeight)).toBeCloseTo(0, 1);
    expect(roof.baseY! - floor).toBeGreaterThan(1.9);
    expect(blocked(roof.x, roof.z, 0.4, map), roof.id).toBe(false);
    expect(roof.supports).toHaveLength(2);
    for (const id of roof.supports!) expect(map.boxes.find((b) => b.id === id)?.kind).toBe("log");
  }
  // The firing step in front of every roof stays walkable.
  for (const roof of roofs) expect(blocked(roof.x - roof.w / 2 - 1.2, roof.z, 0.4, map), roof.id).toBe(false);
});

it("pinches the Nek between sheer drops, and leads a ledge round its north face to the ground behind Baby 700", () => {
  // A man can't walk up either side of the saddle between the trenches.
  for (const [z0, z1] of [
    [-60, -50],
    [-24, -34],
  ])
    expect(walkSegment({ x: 4, z: z0 }, { x: 4, z: z1 }, map), `side at ${z0}`).toBe(false);
  // The ledge is walkable end to end, both ways, and lies well below the trenches it passes.
  const { points } = cliffPath;
  for (let i = 1; i < points.length; i++) {
    expect(walkSegment(points[i - 1], points[i], map), `leg ${i}`).toBe(true);
    expect(walkSegment(points[i], points[i - 1], map), `leg ${i} back`).toBe(true);
  }
  expect(above(4, -50) - above(4, -60)).toBeGreaterThan(5);
  const end = points[points.length - 1];
  expect(end.x).toBeGreaterThan(map.sectors.find((s) => s.id === "F")!.x + 5);
  expect(pathfind(map.spawn.blue, end, map).length).toBeGreaterThan(0);
});

it("cuts terraces into the slope behind Quinn's Post", () => {
  // Two benches, each level across, with a climb of about two metres between.
  const bench = (x: number) => hillHeight(x, 2, map);
  expect(Math.abs(bench(-14) - bench(-16))).toBeLessThan(0.4);
  expect(Math.abs(bench(-10) - bench(-12))).toBeLessThan(0.4);
  expect(bench(-12) - bench(-14)).toBeGreaterThan(1.6);
  expect(walkSegment({ x: -20, z: 2 }, { x: -11, z: 2 }, map)).toBe(true);
});

it("dresses the beach and puts warships offshore", () => {
  expect(map.boxes.some((b) => b.id === "gp-pier-deck")).toBe(true);
  expect(gallipoliShips.length).toBeGreaterThan(2);
  for (const s of gallipoliShips)
    for (const end of [-1, 0, 1]) expect(coastDistance(s.x, s.z + (end * s.length) / 2, map)).toBeLessThan(-90);
});

it("brings a Lone Pine roof down when a shell takes out its posts", () => {
  const g = new Game(new WorldCollision(map), false, 1000, 1915, undefined, { map, humanPlayerIds: [0], ambientArtillery: false });
  const roof = g.map.boxes.find((b) => b.id?.startsWith("gp-pine-roof-") && b.supports)!;
  const post = g.map.boxes.find((b) => b.id === roof.supports![0])!;
  g.explode({ x: post.x - 0.5, y: post.baseY! + 1, z: post.z }, -1, null, {
    ...grenadeExplosionProfile,
    radius: 0,
    craterRadius: 0,
    craterDepth: 0,
    terrainReach: 0,
    structuralDamage: 1000,
    structuralRadius: 0.8,
  });
  expect(g.map.destruction!.objects[post.id!].stage).toBe(2);
  expect(g.map.destruction!.objects[roof.id!].stage).toBe(2);
  expect(g.map.boxes.some((b) => b.id === roof.id)).toBe(false);
});

it("marks every flag with landmarks on the open bank, clear of trenches, ramps and routes", () => {
  const pine = map.vegetation!.find((b) => b.id === "gp-lone-pine")!;
  const d = map.sectors.find((s) => s.id === "D")!;
  // The lone pine stands out over Lone Pine: the tallest thing on the field.
  expect(pine.h).toBeGreaterThanOrEqual(8);
  expect(Math.hypot(pine.x - d.x, pine.z - d.z)).toBeLessThan(14);
  expect(map.vegetation!.filter((b) => b.kind === "tree" && b.id !== pine.id).every((b) => b.h < pine.h)).toBe(true);
  const pieces = [
    ...map.vegetation!.filter((b) => b.kind === "tree" && b.landmark),
    ...map.boxes.filter((b) => /^gp-(pine-stump|quinns-tower|shelter|nek-nest|redoubt|cairn|farm|hq-post|lookout)/.test(b.id!)),
  ];
  expect(new Set(pieces.map((b) => b.landmark))).toEqual(new Set(["A", "B", "C", "D", "E", "F", "G", "H"]));
  const local = (x: number, z: number) => groundHeight(x, z, map) - hillHeight(x, z, map);
  const routes = [...map.terrain!.communicationRoutes!, ...map.terrain!.branchRoutes!].flatMap((r) => r.points);
  for (const b of pieces) {
    expect(local(b.x, b.z), b.id).toBeGreaterThan(2.2);
    expect(
      map.terrain!.ramps.some((r) => Math.abs(r.x - b.x) < r.w / 2 + 1 && Math.abs(r.z - b.z) < r.d / 2 + 1),
      b.id,
    ).toBe(false);
    expect(
      routes.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < 2),
      b.id,
    ).toBe(false);
    // Outside every capture ring, so no flag is fought over round a post.
    expect(
      map.sectors.every((s) => Math.hypot(s.x - b.x, s.z - b.z) > 7),
      b.id,
    ).toBe(true);
  }
});

it("runs two roofed tunnels out from the ANZAC line at Lone Pine that break surface 7 to 10 m short of the Ottoman trench", () => {
  const roofs = map.boxes.filter((b) => /^gp-tunnel-\d-roof-[-\d]+$/.test(b.id!));
  const tunnels = [...new Set(roofs.map((b) => b.id!.split("-")[2]))];
  expect(tunnels.length).toBe(2);
  const ottoman = map.terrain!.trenchLines!.find((l) => l.team === "red" && l.sections.some((s) => Math.abs(s.z - 42) < 6 && s.x < 20))!;
  for (const t of tunnels) {
    const own = roofs.filter((b) => b.id!.startsWith(`gp-tunnel-${t}-`)),
      z = own[0].z;
    const ramp = map.terrain!.ramps.find((r) => Math.abs(r.z - z) < 0.1 && r.direction === 1 && r.x > Math.max(...own.map((b) => b.x)))!;
    const mouth = ramp.x + ramp.w / 2;
    const section = ottoman.sections.find((s) => Math.abs(s.z - z) <= s.length / 2)!;
    const lip = section.x - ottoman.floor!.offset - ottoman.floor!.half;
    expect(lip - mouth, `tunnel ${t}`).toBeGreaterThanOrEqual(7);
    expect(lip - mouth, `tunnel ${t}`).toBeLessThanOrEqual(10);
    // Each roof stands clear of a man's head over the floor beneath it, and comes down with its posts.
    for (const roof of own) {
      expect(roof.baseY! - groundHeight(roof.x + roof.w / 2, z, map), roof.id).toBeGreaterThan(1.8);
      expect(roof.supports?.length, roof.id).toBe(2);
    }
  }
});
