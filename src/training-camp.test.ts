import { describe, expect, it } from "vitest";
import { campLayout, trainingCampDressed, trainingCampFigures } from "./camp-life";
import { campFlagPixels, trainingCamp } from "./training-camp";
import { finish } from "./engine/sliced-work";
import { campBuildings } from "./camp-buildings";
import { campField, campPlanting, campShade, kerbStones, segmentDistance } from "./camp-grounds";
import { campStandIn } from "./camp-signs";
import { campStores } from "./camp-stores";
import { Joinery } from "./joinery";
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
  const buildings = new Joinery(),
    stores = new Joinery();
  finish(campBuildings(buildings, trainingMap));
  finish(campStores(stores, trainingMap));
  const carpentry = [...buildings.meshes(), ...stores.meshes()];
  it("stays within a small triangle budget: a mesh to a surface and a few flags", () => {
    expect(triangles(camp.solid)).toBeGreaterThan(1000);
    expect(carpentry.reduce((n, m) => n + triangles(m), triangles(camp.solid))).toBeLessThan(110000);
    expect(carpentry.length).toBeLessThan(20);
    expect(camp.flags.length).toBeLessThanOrEqual(8);
    expect(camp.flags.filter((f) => f.kind === "union")).toHaveLength(1);
  });
  it("writes finite, unit-normal geometry", () => {
    for (const m of [camp.solid, ...carpentry]) {
      let bad = 0,
        last = 0;
      for (const v of m.positions) if (!Number.isFinite(v)) bad++;
      for (let i = 0; i < m.normals.length; i += 3)
        if (Math.abs(Math.hypot(m.normals[i], m.normals[i + 1], m.normals[i + 2]) - 1) > 1e-4) bad++;
      for (const v of m.indices) last = Math.max(last, v);
      expect(bad).toBe(0);
      expect(last).toBeLessThan(m.positions.length / 3);
    }
  });
  it("keeps what stands about clear of the lessons, their paths and one another's firing lines", () => {
    const { guns, wire, pitch, pioneers, fingers } = campField,
      things = [
        ...guns.map((g) => ({ ...g, r: 3 })),
        ...wire.map((w) => ({ ...w, r: w.w / 2 })),
        { ...pitch, r: 0 },
        { ...pioneers, r: 9 },
        ...campShade.map(([x, z]) => ({ x, z, r: 1 })),
      ];
    for (const t of things) {
      for (const s of trainingStations) expect(Math.hypot(t.x - s.x, t.z - s.z) - t.r).toBeGreaterThan(6);
      for (const leg of trainingRoutes)
        for (let i = 1; i < leg.length; i++) expect(segmentDistance(t, leg[i - 1], leg[i]) - t.r).toBeGreaterThan(3);
      for (const b of trainingMap.boxes)
        expect(Math.hypot(Math.max(0, Math.abs(t.x - b.x) - b.w / 2), Math.max(0, Math.abs(t.z - b.z) - b.d / 2))).toBeGreaterThan(1);
    }
    for (const x of [pitch.x - pitch.w / 2, pitch.x + pitch.w / 2])
      for (const z of [pitch.z - pitch.d / 2, pitch.z + pitch.d / 2])
        for (const leg of trainingRoutes)
          for (let i = 1; i < leg.length; i++) expect(segmentDistance({ x, z }, leg[i - 1], leg[i])).toBeGreaterThan(2);
    // A finger post and a kerbstone stand beside a road, never on one.
    for (const p of [...fingers, ...kerbStones(trainingMap)])
      for (const s of trainingMap.streets!)
        for (let i = 1; i < s.points.length; i++)
          expect(segmentDistance(p, s.points[i - 1], s.points[i])).toBeGreaterThan(s.width / 2 - 0.3);
  });
  it("plants a hedge all round with a gap at the gate", () => {
    const plants = campPlanting(trainingMap),
      { insetZ, gate } = campLayout.hedge,
      hedge = plants.filter((p) => p.shape === "bush");
    expect(hedge.length).toBeGreaterThan(300);
    expect(plants.length).toBeLessThan(900);
    expect(hedge.filter((p) => p.z === insetZ && Math.abs(p.x - gate.x) < gate.half)).toEqual([]);
  });
  it("letters every board and leaves the rest of the course alone", () => {
    for (const b of trainingMap.boxes) {
      const model = campStandIn(b);
      if (b.architecture?.sign) expect(model!.reduce((n, m) => n + triangles(m), 0)).toBeGreaterThan(60);
      if (b.id === "training-mantle-wall") expect(model).toBeUndefined();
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
