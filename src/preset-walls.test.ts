import { readFileSync } from "node:fs";
import { beforeAll, expect, it } from "vitest";
import { architectureGeometry } from "./architecture-geometry";
import { readGlb } from "./glb-read";
import type { Box } from "./map";
import { presetWallsModel, usePresetWalls } from "./preset-walls";
import type { PresetForm } from "./wall-presets";

const forms: Record<"low" | "mid", PresetForm[]> = { low: ["oc", "oo", "ww"], mid: ["cc", "co", "oc", "oo", "ww"] };
const all = (Object.keys(forms) as (keyof typeof forms)[]).flatMap((row) => forms[row].map((form) => [row, form] as const));
const panel = (row: "low" | "mid", form: PresetForm, flip = false): Box => ({
  id: `kit-house-wall-0-z-0-2-${row === "low" ? 0 : 1}~0`,
  x: 4,
  z: 7.9,
  w: 0.44,
  d: 0.45,
  h: row === "low" ? 1 : 1.25,
  baseY: row === "low" ? 0 : 1,
  kind: "masonry",
  architecture: {
    building: "house",
    part: "wall",
    level: 0,
    exterior: -1,
    wallRow: row === "low" ? 0 : 1,
    fragment: true,
    preset: { form, flip, u: 1.02, lead: true },
  } as Box["architecture"],
});

beforeAll(async () => {
  const file = readFileSync(`public/models/${presetWallsModel}.glb`);
  usePresetWalls(await readGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer));
  return () => usePresetWalls(undefined);
});

it.each(all)("draws a broken %s panel (%s) with far fewer triangles across the field", (row, form) => {
  const sheets = architectureGeometry(panel(row, form), 0),
    count = (list: (typeof sheets)[number]["indices"]) => list.length / 3,
    near = sheets.reduce((n, m) => n + count(m.indices), 0),
    far = sheets.reduce((n, m) => n + count(m.far ?? m.indices), 0);
  // What one costs up close, and what today's broken panel costs at any distance.
  expect(near).toBeLessThan(1400);
  expect(far).toBeLessThan(190);
  for (const m of sheets) for (const i of [...m.indices, ...(m.far ?? [])]) expect(i).toBeLessThan(m.positions.length / 3);
});

it("shows the same faces of a far shape whichever way the hole leans", () => {
  // Turned over, a triangle would be drawn from behind: its winding has to agree with its corners' normals.
  for (const flip of [false, true])
    for (const [row, form] of all)
      for (const { far, positions: p, normals: n } of architectureGeometry(panel(row, form, flip), 0)) {
        for (let i = 0; far && i < far.length; i += 3) {
          const [a, b, c] = [far[i] * 3, far[i + 1] * 3, far[i + 2] * 3],
            u = [0, 1, 2].map((k) => p[b + k] - p[a + k]),
            v = [0, 1, 2].map((k) => p[c + k] - p[a + k]),
            facing = (u[1] * v[2] - u[2] * v[1]) * n[a] + (u[2] * v[0] - u[0] * v[2]) * n[a + 1] + (u[0] * v[1] - u[1] * v[0]) * n[a + 2];
          expect(facing).toBeGreaterThan(-1e-5);
        }
      }
});
