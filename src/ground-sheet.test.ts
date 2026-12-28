import "./physics-ready.fixture";
import { Entity, Quat, Vec3 } from "playcanvas";
import { expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { groundCuts, groundMap, GroundShaper, type GroundEdit } from "./ground-work";
import { groundSheet, groundSheetSide } from "./ground-sheet";
import { groundHeight } from "./map";
import { TerrainPhysics } from "./physics";
import { RagdollPhysics } from "./ragdoll";
import { terrainGeometry, terrainPatchKeys } from "./terrain-geometry";

const verdun = battlefields.find((m) => m.id === "verdun")!;
const soil = "#5a4a3a" as never;
const fall = (ground: TerrainPhysics, x: number, z: number) => 30 - 60 * ground.ray({ x, y: 30, z }, { x, y: -30, z });
// Off the grid and off every diagonal.
const places = Array.from({ length: 40 }, (_, i) => [((i * 37) % 79) / 10 + 0.043, ((i * 53) % 77) / 10 + 0.017]);
const keys = terrainPatchKeys(verdun);
const open = keys.filter((key) => groundSheet(verdun, key, terrainGeometry(verdun, key).positions));

it("most of a battlefield is a sheet, and is as solid as its triangles", () => {
  expect(open.length).toBeGreaterThan(keys.length * 0.8);
  const sheets = new TerrainPhysics(),
    triangles = new TerrainPhysics();
  for (const key of open.filter((_, i) => i % 40 === 0)) {
    const data = terrainGeometry(verdun, key),
      [px, pz] = key.split(",").map((n) => Number(n) * 8);
    sheets.setHeights(key, groundSheet(verdun, key, data.positions)!, new Entity());
    triangles.setPatch(key, data, new Entity());
    for (const [x, z] of places) {
      expect(fall(sheets, px + x, pz + z)).toBeCloseTo(fall(triangles, px + x, pz + z), 2);
      expect(fall(sheets, px + x, pz + z)).toBeCloseTo(groundHeight(px + x, pz + z, verdun), 2);
    }
  }
  sheets.destroy();
  triangles.destroy();
});

it("has none where a trench wall drops", () => {
  expect(open.length).toBeLessThan(keys.length);
});

it("a shell writes new heights in place, and a deep one gets a new shape", () => {
  const shaper = new GroundShaper(groundMap(verdun, soil), groundCuts(verdun)),
    ground = new TerrainPhysics(),
    key = open.find((k) => !k.includes("-") && Number(k.split(",")[0]) > 2)!,
    [px, pz] = key.split(",").map((n) => Number(n) * 8),
    [x, z] = [px + 4.043, pz + 4.017],
    // Everything within 1.5 m of the middle, this deep.
    dig = (depth: number): GroundEdit => {
      const terrain = [];
      for (let ix = -6; ix <= 6; ix++)
        for (let iz = -6; iz <= 6; iz++) terrain.push({ key: `${px * 4 + 16 + ix},${pz * 4 + 16 + iz}`, depth });
      return { terrain, patches: [key] } as unknown as GroundEdit;
    };
  ground.setHeights(key, shaper.shape(key).heights!, new Entity());
  const before = fall(ground, x, z),
    body = () => (ground as unknown as { patches: Map<string, { body: object }> }).patches.get(key)!.body,
    first = body();
  shaper.change(dig(0.5));
  ground.setHeights(key, shaper.shape(key).heights!, new Entity());
  expect(fall(ground, x, z)).toBeCloseTo(before - 0.5, 2);
  expect(body()).toBe(first);
  // Out of the room the shape was given, and as triangles after that.
  const deep = new Float32Array(groundSheetSide ** 2).fill(before - 6);
  ground.setHeights(key, deep, new Entity());
  expect(body()).not.toBe(first);
  expect(fall(ground, x, z)).toBeCloseTo(before - 6, 2);
  ground.setPatch(key, terrainGeometry(verdun, key), new Entity());
  expect(fall(ground, x, z)).toBeCloseTo(before, 2);
  expect(ground.triangles).toBeGreaterThan(0);
  ground.setHeights(key, deep, new Entity());
  expect(ground.triangles).toBe(0);
  ground.destroy();
});

it("a falling body comes to rest on a sheet where it does on triangles", () => {
  // The flattest there is: a ball rolls on any slope.
  const steepness = (key: string) => {
      const heights = groundSheet(verdun, key, terrainGeometry(verdun, key).positions)!;
      return Math.max(...heights) - Math.min(...heights);
    },
    key = open.reduce((a, b) => (steepness(b) < steepness(a) ? b : a)),
    data = terrainGeometry(verdun, key),
    [x, z] = key.split(",").map((n) => Number(n) * 8 + 4),
    from = groundHeight(x, z, verdun) + 1;
  const lands = (lay: (ground: TerrainPhysics) => void) => {
    const ground = new TerrainPhysics();
    lay(ground);
    const bodies = new RagdollPhysics(ground.world, verdun),
      ball = { mass: 5, shape: "sphere", size: new Vec3(0.13, 0.13, 0.13), position: new Vec3(x, from, z), rotation: new Quat() } as const,
      doll = bodies.create([{ name: "torso", ...ball }], new Vec3());
    for (let i = 0; i < 600 && !doll.frozen; i++) bodies.step(1 / 60);
    expect(doll.frozen).toBe(true);
    const at = doll.positions[0].clone();
    bodies.destroy();
    ground.destroy();
    return at;
  };
  const sheet = lands((ground) => ground.setHeights(key, groundSheet(verdun, key, data.positions)!, new Entity())),
    triangles = lands((ground) => ground.setPatch(key, data, new Entity()));
  expect(sheet.y).toBeGreaterThan(from - 1.1);
  expect(sheet.distance(triangles)).toBeLessThan(0.1);
});
