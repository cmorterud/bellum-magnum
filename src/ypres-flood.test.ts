import { expect, test, vi } from "vitest";
import * as pc from "playcanvas";
import { WorldCollision } from "./collision-world";
import { artilleryExplosionProfile, runtimeMap } from "./destruction";
import { openMineTile } from "./ground-tiles";
import { buildFlood, floodSheet, followFlood } from "./flood-render";
import { groundHeight, type MapDefinition } from "./map";
import { mineReach, mineRim, mineTiles } from "./mine-shape";
import { floodBanks, floodDepth, floodSurface, mineBlown, trackDistance } from "./standing-water";
import { RainView } from "./rain-view";
import { Renderer } from "./rendering";
import { Game } from "./simulation";
import { trenchMap, ypresMap } from "./ypres-map";
import { pondHolds, rainPace, weatherRules, type RainPond } from "./weather";
import { hanebeekRules } from "./ypres-flood";

// The stream as it lies on the bent front (src/ypres-bend.ts).
const hanebeek = trenchMap.flood!;
const depthAt = (x: number, z: number) => floodDepth(x, z, trenchMap);

test("the Hanebeek lies right across no man's land, and nobody is out of his depth in it", () => {
  let wet = 0,
    cells = 0;
  for (let z = -78; z <= 78; z++) {
    const { west, east } = floodBanks(hanebeek, z);
    // Narrowest round the noses.
    expect(east - west).toBeGreaterThan(15);
    expect(east - west).toBeLessThan(35);
    // Every way over but a track, a mud bar or the culvert has water in it.
    let row = 0;
    for (let x = Math.ceil(west); x < east; x++) {
      const depth = depthAt(x, z);
      expect(depth).toBeLessThanOrEqual(hanebeekRules.deepest + 0.05);
      cells++;
      if (depth > 0.04) row++;
    }
    wet += row;
  }
  expect(wet / cells).toBeGreaterThan(0.6);
  // The lines either side are dry.
  for (let z = -76; z <= 76; z += 2) for (const x of [-34, 34]) expect(depthAt(x, z)).toBe(0);
});

test("four tracks carry a man over dry and quick; off them he wades", () => {
  expect(hanebeek.tracks).toHaveLength(4);
  for (const points of hanebeek.tracks)
    for (let i = 1; i < points.length; i++)
      for (let t = 0; t <= 1; t += 0.05) {
        const p = {
          x: points[i - 1].x + (points[i].x - points[i - 1].x) * t,
          z: points[i - 1].z + (points[i].z - points[i - 1].z) * t,
        };
        expect(groundHeight(p.x, p.z, trenchMap)).toBeGreaterThan(hanebeek.level);
        expect(rainPace(p, trenchMap, 1)).toBe(1);
      }
  let slowest = 1;
  for (let x = -4; x < 8; x++) if (trackDistance(hanebeek, x, 10) > 3) slowest = Math.min(slowest, rainPace({ x, z: 10 }, trenchMap, 1));
  expect(slowest).toBeLessThan(weatherRules.mudPace - 0.2);
});

test("the mine throws up dry ground in the flood, and its lip keeps the bowl dry", () => {
  const map = runtimeMap(ypresMap),
    mine = map.mine!;
  expect(mineBlown(map)).toBe(false);
  const wetWithin = (reach: number) => {
    let n = 0;
    for (let x = mine.x - reach; x <= mine.x + reach; x++)
      for (let z = mine.z - reach; z <= mine.z + reach; z++)
        if (Math.hypot(x - mine.x, z - mine.z) < reach && floodDepth(x, z, map) > 0) n++;
    return n;
  };
  const before = wetWithin(mineReach(map)),
    whole = floodSheet(map).indices.length;
  mineTiles(map, mine).forEach((tile, i) => openMineTile(map, tile, { x: mine.x, y: 0, z: mine.z }, i === 0));
  expect(mineBlown(map)).toBe(true);
  expect(before).toBeGreaterThan(80);
  expect(wetWithin(mineRim(map))).toBe(0);
  expect(wetWithin(mineReach(map))).toBeLessThan(before / 2);
  expect(floodSheet(map).indices.length).toBeLessThan(whole);
});

test("the sheet drawn is the water waded", () => {
  const { positions, indices } = floodSheet(trenchMap);
  expect(indices.length / 3).toBeLessThan(9000);
  for (let i = 0; i < positions.length; i += 3)
    expect(positions[i + 1]).toBeCloseTo(floodSurface(positions[i], positions[i + 2], trenchMap) ?? 0, 5);
});

// Cody, 2026-12-28: "sideways puddles". The sheet sloped away past the banks,
// and showed as a tilted slab wherever a hole was dug there.
const openMine = (map: MapDefinition) =>
  mineTiles(map, map.mine!).forEach((tile, i) => openMineTile(map, tile, { ...map.mine!, y: 0 }, i === 0));
// The open sides of the sheet: where it stops, there must be ground over it.
function bareEdges(map: MapDefinition) {
  const { positions, indices } = floodSheet(map),
    sides = new Map<string, [number, number]>();
  for (let i = 0; i < indices.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = indices[i + k],
        b = indices[i + ((k + 1) % 3)],
        key = `${Math.min(a, b)},${Math.max(a, b)}`;
      if (!sides.delete(key)) sides.set(key, [a, b]);
    }
  const bare: string[] = [];
  for (const [a, b] of sides.values())
    for (const t of [0, 0.25, 0.5, 0.75]) {
      const at = (i: number) => positions[a * 3 + i] + (positions[b * 3 + i] - positions[a * 3 + i]) * t;
      // The sheet's two ends lie on the map's own edge.
      if (Math.abs(at(2)) < map.depth / 2 - 2 && groundHeight(at(0), at(2), map) < at(1))
        bare.push(`${at(0).toFixed(1)}, ${at(2).toFixed(1)}`);
    }
  return bare;
}

test("the sheet is level, and no shelling leaves its edge hanging over a hole", () => {
  const { positions, indices } = floodSheet(trenchMap);
  for (const i of indices) expect(positions[i * 3 + 1]).toBe(hanebeek.level);
  const source = { ...ypresMap },
    g = new Game(new WorldCollision(source), false, 1200, 12345, undefined, { map: source, ambientArtillery: false }),
    { map } = g;
  expect(bareEdges(map)).toEqual([]);
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const shell = (x: number, z: number) => g.explode({ x, y: groundHeight(x, z, map) + 0.15, z }, -1, null, artilleryExplosionProfile);
  const alongTheBanks = () => {
    for (let n = 0; n < 60; n++) {
      const z = -85 + random() * 170,
        { west, east } = floodBanks(hanebeek, z);
      shell((n % 2 ? west : east) + (random() - 0.5) * 4, z);
    }
  };
  alongTheBanks();
  expect(bareEdges(map)).toEqual([]);
  openMine(map);
  expect(bareEdges(map)).toEqual([]);
  // And all round the lip of the mine's crater, twice over.
  for (let n = 0; n < 60; n++) {
    const a = (n / 30) * Math.PI * 2,
      r = mineRim(map) + random() * 2;
    shell(map.mine!.x + Math.cos(a) * r, map.mine!.z + Math.sin(a) * r);
  }
  alongTheBanks();
  expect(bareEdges(map)).toEqual([]);
}, 60_000);

// The scenery is built on the page's copy of the map; a match then brings its own, and that is the one that gets shelled.
test("water drawn before the match follows the ground of the match's own copy of the map", () => {
  const root = new pc.Entity("map"),
    app = { root, graphicsDevice: new pc.NullGraphicsDevice() } as unknown as pc.AppBase,
    r: Renderer = Object.create(Renderer.prototype);
  Object.assign(r, { app, map: runtimeMap(ypresMap), mapRoot: root, materials: new Map([["flood water", new pc.StandardMaterial()]]) });
  const laid = vi.spyOn(pc.Entity.prototype, "addComponent").mockReturnValue(null);
  buildFlood(r);
  const sheet = (laid.mock.calls[0][1] as { meshInstances: pc.MeshInstance[] }).meshInstances[0].mesh;
  const rain = (r.rainView = new RainView(app, root, r.map, "low"));
  laid.mockRestore();
  const triangles = () => sheet!.primitive[0].count,
    whole = triangles(),
    map = runtimeMap(ypresMap);
  r.setMap(map);
  followFlood(r);
  expect(triangles()).toBe(whole);
  openMine(map);
  followFlood(r);
  expect(triangles()).toBe(floodSheet(map).indices.length);
  expect(triangles()).toBeLessThan(whole);
  // The old shell holes' ponds where the mine went up are drained or measured again.
  const eye = new pc.Vec3(map.mine!.x, 3, map.mine!.z);
  for (let i = 0; i < 400; i++) rain.draw(eye, pc.Vec3.RIGHT, pc.Vec3.UP, i / 60, 1, 0, 1 / 60);
  const ponds = (rain as unknown as { old: (RainPond & { gone?: boolean })[] }).old,
    near = ponds.filter((p) => Math.hypot(p.x - eye.x, p.z - eye.z) < mineReach(map));
  expect(near.length).toBeGreaterThan(0);
  for (const p of near) expect(p.gone || pondHolds(p, map)).toBe(true);
});
