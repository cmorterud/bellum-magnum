import { readFileSync } from "node:fs";
import { beforeAll, expect, it } from "vitest";
import { architectureGeometry } from "./architecture-geometry";
import { readGlb } from "./glb-read";
import type { Box } from "./map";
import { presetWallsModels, usePresetWalls } from "./preset-walls";
import { piecesOf, presetPlan, type PresetForm } from "./preset-pieces";

const shapes: [row: "low" | "mid" | "pier" | "sill", form: PresetForm][] = [
  ...(["oc", "oo", "ww"] as const).map((form) => ["low", form] as ["low", PresetForm]),
  ...(["cc", "co", "oc", "oo", "ww"] as const).map((form) => ["mid", form] as ["mid", PresetForm]),
  ["pier", "oo"],
  ["sill", "oo"],
];
const all = (["masonry", "wood"] as const).flatMap((kind) => shapes.map(([row, form]) => [kind, row, form] as const));
const heights = { low: 1, mid: 1.25, pier: 2.25, sill: 0.15 };
const panel = (kind: "masonry" | "wood", row: keyof typeof heights, form: PresetForm, flip = false): Box => ({
  id: `kit-house-wall-0-z-0-2-${row === "low" ? 0 : row === "mid" ? 1 : row}~0`,
  x: 4,
  z: 7.9,
  w: kind === "wood" ? 0.16 : 0.44,
  d: 0.45,
  h: heights[row],
  baseY: row === "mid" ? 1 : 0,
  kind,
  architecture: {
    building: "house",
    part: "wall",
    level: 0,
    exterior: -1,
    wallRow: row === "mid" ? 1 : 0,
    fragment: true,
    preset: { form, flip, u: 1.02, lead: true, ...(row === "pier" || row === "sill" ? { part: row } : {}) },
  } as Box["architecture"],
});

beforeAll(async () => {
  usePresetWalls(
    await Promise.all(
      presetWallsModels.map((name) => {
        const file = readFileSync(`public/models/${name}.glb`);
        return readGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
      }),
    ),
  );
  return () => usePresetWalls([]);
});

it.each(all)("draws a broken %s %s panel (%s) with few triangles across the field", (kind, row, form) => {
  const sheets = architectureGeometry(panel(kind, row, form), 0),
    count = (list: (typeof sheets)[number]["indices"]) => list.length / 3,
    near = sheets.reduce((n, m) => n + count(m.indices), 0),
    far = sheets.reduce((n, m) => n + count(m.far ?? m.indices), 0);
  // What one costs up close, and what today's broken panel costs at any distance.
  // Timber has few enough up close to need no other shape, but for its small hole.
  expect(near).toBeGreaterThan(40);
  expect(near).toBeLessThan(1400);
  expect(far).toBeLessThan(kind === "wood" ? 1200 : 190);
  for (const m of sheets) for (const i of [...m.indices, ...(m.far ?? [])]) expect(i).toBeLessThan(m.positions.length / 3);
});

it("shows the same faces whichever way the hole leans", () => {
  // Turned over, a triangle would be drawn from behind: its winding has to agree with its corners' normals.
  for (const flip of [false, true])
    for (const [kind, row, form] of all)
      for (const { far = [], indices, positions: p, normals: n } of architectureGeometry(panel(kind, row, form, flip), 0)) {
        // A brick turned or a plank bent keeps its corners' normals only roughly: the big faces tell.
        const list = kind === "wood" ? indices : far;
        for (let i = 0; i < list.length; i += 3) {
          const [a, b, c] = [list[i] * 3, list[i + 1] * 3, list[i + 2] * 3],
            u = [0, 1, 2].map((k) => p[b + k] - p[a + k]),
            v = [0, 1, 2].map((k) => p[c + k] - p[a + k]),
            facing = (u[1] * v[2] - u[2] * v[1]) * n[a] + (u[2] * v[0] - u[0] * v[2]) * n[a + 1] + (u[0] * v[1] - u[1] * v[0]) * n[a + 2];
          expect(facing).toBeGreaterThan(-1e-5);
        }
      }
});

it("draws every broken wall where the wall stood, thick or thin, long or short, running either way", () => {
  for (const alongX of [false, true])
    for (const flip of [false, true])
      for (const [kind, row, form] of all)
        for (const ends of [undefined, [1.15, 5], [3, 1.15]] as const) {
          const part = row === "pier" || row === "sill" ? row : undefined;
          if (part && ends) continue;
          const [near, far] = part ? [presetPlan[part].length / 2, presetPlan[part].length / 2] : (ends ?? [1.25, 1.25]),
            thick = ends ? 0.4 : kind === "wood" ? presetPlan.timber : presetPlan.thick,
            { x, z, ...rest } = panel(kind, row, form),
            size = alongX ? { w: near + far, d: thick } : { w: thick, d: near + far },
            whole: Box = { ...rest, x, z, ...size, architecture: { ...rest.architecture!, preset: undefined } },
            pieces = piecesOf(whole, { flip, form }, part, ends && [...ends]),
            // Along the wall and through it, from the middle of the bay.
            reach = { along: [Infinity, -Infinity], through: [Infinity, -Infinity] };
          for (const piece of pieces) {
            // What it draws has its middle where the piece has its own.
            if (!piece.architecture!.preset!.lead) continue;
            for (const m of architectureGeometry(piece, 0))
              for (let i = 0; i < m.positions.length; i += 3) {
                const at = [m.positions[i] + piece.x - x, m.positions[i + 2] + piece.z - z];
                for (const [key, v] of [
                  ["along", at[alongX ? 0 : 1]],
                  ["through", at[alongX ? 1 : 0]],
                ] as const)
                  reach[key] = [Math.min(reach[key][0], v), Math.max(reach[key][1], v)];
              }
          }
          const name = [alongX ? "x" : "z", flip, kind, row, form, ends].join(" "),
            [low, high] = flip ? [-far, near] : [-near, far];
          // A broken brick or a bent board stands out a little.
          expect(reach.through[0], name).toBeGreaterThan(-thick / 2 - 0.2);
          expect(reach.through[1], name).toBeLessThan(thick / 2 + 0.2);
          expect(reach.along[0], name).toBeGreaterThan(low - 0.05);
          expect(reach.along[1], name).toBeLessThan(high + 0.05);
          if (!part) {
            expect(reach.along[0], name).toBeCloseTo(low, 1);
            expect(reach.along[1], name).toBeCloseTo(high, 1);
          }
        }
});
