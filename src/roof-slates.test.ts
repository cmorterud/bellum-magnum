import { expect, it } from "vitest";
import { architectureGeometry } from "./architecture-geometry";
import { villageMap } from "./village-map";

const roofs = villageMap.boxes.filter((b) => b.architecture?.part === "roof" && /-roof-[we]$/.test(b.id ?? ""));
const slatesOf = (b: (typeof roofs)[number], stage: number) =>
  architectureGeometry(b, stage).find((m) => m.surface === "slate" || m.surface === "tiles")!;
// The slates that face the sky, in square metres.
const covered = (b: (typeof roofs)[number], stage: number) => {
  const m = slatesOf(b, stage),
    at = (i: number) => m.positions.slice(i * 3, i * 3 + 3);
  let area = 0;
  for (let i = 0; i < m.indices.length; i += 3) {
    if (m.normals[m.indices[i] * 3 + 1] < 0.9) continue;
    const [a, b, c] = [0, 1, 2].map((k) => at(m.indices[i + k]));
    area += Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) / 2;
  }
  return area;
};

it("covers a whole roof and keeps the slates close to the roof that stops bullets", () => {
  expect(roofs.length).toBeGreaterThan(100);
  for (const b of roofs.slice(0, 60)) {
    expect(covered(b, 0) / (b.w * b.d), b.id).toBeGreaterThan(0.95);
    const p = slatesOf(b, 0).positions,
      past = (axis: number, half: number) => Math.max(...p.filter((_, i) => i % 3 === axis).map(Math.abs)) - half;
    expect(past(0, b.w / 2), b.id).toBeLessThan(0.1);
    expect(past(1, b.h / 2), b.id).toBeLessThan(0.06);
    expect(past(2, b.d / 2), b.id).toBeLessThan(0.1);
  }
});

it("strips more slates the harder a roof is hit", () => {
  for (const b of roofs.slice(0, 60)) {
    const [whole, hit, wrecked] = [0, 1, 2].map((stage) => covered(b, stage));
    expect(hit, b.id).toBeLessThan(whole);
    expect(wrecked, b.id).toBeLessThan(hit);
    expect(wrecked, b.id).toBeGreaterThan(whole * 0.35);
  }
});
