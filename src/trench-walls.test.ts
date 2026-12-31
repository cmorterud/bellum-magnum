import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fineFace } from "./engine/render/fine-faces";
import { readGlb } from "./glb-read";
import type { PropMesh } from "./prop-build";
import { propParts } from "./prop-parts";
import type { RevetmentStyle } from "./trench-dressing";
import { bankBehind, trenchWallMeshes, trenchWallRules } from "./trench-walls";

const read = async (name: string) => {
  const file = readFileSync(`public/models/${name}.glb`);
  return propParts(await readGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer));
};
const parts = await read("trench"),
  bags = await read("sandbags"),
  // The bank of most trenches: a sloping foot, a steep face, a rounded crest at 2.4 m.
  line = [
    [-0.1, 0.03],
    [0, 0.29],
    [0.12, 0.61],
    [0.2, 0.95],
    [0.3, 1.43],
    [0.4, 1.88],
    [0.5, 2.1],
    [0.8, 2.4],
    [9, 2.4],
  ],
  height = (behind: number) => {
    const i = line.findIndex(([at]) => at > behind);
    if (i < 1) return i ? 2.4 : 0;
    const [a, b] = [line[i - 1], line[i]];
    return a[1] + ((b[1] - a[1]) * (behind - a[0])) / (b[0] - a[0]);
  },
  bank = bankBehind(height),
  styles: RevetmentStyle[] = ["timber", "corrugated", "sandbag", "wicker", "concrete"],
  panel = (style: RevetmentStyle, seed = 1) => ({ style, long: 0.9, seed, floorSide: 1 as const, bank, last: true });
const corners = (m: PropMesh) => Array.from({ length: m.positions.length / 3 }, (_, i) => m.positions.slice(i * 3, i * 3 + 3)),
  all = (style: RevetmentStyle, stage: 0 | 1 | 2, seed = 1) =>
    Object.values(trenchWallMeshes(parts, bags, panel(style, seed), stage)) as PropMesh[];

it("follows a bank up to its shoulder", () => {
  expect((bank.length - 1) / 10).toBeCloseTo(trenchWallRules.top, 1);
  for (let i = 1; i < bank.length; i++) expect(bank[i]).toBeGreaterThanOrEqual(bank[i - 1]);
  // A bank a shell has cut down is lined no higher than what is left, and a flat field not at all.
  expect(bankBehind((b) => Math.min(1.2, height(b))).length).toBeLessThan(11);
  expect(bankBehind(() => 0).length).toBeLessThan(2);
});

describe.each(styles)("a trench wall of %s", (style) => {
  it("stands on the earth, whole: nowhere in it above the foot, and nowhere in anybody's way", () => {
    for (let seed = 0; seed < 5; seed++)
      for (const [x, y, z] of all(style, 0, seed).flatMap(corners)) {
        expect(Math.abs(x)).toBeLessThan(0.5);
        expect(y).toBeLessThan(2.4);
        // In front of the foot of the bank by less than a man's own width.
        expect(z).toBeLessThan(0.3);
        // A board's own back, or a bag's, may lie a little way in.
        if (y > trenchWallRules.toe && y < 1.8) expect(z).toBeGreaterThan(-bank[Math.round(y * 10)] - 0.2);
      }
  });

  it("casts nothing while whole: the earth it lies on does", () => {
    for (const m of all(style, 0)) expect(m.colors.filter((_, i) => i % 4 === 3).every((a) => a === fineFace)).toBe(true);
    expect(all(style, 1).some((m) => m.colors.some((a, i) => i % 4 === 3 && a !== fineFace))).toBe(true);
  });

  it("is cheap: under 700 triangles near, and from afar no more than a quarter of that", () => {
    for (const stage of [0, 1, 2] as const) {
      const made = all(style, stage);
      expect(made.reduce((n, m) => n + m.indices.length / 3, 0)).toBeLessThan(700);
      for (const m of made) expect(Math.max(...m.far)).toBeLessThan(m.positions.length / 3);
    }
    expect(all(style, 0).reduce((n, m) => n + m.far.length / 3, 0)).toBeLessThan(175);
  });

  it("comes down: lower when broken, and on the floor when gone", () => {
    const [whole, broken, gone] = ([0, 1, 2] as const).map((stage) =>
      // Stakes may stand alone.
      Object.entries(trenchWallMeshes(parts, bags, panel(style), stage))
        .filter(([surface]) => style === "timber" || surface !== "wood")
        .flatMap(([, m]) => corners(m as PropMesh))
        .map(([, y]) => y)
        .sort((a, b) => a - b),
    );
    const most = (v: number[]) => v[Math.floor(v.length * 0.9)];
    expect(most(broken)).toBeLessThan(most(whole) * 0.85);
    expect(gone.at(-1)).toBeLessThan(0.5);
  });

  it("is the same every time for one panel", () => {
    expect(all(style, 1, 3)).toEqual(all(style, 1, 3));
  });
});
