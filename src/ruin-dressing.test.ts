import { expect, it } from "vitest";
import { architectureGeometry, architectureKey, architecturePieces } from "./architecture-geometry";
import { wallEnds } from "./broken-masonry";
import { springOffensiveMap as map, springOffensiveVillage as villageOf } from "./spring-offensive-map";

const village = villageOf();
const ruined = village.filter((h) => h.building.id !== "so-farm-barn");

it("draws every ruined house's pieces as a lived-in ruin, in at most five materials each", () => {
  for (const house of ruined) {
    const pieces = house.parts.filter((p) => p.architecture);
    expect(
      pieces.every((p) => p.architecture!.ruin),
      house.building.id,
    ).toBe(true);
    for (const p of pieces)
      for (const stage of [0, 1]) {
        const meshes = architectureGeometry(p, stage);
        expect(meshes.length, p.id).toBeLessThanOrEqual(5);
        for (const m of meshes) {
          expect(m.positions.every(Number.isFinite)).toBe(true);
          expect(m.indices.length / 3, p.id).toBeLessThan(2500);
        }
      }
  }
  // The barn keeps its roof and is drawn as it always was.
  expect(village.find((h) => h.building.id === "so-farm-barn")!.parts.some((p) => p.architecture?.ruin)).toBe(false);
});

it("papers the rooms, litters the floors and leaves furniture under plaster", () => {
  const names = new Set<string>();
  for (const house of ruined) for (const p of house.parts) if (p.architecture) for (const q of architecturePieces(p, 0)) names.add(q.name);
  for (const name of ["faded wallpaper", "painted dado", "fallen plaster dust", "loose brick", "plaster fallen on furniture"])
    expect(names.has(name), name).toBe(true);
  // Some ordinary furniture is left standing in the ruins, not only hearths.
  const furniture = ruined
    .flatMap((h) => h.parts)
    .filter((p) => p.architecture?.feature && !["hearth", "oven", "counter", "stall"].includes(p.architecture.feature));
  expect(furniture.length).toBeGreaterThanOrEqual(8);
});

it("gives only walls that lost what stood on them a jagged top", () => {
  for (const house of ruined)
    for (const p of house.parts) {
      const a = p.architecture;
      if (!a?.brokenTop) continue;
      expect(a.part, p.id).toBe("wall");
      // Nothing still stands on a broken wall top.
      const top = (p.baseY ?? 0) + p.h;
      const resting = house.parts.filter((q) => q !== p && q.supports?.includes(p.id!) && Math.abs((q.baseY ?? 0) - top) < 0.05);
      expect(
        resting.map((q) => q.id),
        p.id,
      ).toEqual([]);
    }
});

it("breaks the walls brick by brick, and never far past the wall the men can touch", () => {
  let crowns = 0,
    teeth = 0;
  for (const house of ruined)
    for (const p of house.parts) {
      const a = p.architecture;
      if (a?.part !== "wall" || p.kind !== "masonry") continue;
      const ends = wallEnds(map, p),
        whole = architectureGeometry(p, 0),
        broken = architectureGeometry(p, 0, ends),
        size = (list: typeof whole) => list.reduce((n, m) => n + m.indices.length / 3, 0);
      if (size(broken) > size(whole)) teeth++;
      for (const m of broken)
        for (let i = 0; i < m.positions.length; i += 3) {
          const [x, y, z] = m.positions.slice(i, i + 3),
            alongX = p.w > p.d;
          // A sill carries its window's jambs above it.
          if (!a.opening) expect(y, p.id).toBeLessThan(p.h / 2 + (a.brokenTop ? 0.8 : 0.15));
          expect(Math.abs(alongX ? x : z), p.id).toBeLessThan(Math.max(p.w, p.d) / 2 + 0.55);
        }
      if (!a.brokenTop) continue;
      // The top is uneven: several different heights along it.
      const tops = new Set(
        broken.flatMap((m) => m.positions.filter((v, i) => i % 3 === 1 && v > p.h / 2 + 0.001).map((v) => v.toFixed(2))),
      );
      expect(tops.size, p.id).toBeGreaterThan(2);
      crowns++;
    }
  expect(crowns).toBeGreaterThan(30);
  expect(teeth).toBeGreaterThan(20);
});

it("heaps house rubble in the house's own materials, inside its collision envelope", () => {
  const heaps = map.boxes.filter((b) => b.kind === "rubble" && b.rubbleStyle);
  expect(heaps.length).toBeGreaterThan(20);
  for (const b of heaps) {
    const pieces = architecturePieces(b, 0);
    expect(pieces.length, b.id).toBeGreaterThan(15);
    for (const q of pieces) {
      // Centres stay over the footprint and below the top of the envelope.
      expect(Math.abs(q.at[0]), b.id + " " + q.name).toBeLessThanOrEqual(b.w / 2);
      expect(Math.abs(q.at[2]), b.id + " " + q.name).toBeLessThanOrEqual(b.d / 2);
      expect(q.at[1] + b.h / 2, b.id + " " + q.name).toBeLessThanOrEqual(b.h + 0.01);
    }
    expect(architectureGeometry(b, 0).length).toBeLessThanOrEqual(5);
  }
  // Two heaps of the same size are not drawn the same.
  const [a, c] = heaps.filter((b) => b.w === heaps[0].w && b.d === heaps[0].d && b.rubbleStyle === heaps[0].rubbleStyle);
  if (c) expect(architectureKey(a, 0)).not.toBe(architectureKey(c, 0));
});
