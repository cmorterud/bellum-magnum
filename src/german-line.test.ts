import { expect, it } from "vitest";
import { classicTrenchMap } from "./classic-trench-map";
import { clearOfMebus, feldbahnWagons, germanConcrete, germanLineBoxes, mebuSites, stollenSites } from "./german-line";
import { dist, groundHeight } from "./map";
import { nightRaidMap } from "./night-map";
import { springOffensiveMap } from "./spring-offensive-map";
import { paradosBags, revetmentStyle } from "./trench-dressing";
import { revetmentMaps, revetmentSize } from "./revetment-surfaces";
import { trenchMap } from "./trench-map";
import { verdunMap } from "./verdun-map";

it("dresses only the German side of Ypres in concrete", () => {
  expect(germanConcrete(trenchMap)).toBe(true);
  expect(germanConcrete(nightRaidMap)).toBe(true);
  for (const map of [classicTrenchMap, verdunMap, springOffensiveMap]) expect(germanLineBoxes(map)).toEqual([]);
  // Every pillbox and dugout mouth is in a German trench.
  for (const { s } of [...mebuSites(trenchMap), ...stollenSites(trenchMap)]) expect(s.team).toBe("red");
  expect(mebuSites(trenchMap).length).toBeGreaterThanOrEqual(4);
  expect(stollenSites(trenchMap).length).toBeGreaterThanOrEqual(8);
});

it("keeps the pillboxes in the back wall, clear of the firing steps and the flags' strongpoints", () => {
  const posts = trenchMap.terrain!.firingPositions!;
  for (const { s, z } of mebuSites(trenchMap)) {
    const wall = { x: s.floorX + s.rear * s.half, z };
    // The firing step is on the parapet side, the far side of the floor.
    expect(posts.filter((p) => p.team === "red").every((p) => Math.abs(p.x - wall.x) > 3 || Math.abs(p.z - z) > 2)).toBe(true);
    for (const l of trenchMap.landmarks ?? []) expect(dist(l, wall)).toBeGreaterThanOrEqual(9);
  }
  // Parados sandbags give way to each pillbox's roof.
  const keep = clearOfMebus(trenchMap);
  expect(paradosBags(trenchMap).filter((b) => !keep(b)).length).toBeGreaterThan(0);
});

it("lines German walls on Ypres with concrete slabs between timber, and leaves other German lines alone", () => {
  const ypres = Array.from({ length: 8 }, (_, i) => revetmentStyle(i, 50, "british", true));
  expect(ypres).toContain("concrete");
  expect(ypres).toContain("timber");
  for (let i = 0; i < 8; i++) {
    expect(revetmentStyle(i, 50)).not.toBe("concrete");
    expect(revetmentStyle(i, -50, "british", true)).not.toBe("concrete");
  }
  expect(revetmentMaps("concrete").diffuse).toHaveLength(revetmentSize.width * revetmentSize.height * 4);
});

it("parks the field railway's wagons on open ground behind the German line, clear of flags and spawns", () => {
  const wagons = trenchMap.boxes.filter((b) => b.id?.startsWith("feldbahn-wagon"));
  expect(wagons.length).toBe(3);
  expect(feldbahnWagons(classicTrenchMap)).toEqual([]);
  for (const w of wagons) {
    expect(w.x).toBeGreaterThan(80);
    expect(dist(w, trenchMap.spawn.red)).toBeGreaterThan(13);
    for (const f of trenchMap.sectors) expect(dist(w, f)).toBeGreaterThan(8);
    // Standing on the field, not across a trench.
    expect(groundHeight(w.x, w.z, trenchMap)).toBeGreaterThan(1.6);
  }
});
