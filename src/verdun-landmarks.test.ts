import { test, expect } from "vitest";
import { verdunMap, verdunSites, verdunLandmarkBoxes as landmarkBoxes } from "./verdun-map";
import { pathfind } from "./navigation";
import { blocked, groundHeight } from "./map";
import { verdunLandmarkRules } from "./verdun-landmarks";
const verdunLandmarkBoxes = landmarkBoxes();

const sites = Object.values(verdunSites);

test("stands one landmark you can pick out at every Verdun objective but the open relay ridges", () => {
  const by = (id: string) => verdunLandmarkBoxes.filter((b) => b.landmark === id);
  for (const id of ["A", "C", "H", "I", "J", "K", "L", "M"]) expect(by(id).length, id).toBeGreaterThanOrEqual(3);
  // Fleury's church tower is the tallest thing in the woods.
  const tower = verdunLandmarkBoxes.find((b) => b.id === "verdun-landmark-church-tower")!;
  expect(tower.h).toBeGreaterThan(10);
  for (const id of ["C", "H", "K"]) expect(Math.max(...by(id).map((b) => b.h)), id).toBeGreaterThan(2.5);
});

test("keeps each landmark out of the capture ring, off the trees and on the ground", () => {
  const trees = verdunMap.vegetation!.filter((b) => b.kind !== "brush");
  for (const b of verdunLandmarkBoxes) {
    for (const s of sites)
      expect(Math.hypot(s.x - b.x, s.z - b.z) + Math.max(b.w, b.d) / 2, b.id).toBeGreaterThan(verdunLandmarkRules.ring);
    for (const t of trees)
      expect(Math.abs(t.x - b.x) >= (t.w + b.w) / 2 || Math.abs(t.z - b.z) >= (t.d + b.d) / 2, `${b.id} on ${t.id}`).toBe(true);
    // Never floating: the base sits at or below the lowest ground under it, or on other pieces.
    if (b.supports) {
      for (const id of b.supports) {
        const under = verdunLandmarkBoxes.find((o) => o.id === id)!;
        expect(Math.abs(under.x - b.x), b.id).toBeLessThan((under.w + b.w) / 2 + 0.01);
      }
      continue;
    }
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) expect(b.baseY!).toBeLessThanOrEqual(groundHeight(b.x + (sx * b.w) / 2, b.z + (sz * b.d) / 2, verdunMap));
  }
});

test("leaves the ground round every landmark walkable, never sealing a pocket", () => {
  const groups = new Map<string, typeof verdunLandmarkBoxes>();
  for (const b of verdunLandmarkBoxes) groups.set(b.landmark!, [...(groups.get(b.landmark!) ?? []), b]);
  for (const [id, pieces] of groups) {
    const x0 = Math.min(...pieces.map((b) => b.x - b.w / 2)) - 2,
      x1 = Math.max(...pieces.map((b) => b.x + b.w / 2)) + 2;
    const z0 = Math.min(...pieces.map((b) => b.z - b.d / 2)) - 2,
      z1 = Math.max(...pieces.map((b) => b.z + b.d / 2)) + 2;
    const site = sites.find((s) => s.id === id)!;
    const spawn = verdunMap.spawn[site.x < 0 ? "blue" : "red"];
    for (const [x, z] of [
      [x0, z0],
      [x1, z0],
      [x0, z1],
      [x1, z1],
      [(x0 + x1) / 2, z0],
      [(x0 + x1) / 2, z1],
      [x0, (z0 + z1) / 2],
      [x1, (z0 + z1) / 2],
    ]) {
      if (blocked(x, z, 0.4, verdunMap)) continue;
      expect(pathfind({ x, z }, spawn, verdunMap).length, `${id} at ${x.toFixed(1)},${z.toFixed(1)}`).toBeGreaterThan(0);
    }
    expect(pathfind(spawn, site, verdunMap).length, id).toBeGreaterThan(0);
  }
}, 120000);
