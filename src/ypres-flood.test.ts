import { expect, test } from "vitest";
import { runtimeMap } from "./destruction";
import { openMineTile } from "./ground-tiles";
import { floodSheet } from "./flood-render";
import { groundHeight } from "./map";
import { mineReach, mineRim, mineTiles } from "./mine-shape";
import { floodBanks, floodDepth, floodSurface, mineBlown, trackDistance } from "./standing-water";
import { trenchMap, ypresMap } from "./trench-map";
import { rainPace, weatherRules } from "./weather";
import { hanebeek, hanebeekRules } from "./ypres-flood";

const depthAt = (x: number, z: number) => floodDepth(x, z, trenchMap);

test("the Hanebeek lies right across no man's land, and nobody is out of his depth in it", () => {
  let wet = 0,
    cells = 0;
  for (let z = -78; z <= 78; z++) {
    const { west, east } = floodBanks(hanebeek, z);
    expect(east - west).toBeGreaterThan(19);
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
