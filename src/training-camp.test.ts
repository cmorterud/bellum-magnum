import { describe, expect, it } from "vitest";
import { campFlagPixels, campLayout, segmentDistance, trainingCamp, trainingCampDressed, trainingCampFigures } from "./training-camp";
import { trainingMap, trainingStations, trainingRoutes } from "./training-map";
import { rearFigures } from "./rear-figures";
import { trenchMap } from "./trench-map";

const camp = trainingCamp(trainingMap);
const triangles = (m: { indices: number[] }) => m.indices.length / 3;

describe("Training Grounds depot dressing (issue 134)", () => {
  it("only dresses the Training Grounds", () => {
    expect(trainingCampDressed(trainingMap)).toBe(true);
    expect(trainingCampDressed(trenchMap)).toBe(false);
    expect(trainingCampFigures(trenchMap)).toEqual([]);
  });
  it("stays within a small triangle budget: two meshes and a few flags", () => {
    expect(triangles(camp.solid)).toBeGreaterThan(5000);
    expect(triangles(camp.solid) + triangles(camp.foliage)).toBeLessThan(60000);
    expect(camp.foliage.sway!.length / 4).toBe(camp.foliage.positions.length / 3);
    expect(camp.flags.length).toBeLessThanOrEqual(8);
    expect(camp.flags.filter((f) => f.kind === "union")).toHaveLength(1);
  });
  it("writes finite, unit-normal, outward geometry", () => {
    for (const m of [camp.solid, camp.foliage]) {
      expect(m.positions.every(Number.isFinite)).toBe(true);
      for (let i = 0; i < m.normals.length; i += 3) expect(Math.hypot(m.normals[i], m.normals[i + 1], m.normals[i + 2])).toBeCloseTo(1, 4);
      expect(Math.max(...m.indices)).toBeLessThan(m.positions.length / 3);
    }
  });
  it("keeps the camp off the course: clear of every station and route leg", () => {
    const footprints = [
      ...campLayout.tentRows.flatMap((z) => campLayout.tentXs.map((x) => ({ x, z, r: 2.4 }))),
      ...campLayout.nissens.map((n) => ({ ...n, r: 6.5 })),
      { ...campLayout.square, r: 0 },
      { ...campLayout.ymca, r: 7.5 },
      { ...campLayout.cookhouse, r: 6 },
      { ...campLayout.stores, r: 6 },
      { ...campLayout.medical, r: 5 },
      { ...campLayout.magazine, r: 3 },
      ...campLayout.wagons.map((w) => ({ ...w, r: 3.5 })),
    ];
    for (const f of footprints) {
      for (const s of trainingStations) expect(Math.hypot(f.x - s.x, f.z - s.z) - f.r).toBeGreaterThan(8);
      for (const leg of trainingRoutes)
        for (let i = 1; i < leg.length; i++) expect(segmentDistance(f, leg[i - 1], leg[i]) - f.r).toBeGreaterThan(4);
    }
    // The parade square's whole rectangle stays north of the muster road.
    const { square } = campLayout,
      road = trainingMap.streets![0];
    for (const x of [square.x - square.w / 2, square.x, square.x + square.w / 2])
      for (let i = 1; i < road.points.length; i++)
        expect(segmentDistance({ x, z: square.z - square.d / 2 }, road.points[i - 1], road.points[i])).toBeGreaterThan(road.width / 2 + 1);
  });
  it("adds no colliders or course pieces to the map", async () => {
    const { trainingMap: fresh } = await import("./training-map");
    expect(fresh.boxes.some((b) => b.id?.includes("camp"))).toBe(false);
    trainingCamp(fresh);
    expect(fresh.boxes.length).toBe(trainingMap.boxes.length);
  });
  it("paints the flags: Union Flag crosses, plain red, red cross on white", () => {
    const at = (px: Uint8Array, i: number, j: number) => [...px.slice((j * 64 + i) * 4, (j * 64 + i) * 4 + 3)];
    const union = campFlagPixels("union"),
      range = campFlagPixels("range"),
      cross = campFlagPixels("redcross");
    expect(at(union, 32, 16)).toEqual([184, 32, 40]);
    expect(at(union, 12, 2)).toEqual([26, 38, 92]);
    expect(at(range, 5, 5)).toEqual([184, 32, 40]);
    expect(at(cross, 32, 16)).toEqual([184, 32, 40]);
    expect(at(cross, 2, 2)).toEqual([236, 232, 222]);
  });
  it("puts a squad at drill on the square, a sentry at the gate, drawn near the course", () => {
    const figures = rearFigures(trainingMap);
    const drill = figures.filter((f) => f.kind === "carrier" && Math.abs(f.at.z - campLayout.square.z) < 2);
    expect(drill).toHaveLength(12);
    for (const f of drill) {
      expect(Math.abs(f.at.x - campLayout.square.x)).toBeLessThan(campLayout.square.w / 2);
      expect(Math.abs(f.to!.x - campLayout.square.x)).toBeLessThan(campLayout.square.w / 2);
    }
    expect(figures.some((f) => f.kind === "sentry" && Math.abs(f.at.z - campLayout.hedge.insetZ) < 3)).toBe(true);
    expect(figures.every((f) => f.team === "blue" && f.near! < 20)).toBe(true);
  });
});
