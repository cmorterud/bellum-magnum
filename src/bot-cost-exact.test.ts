// The shortcuts that make bots cheap (plain ground cells, terrain ceilings,
// packed cover, the short sight line march, the spawn check) must answer
// exactly what the plain functions they stand in for answer, on every
// battlefield, before and after shelling.
import { describe, expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { artilleryExplosionProfile, runtimeMap } from "./destruction";
import { length2, type V3 } from "./engine/vec";
import {
  baseGroundHeight,
  blocked,
  bodyBlocked,
  groundHeight,
  plainGround,
  raisedGround,
  supportHeight,
  walkSegment,
  type MapDefinition,
} from "./map";
import { Game } from "./simulation";
import { ceilingAt, terrainCeilings } from "./terrain-ray-bounds";

function sequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
// Half anywhere on the map, half on or beside the quarter-metre lines, where cells meet.
function points(map: MapDefinition, count: number, seed: number) {
  const random = sequence(seed);
  return Array.from({ length: count }, (_, i) => {
    let x = (random() - 0.5) * (map.width + 2),
      z = (random() - 0.5) * (map.depth + 2);
    if (i % 2) {
      x = Math.round(x * 4) / 4 + ((i >> 1) % 3 ? 0 : 1e-7);
      z = Math.round(z * 4) / 4 - ((i >> 1) % 5 ? 0 : 1e-7);
    }
    return { x, z };
  });
}
function plainHeights(map: MapDefinition, seed: number) {
  const at = points(map, 6000, seed),
    quick = at.map((p) => baseGroundHeight(p.x, p.z, map));
  plainGround.on = false;
  try {
    const wrong = at.filter((p, i) => !Object.is(quick[i] + 0, baseGroundHeight(p.x, p.z, map) + 0));
    expect(wrong).toEqual([]);
  } finally {
    plainGround.on = true;
  }
}
function underCeilings(map: MapDefinition, seed: number) {
  const ceilings = terrainCeilings(map);
  if (!ceilings) return;
  expect(
    points(map, 6000, seed).filter((p) => groundHeight(p.x, p.z, map) > ceilingAt(ceilings, p.x, p.z) && !raisedGround(p.x, p.z, map)),
  ).toEqual([]);
}
// walkSegment's samples, spelled with the functions it writes out. The bank
// rule it applies afterwards can only refuse more, so that is left out.
function samplesPass(a: V3, b: V3, map: MapDefinition) {
  const n = Math.max(1, Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.25));
  let height = map.buildings ? a.y : groundHeight(a.x, a.z, map);
  for (let i = 0; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n,
      z = a.z + ((b.z - a.z) * i) / n,
      next = supportHeight(x, z, map, height + 0.23, map.buildings ? 0.45 : 0);
    if ((map.buildings ? bodyBlocked(x, z, next, 0.6, map) : blocked(x, z, 0.6, map)) || Math.abs(next - height) > 0.23) return false;
    height = next;
  }
  return !map.buildings || Math.abs(height - b.y) < 0.23;
}
function walks(map: MapDefinition, seed: number) {
  const random = sequence(seed);
  let passed = 0;
  for (const p of points(map, 1500, seed)) {
    const a = { ...p, y: groundHeight(p.x, p.z, map) },
      x = p.x + (random() - 0.5) * 7,
      z = p.z + (random() - 0.5) * 7,
      b = { x, z, y: groundHeight(x, z, map) },
      walked = walkSegment(a, b, map);
    if (walked) passed++;
    const expected = samplesPass(a, b, map);
    if (map.terrain?.banks) expect(!walked || expected).toBe(true);
    else expect(walked).toBe(expected);
  }
  expect(passed).toBeGreaterThan(0);
}
// The ray as it was first written: every box, and every 20 cm of ground.
function plainRay(a: V3, b: V3, map: MapDefinition) {
  const flat = new WorldCollision({ ...map, terrain: undefined, sky: { floor: -1000, fallLimit: -1000 } as MapDefinition["sky"] });
  const nearest = Math.min(1, flat.ray(a, b)),
    n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * 5));
  const hit = (t: number) => {
    const x = a.x + (b.x - a.x) * t,
      y = a.y + (b.y - a.y) * t,
      z = a.z + (b.z - a.z) * t;
    return y < groundHeight(x, z, map) || (y < 4 && (Math.abs(x) > map.width / 2 - 0.5 || Math.abs(z) > map.depth / 2 - 0.5));
  };
  for (let i = 1; i <= n; i++)
    if (hit(i / n)) {
      let low = (i - 1) / n,
        high = i / n;
      for (let j = 0; j < 12; j++) {
        const middle = (low + high) / 2;
        if (hit(middle)) high = middle;
        else low = middle;
      }
      return Math.min(nearest, high);
    }
  return nearest;
}
function rays(map: MapDefinition, seed: number) {
  const world = new WorldCollision(map),
    random = sequence(seed);
  // Low over earth that slumped into a trench, as well as anywhere.
  const heaped = Object.entries(map.destruction?.cuts ?? {})
    .filter(([, depth]) => depth < -0.2)
    .slice(0, 400)
    .map(([key]) => ({ x: Number(key.split(",")[0]) / 4 + 0.1, z: Number(key.split(",")[1]) / 4 + 0.1 }));
  for (const p of heaped) {
    const y = groundHeight(p.x, p.z, map),
      a = { x: p.x - 2, z: p.z - 1, y: y + 0.9 },
      b = { x: p.x + 0.4, z: p.z + 0.2, y: y - 0.1 };
    expect(world.ray(a, b)).toBe(plainRay(a, b, map));
  }
  for (const p of points(map, 160, seed)) {
    const a = { ...p, y: groundHeight(p.x, p.z, map) + random() * 1.8 },
      x = p.x + (random() - 0.5) * 90,
      z = p.z + (random() - 0.5) * 90,
      b = { x, z, y: groundHeight(x, z, map) + random() * 1.8 };
    expect(world.ray(a, b)).toBe(plainRay(a, b, map));
  }
}

it("measures lengths as Math.hypot does, to the last bit", () => {
  const random = sequence(11);
  let wrong = 0;
  for (let i = 0; i < 200000; i++) {
    const size = [1e-3, 1, 200, 1e5][i % 4],
      x = (random() - 0.5) * size,
      y = (random() - 0.5) * (i % 8 < 4 ? size : 300);
    if (length2(x, y) !== Math.hypot(x, y)) wrong++;
  }
  expect(wrong).toBe(0);
  for (const [x, y] of [
    [0, 0],
    [-0, 0],
    [3, -4],
    [NaN, 1],
    [Infinity, NaN],
    [1e-320, 1e-320],
  ])
    expect(length2(x, y)).toBe(Math.hypot(x, y));
});

let slumps = 0;
describe.each(battlefields.map((map) => [map.id, map] as const))("%s", (_id, authored) => {
  it("answers as the plain functions do, before and after shelling", () => {
    const fresh = runtimeMap(authored);
    plainHeights(authored, 1);
    plainHeights(fresh, 2);
    underCeilings(fresh, 3);
    walks(fresh, 4);
    rays(fresh, 5);
    const game = new Game(new WorldCollision(authored), true, 9000, 7, undefined, { map: authored, teamSize: 4, humanPlayerIds: [] });
    const random = sequence(6);
    // Round the flags, and beside trench walls, whose banks slump inward and raise the floor.
    const trenches = game.map.terrain?.trenchLines?.flatMap((line) => line.sections) ?? [];
    for (let i = 0; i < 24; i++) {
      const s = i % 2 && trenches.length ? trenches[(i * 7) % trenches.length] : game.map.sectors[i % game.map.sectors.length],
        reach = i % 2 ? 6 : 24,
        x = s.x + (random() - 0.5) * reach,
        z = s.z + (random() - 0.5) * reach;
      game.explode({ x, z, y: groundHeight(x, z, game.map) + 0.1 }, -1, null, artilleryExplosionProfile);
    }
    // A slump comes with the settling, a tick later.
    for (let i = 0; i < 3; i++) game.step(idle());
    plainHeights(game.map, 7);
    slumps += Object.values(game.map.destruction!.cuts).filter((depth) => depth < 0).length;
    underCeilings(game.map, 8);
    walks(game.map, 9);
    rays(game.map, 10);
  });
});
it("shelled some banks into their trenches", () => {
  expect(slumps).toBeGreaterThan(0);
});
