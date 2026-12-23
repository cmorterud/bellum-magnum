import { test, expect } from "vitest";
import { verdunMap, verdunOffensiveMap, verdunSites, fleuryRuins as ruins } from "./verdun-map";
import { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { pathfind } from "./navigation";
import { idle } from "./command";
import { groundHeight, hillHeight, walkSegment, blocked } from "./map";
import { buildVerdunForest, woodlandDensity, verdunFlankX, woodZone, woodClump } from "./verdun-forest";
import { artilleryExplosionProfile, grenadeExplosionProfile } from "./destruction";
import { treeHasCrown, foliageBlocks } from "./vegetation";
import { groundField, groundSurfacePixels } from "./ground-surface";
const fleuryRuins = ruins();
test("Verdun initializes French and German rosters with seven reachable flags end to end", () => {
  const g = new Game(new WorldCollision(verdunMap), true, 100, 41, undefined, { map: verdunMap, ambientArtillery: false });
  expect(g.players).toHaveLength(100);
  expect(g.players[0].faction).toBe("french");
  expect(g.players[50].faction).toBe("german");
  expect(g.sectors.map((s) => s.id)).toEqual(["A", "B", "C", "D", "E", "F", "G"]);
  expect(g.map.playArea).toEqual({ width: 304, depth: 128 });
  expect([g.map.width, g.map.depth]).toEqual([336, 160]);
  expect(g.sectors.filter((s) => s.home === "blue")).toHaveLength(3);
  expect(g.sectors.filter((s) => s.home === "red")).toHaveLength(3);
  // West to east across the whole depth (Cody, 2026-12-08: every mode uses the entire map).
  const xs = g.sectors.map((s) => s.x);
  expect(xs.every((x, i) => i === 0 || x >= xs[i - 1] - 5)).toBe(true);
  expect(Math.min(...xs)).toBeLessThan(-120);
  expect(Math.max(...xs)).toBeGreaterThan(120);
  // Every flag site of every mode stands open and is reachable from both spawns.
  for (const flag of Object.values(verdunSites)) {
    expect(blocked(flag.x, flag.z, 0.4, g.map), flag.name).toBe(false);
    for (const side of [-1, 1])
      expect(pathfind(g.map.spawn[side < 0 ? "blue" : "red"], flag, g.map).length, `${flag.name} from ${side}`).toBeGreaterThan(0);
  }
});

test("attack and defend runs west through the whole wood in four phases, to the gate of Fort Souville", () => {
  const o = verdunOffensiveMap.offensive!;
  expect(o.phases.map((p) => p.flags)).toEqual([["A", "B"], ["C", "D"], ["E", "F"], ["G"]]);
  expect(o.held).toBeUndefined();
  expect(o.even!()).toBe(verdunMap);
  const at = (id: string) => verdunOffensiveMap.sectors.find((s) => s.id === id)!;
  // Each phase lies further west than the one before, the last deep in the French rear.
  for (let i = 1; i < o.phases.length; i++)
    expect(Math.max(...o.phases[i].flags.map((f) => at(f).x))).toBeLessThan(Math.min(...o.phases[i - 1].flags.map((f) => at(f).x)));
  expect(at("G").x).toBeLessThan(-120);
  // The third is fought among the living trees.
  for (const f of o.phases[2].flags) expect(woodZone(at(f).x)).toBe("living");
  // Each side deploys behind the phase that is open, never on a flag.
  for (const phase of o.phases)
    for (const [team, spawn] of Object.entries(phase.spawn!))
      for (const f of phase.flags) expect((at(f).x - spawn!.x) * (team === "red" ? 1 : -1)).toBeLessThan(-12);
});

test("forms dense broken woods on both sides of the relay with low undergrowth and clear objectives", () => {
  const trees = verdunMap.vegetation!.filter((b) => b.kind === "tree");
  // The original field's woods plus the living Souville woods (with their
  // saplings) in the French rear and Caillette Wood in the German.
  expect(trees.length).toBeGreaterThanOrEqual(600);
  expect(trees.length).toBeLessThanOrEqual(720);
  // June 1916: most crowns between the front lines are shelled away, more
  // survive toward each side's line, and behind the lines the woods stand.
  const between = trees.filter((b) => Math.abs(b.x) < 59),
    behind = trees.filter((b) => Math.abs(b.x) >= 59);
  expect(between.filter(treeHasCrown).length / between.length).toBeLessThan(0.2);
  expect(behind.filter(treeHasCrown).length / behind.length).toBeGreaterThan(0.45);
  expect(trees.filter(treeHasCrown).length).toBeGreaterThan(70);
  // In the middle of no man's land a share of the trunks are broken off short.
  const middle = trees.filter((b) => Math.abs(b.x) < 30);
  expect(middle.filter((b) => b.treeStyle === "snapped").length / middle.length).toBeGreaterThan(0.2);
  // Pine, sparse, bare, snapped, and the whole broadleaf crowns of the living woods.
  expect(new Set(trees.map((b) => b.treeStyle)).size).toBe(5);
  for (const side of [-1, 1]) expect(trees.filter((b) => b.z * side > 28).length).toBeGreaterThan(90);
  const central = trees.filter((b) => b.id!.startsWith("verdun-wood-central"));
  expect(central.length).toBeGreaterThanOrEqual(125);
  expect(central.length).toBeLessThanOrEqual(136);
  for (let i = 0; i < 8; i++)
    expect(central.filter((b) => b.id!.startsWith(`verdun-wood-central-${i}-`)).length).toBeGreaterThanOrEqual(12);
  for (const side of [-1, 1]) {
    expect(central.some((b) => b.x * side > 0)).toBe(true);
    expect(central.some((b) => b.z * side > 0)).toBe(true);
  }
  expect(central.every((b) => Math.abs(b.x) < 33 && Math.abs(b.z) < 46)).toBe(true);
  // Fill the formerly bare bands beside C, including their outer extensions.
  for (const side of [-1, 1])
    for (const end of [-1, 1]) {
      expect(central.filter((b) => b.x * side > 0 && b.z * end > 0 && Math.abs(b.z) < 22).length).toBeGreaterThanOrEqual(10);
      expect(central.filter((b) => b.x * side > 0 && b.z * end > 26).length).toBeGreaterThanOrEqual(10);
    }
  for (const b of trees) {
    expect(woodlandDensity(verdunMap.woodland!, b.x, b.z)).toBeGreaterThan(0);
    expect(b.baseY).toBeCloseTo(groundHeight(b.x, b.z, verdunMap) - 0.025);
    for (const s of Object.values(verdunMap.spawn)) expect(Math.hypot(b.x - s.x, b.z - s.z)).toBeGreaterThanOrEqual(15);
    for (const s of verdunMap.sectors) expect(Math.hypot(b.x - s.x, b.z - s.z)).toBeGreaterThanOrEqual(5);
  }
  expect(verdunMap.vegetation!.filter((b) => b.kind === "brush").every((b) => b.h < 0.6)).toBe(true);
  expect(verdunMap.boxes.filter((b) => b.kind === "log").length).toBeGreaterThanOrEqual(10);
  // Regeneration is independent of game seed and does not mutate the map.
  const base = { ...verdunMap, boxes: verdunMap.boxes.filter((b) => !b.id?.startsWith("verdun-wood")) };
  const authored = [...verdunMap.boxes, ...verdunMap.vegetation!].filter((b) => b.id?.startsWith("verdun-wood"));
  const byId = (a: (typeof trees)[number], b: (typeof trees)[number]) => a.id!.localeCompare(b.id!);
  expect(buildVerdunForest(base).sort(byId)).toEqual(authored.sort(byId));
});

test("keeps the woodland sap trenches connected, walkable and protected, with usable exits", () => {
  const g = new Game(new WorldCollision(verdunMap), false, 100, 41, undefined, { map: verdunMap });
  for (const r of g.map.terrain!.communicationRoutes!.slice(-2)) {
    for (const p of r.points) {
      expect(groundHeight(p.x, p.z, g.map) - hillHeight(p.x, p.z, g.map)).toBeLessThan(0.1);
      expect(blocked(p.x, p.z, 0.6, g.map)).toBe(false);
    }
    for (let i = 1; i < r.points.length; i++) expect(walkSegment(r.points[i - 1], r.points[i], g.map), JSON.stringify(r)).toBe(true);
  }
  for (const ramp of g.map.terrain!.ramps.slice(-2)) {
    const a = { x: ramp.x - (ramp.direction * ramp.w) / 2, z: ramp.z };
    const b = { x: ramp.x + (ramp.direction * ramp.w) / 2, z: ramp.z };
    expect(walkSegment(a, b, g.map)).toBe(true);
    expect(walkSegment(b, a, g.map)).toBe(true);
  }
});

test("keeps broad cross-field breaks between central tree clusters instead of a continuous screen", () => {
  const g = new Game(new WorldCollision(verdunMap), false, 100, 41, undefined, { map: verdunMap });
  const bare = new WorldCollision({ ...g.map, boxes: g.map.boxes.filter((b) => !b.id?.startsWith("verdun-wood")) });
  let before = 0,
    after = 0;
  for (let z = -22; z <= 22; z += 2) {
    const a = { x: -31, y: 4.1, z },
      b = { x: 31, y: 4.1, z };
    if (bare.ray(a, b) > 0.995) {
      before++;
      if (g.collision.ray(a, b) > 0.995) after++;
    }
  }
  expect(before).toBeGreaterThan(10);
  // Denser groves add real cover, while at least two thirds of standing lines
  // and all three deliberately broad breaks remain open.
  expect(after / before).toBeGreaterThanOrEqual(2 / 3);
  for (const z of [-20, 1, 22]) {
    expect(g.collision.ray({ x: -31, y: 4.1, z }, { x: 31, y: 4.1, z })).toBe(1);
    // The center now has a sunken relay with dogleg entries (tested below).
    if (z !== 1) expect(pathfind({ x: -12, z }, { x: 12, z }, g.map).length).toBeGreaterThan(0);
  }
});

test.each(["flank", "central"])(
  "strips crowns and topples %s forest trunks into low physical timber, clearing the standing sightline",
  (area) => {
    const source = verdunMap.vegetation!.find(
      (b) => b.treeStyle === "pine" && b.id!.startsWith("verdun-wood-central") === (area === "central"),
    )!;
    expect(source).toBeDefined();
    const map = { ...verdunMap, boxes: [], vegetation: [source] };
    const g = new Game(new WorldCollision(map), false, 100, 41, undefined, { map });
    const tree = g.map.destruction!.objects[source.id!],
      base = tree.original.baseY!;
    const a = { x: source.x - 3, y: base + source.h * 0.7, z: source.z + 0.3 },
      b = { x: source.x + 3, y: a.y, z: a.z };
    expect(foliageBlocks(g.map, a, b)).toBe(true);
    const at = { x: source.x + source.w / 2 + 0.2, y: base + 0.7, z: source.z };
    g.explode(at, -1, null, { ...grenadeExplosionProfile, damage: 0, craterRadius: 0, terrainReach: 0 });
    expect(tree.stage).toBe(1);
    expect(foliageBlocks(g.map, a, b)).toBe(false);
    const rayA = { x: source.x - 2, y: base + 2.5, z: source.z },
      rayB = { x: source.x + 2, y: rayA.y, z: source.z };
    expect(g.collision.ray(rayA, rayB)).toBeLessThan(1);
    g.explode(at, -1, null, { ...artilleryExplosionProfile, damage: 0, craterRadius: 0, terrainReach: 0 });
    expect(tree.stage).toBe(2);
    expect(g.map.boxes.some((b) => b.id === source.id)).toBe(false);
    const remains = g.map.boxes.filter((b) => b.id?.endsWith(source.id!));
    expect(remains.some((b) => b.kind === "stump")).toBe(true);
    expect(remains.some((b) => b.kind === "log")).toBe(true);
    expect(remains.every((b) => b.h <= 1.15 && Number.isFinite(b.baseY))).toBe(true);
    expect(g.collision.ray(rayA, rayB)).toBe(1);
    const log = remains.find((b) => b.kind === "log")!;
    expect(blocked(log.x, log.z, 0.4, g.map)).toBe(true);
  },
);

test("bakes worn woodland paths and mottled leaf litter into the deformable ground material", { timeout: 30000 }, () => {
  expect(groundField(verdunMap, -34, 48).litter).toBeGreaterThan(0.5);
  expect(groundField(verdunMap, 0, 0).litter).toBe(0);
  for (const track of verdunMap.woodland!.tracks)
    for (const p of track.points) expect(groundField(verdunMap, p.x, p.z).wear).toBeGreaterThanOrEqual(0.35);
  const withForest = groundSurfacePixels(verdunMap, 64);
  const without = groundSurfacePixels({ ...verdunMap, terrain: { ...verdunMap.terrain! }, woodland: undefined }, 64);
  expect(withForest.diffuse).not.toEqual(without.diffuse);
  expect(withForest.gloss).not.toEqual(without.gloss);
});

test("keeps a full 100-soldier forest battle moving, fighting and capturing after destruction", () => {
  const g = new Game(new WorldCollision(verdunMap), true, 2700, 12345, undefined, { map: verdunMap, humanPlayerIds: [] });
  let shots = 0,
    lateShots = 0,
    captures = 0,
    impacts = 0;
  for (let i = 0; i < 2700; i++) {
    g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
    for (const e of g.events) {
      if (e.type === "fire") {
        shots++;
        if (i > 1800) lateShots++;
      }
      if (e.type === "capture") captures++;
      if (e.type === "artilleryImpact") impacts++;
    }
  }
  expect(g.phase).toBe("ended");
  expect(g.players).toHaveLength(100);
  expect(g.players.every((p) => Number.isFinite(p.x + p.y + p.z + p.hp))).toBe(true);
  // Squad bots fight from cover with far fewer close scrums than the
  // individual bots this floor was first set for (docs/archive/AI_PROPOSAL.md).
  expect(shots).toBeGreaterThan(200);
  expect(lateShots).toBeGreaterThan(50);
  expect(captures).toBeGreaterThan(0);
  expect(impacts).toBeGreaterThan(0);
  expect(Object.values(g.map.destruction!.objects).some((o) => o.id.startsWith("verdun-wood") && o.stage === 2)).toBe(true);
}, 30000);
test("rear ramps are walkable and trench floors protect below the banks", () => {
  const t = verdunMap.terrain!;
  expect(t.shelterBays).toHaveLength(8);
  expect(t.communicationRoutes!.length).toBeGreaterThan(6);
  expect(groundHeight(verdunFlankX(51), 0, verdunMap)).toBeLessThan(0.1);
  expect(groundHeight(verdunFlankX(48), 15, verdunMap)).toBeGreaterThan(2);
  expect(walkSegment({ x: verdunFlankX(60), z: 0 }, { x: verdunFlankX(51), z: 0 }, verdunMap)).toBe(true);
});

test("holds the French side with separate posts at different depths, never a line", () => {
  const t = verdunMap.terrain!,
    blue = t.trenchLines!.filter((l) => l.team === "blue"),
    posts = blue.flatMap((l) => l.sections);
  expect(posts).toHaveLength(5);
  const xs = posts.map((p) => p.x).sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(4);
  // Open ground between any two posts of a kind, wide enough for a squad to go through.
  for (const line of blue) {
    const by = [...line.sections].sort((a, b) => a.z - b.z);
    for (let i = 1; i < by.length; i++) expect(by[i].z - by[i].length / 2 - (by[i - 1].z + by[i - 1].length / 2)).toBeGreaterThan(14);
  }
  for (const p of posts) {
    expect(groundHeight(p.x, p.z, verdunMap) - hillHeight(p.x, p.z, verdunMap)).toBeLessThan(0.1);
    // Out behind to the French spawn, and out in front to the enemy.
    for (const team of ["blue", "red"] as const) {
      expect(pathfind(p, verdunMap.spawn[team], verdunMap).length, `${p.x},${p.z}`).toBeGreaterThan(0);
      expect(pathfind(verdunMap.spawn[team], p, verdunMap).length, `${p.x},${p.z}`).toBeGreaterThan(0);
    }
  }
}, 30000);

test("lays Fleury out as a rubble field of low wall stumps around its flag", () => {
  const flag = verdunSites.fleury;
  expect(fleuryRuins.length).toBeGreaterThanOrEqual(40);
  expect(fleuryRuins.filter((b) => b.kind === "rubble").length).toBeGreaterThanOrEqual(5);
  expect(fleuryRuins.filter((b) => b.id!.includes("well"))).toHaveLength(4);
  const trees = verdunMap.vegetation!.filter((b) => b.kind === "tree"),
    t = verdunMap.terrain!;
  for (const b of fleuryRuins) {
    // Knee-high: low enough to vault, high enough to crouch behind.
    expect(b.h).toBeLessThanOrEqual(0.95);
    expect(Math.hypot(b.x - flag.x, b.z - flag.z)).toBeGreaterThanOrEqual(8);
    expect(Number.isFinite(b.baseY)).toBe(true);
    for (const tr of trees) expect(Math.abs(tr.x - b.x) >= (tr.w + b.w) / 2 || Math.abs(tr.z - b.z) >= (tr.d + b.d) / 2).toBe(true);
    for (const q of [...t.rectangles, ...t.ramps])
      expect(Math.abs(q.x - b.x) >= (q.w + b.w) / 2 + 2 || Math.abs(q.z - b.z) >= (q.d + b.d) / 2 + 2).toBe(true);
  }
  for (const side of [-1, 1]) expect(pathfind(verdunMap.spawn[side < 0 ? "blue" : "red"], flag, verdunMap).length).toBeGreaterThan(0);
  // From every side, the walk into the flag ring finds a way through the ruins.
  for (let a = 0; a < 8; a++) {
    const from = { x: flag.x + Math.cos((a * Math.PI) / 4) * 22, z: flag.z + Math.sin((a * Math.PI) / 4) * 22 };
    if (blocked(from.x, from.z, 0.4, verdunMap)) continue;
    expect(pathfind(from, flag, verdunMap).length, `from ${a}`).toBeGreaterThan(0);
  }
});

test("walks from a living wood in the French rear to stakes between the lines", () => {
  const trees = verdunMap.vegetation!.filter((b) => b.kind === "tree");
  const share = (zone: string) => {
    const z = trees.filter((b) => woodZone(b.x) === zone);
    return { n: z.length, crowned: z.filter(treeHasCrown).length / z.length };
  };
  const living = share("living"),
    dead = share("dead"),
    german = share("german");
  // Every tree in the Souville woods keeps its crown; between the lines few do.
  expect(living.crowned).toBe(1);
  expect(living.n).toBeGreaterThan(220);
  expect(dead.crowned).toBeLessThan(0.2);
  // Caillette Wood is torn but standing: some crowns, many dead trunks.
  expect(german.crowned).toBeGreaterThan(0.3);
  expect(german.crowned).toBeLessThan(0.75);
  // Saplings grow only under the living canopy, and the woods stand in stands and glades.
  const saplings = trees.filter((b) => b.id!.includes("sapling"));
  expect(saplings.length).toBeGreaterThanOrEqual(50);
  for (const b of saplings) {
    expect(woodZone(b.x)).toBe("living");
    expect(b.h).toBeLessThan(4.5);
  }
  const living2 = trees.filter((b) => woodZone(b.x) === "living" && !b.id!.includes("sapling"));
  const thick = living2.filter((b) => woodClump(b.x, b.z) > 0.7).length,
    glade = living2.filter((b) => woodClump(b.x, b.z) < 0.35).length;
  expect(thick).toBeGreaterThan(glade);
  // Undergrowth is thickest under the living canopy.
  const brush = verdunMap.vegetation!.filter((b) => b.kind === "brush");
  expect(brush.filter((b) => woodZone(b.x) === "living").length).toBeGreaterThan(30);
});
