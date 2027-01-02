import { test, expect } from "vitest";
import { verdunMap, verdunSites } from "./verdun-map";
import { hillHeight, groundHeight } from "./map";
import { pathfind } from "./navigation";
import { verdunRelief, verdunCorduroy, polylineDistance } from "./verdun-relief";
import { worldTrackBoxes } from "./ypres-dressing";

const hill = (x: number, z: number) => hillHeight(x, z, verdunMap);

test("raises Fleury and Fort Souville on ridges above the ground the Germans come over", () => {
  expect(hill(verdunSites.souville.x, verdunSites.souville.z)).toBeGreaterThan(2.5);
  expect(hill(verdunSites.fleury.x, verdunSites.fleury.z)).toBeGreaterThan(1.5);
  expect(hill(verdunSites.hardaumont.x, verdunSites.hardaumont.z)).toBeGreaterThan(1.2);
  // The open centre the relay overlooks keeps its sightlines.
  for (let x = -30; x <= 30; x += 5) for (const z of [-10, 0, 10]) expect(Math.abs(hill(x, z))).toBeLessThan(0.3);
  // Level with the dead zone at the map's edge, so the backdrop meets it.
  for (let z = -80; z <= 80; z += 10) for (const x of [-168, 168]) expect(Math.abs(hill(x, z))).toBeLessThan(0.05);
  for (let x = -168; x <= 168; x += 12) for (const z of [-80, 80]) expect(Math.abs(hill(x, z))).toBeLessThan(0.05);
});

test.each(["ravine", "southRavine"] as const)(
  "cuts the %s deep enough to hide in, clear of every flag, and walkable end to end",
  (name) => {
    const { points, depth } = verdunRelief[name];
    // Deep along its middle, a man's height below the ground either side.
    for (const p of points.slice(1, -1)) {
      expect(hill(p.x, p.z)).toBeLessThan(-depth * 0.7);
      expect(Math.max(hill(p.x, p.z + 18), hill(p.x, p.z - 18)) - hill(p.x, p.z)).toBeGreaterThan(1.6);
    }
    // One runs from the German rear past the Poudrière, the other round Fleury, and both
    // on to the last French flags, which else are only come at from the front.
    expect(points[0].x).toBeGreaterThan(name === "ravine" ? 110 : 40);
    expect(points.at(-1)!.x).toBeLessThan(-100);
    // No flag stands in its bed.
    for (const s of Object.values(verdunSites)) expect(polylineDistance(points, s).distance, s.name).toBeGreaterThan(5);
    // The ground never climbs steeper than about 1 in 2.5 anywhere on the map.
    let steepest = 0;
    for (let x = -150; x <= 150; x += 1)
      for (let z = -62; z <= 62; z += 1)
        steepest = Math.max(steepest, Math.abs(hill(x + 1, z) - hill(x, z)), Math.abs(hill(x, z + 1) - hill(x, z)));
    expect(steepest).toBeLessThan(0.4);
    // A soldier walks the floor from one end to the other and back.
    expect(pathfind(points[1], points.at(-1)!, verdunMap).length).toBeGreaterThan(0);
    expect(pathfind(points.at(-1)!, points[1], verdunMap).length).toBeGreaterThan(0);
  },
  60000,
);

test("lays corduroy roads through each side's rear woods, bedded on the ground", () => {
  const roads = verdunCorduroy(verdunMap);
  expect(roads.filter((s) => s.x < 0).length).toBeGreaterThan(14);
  expect(roads.filter((s) => s.x > 0).length).toBeGreaterThan(14);
  for (const s of roads)
    for (const b of worldTrackBoxes(s)) {
      const top = b.y + b.h,
        ground = groundHeight(b.x, b.z, verdunMap);
      expect(top - ground, `${b.x},${b.z}`).toBeGreaterThan(-0.1);
      expect(top - ground, `${b.x},${b.z}`).toBeLessThan(0.3);
    }
  // The woods keep the roads open.
  const trees = verdunMap.vegetation!.filter((b) => b.kind === "tree");
  for (const route of verdunRelief.corduroy)
    for (const t of trees) expect(polylineDistance(route, t).distance).toBeGreaterThan(verdunRelief.corduroyWidth / 2);
});
