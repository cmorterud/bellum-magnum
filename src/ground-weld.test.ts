import { describe, expect, it } from "vitest";
import { craterSoil } from "./crater-marks";
import { artilleryExplosionProfile, deformExplosion, runtimeMap } from "./destruction";
import { vertexNormals } from "./engine/render/mesh-math";
import { gallipoliMap } from "./gallipoli-map";
import { weldGround } from "./ground-weld";
import { groundMaterial } from "./impact-surface";
import { groundHeight, testYard } from "./map";
import { paintCraterMarks } from "./crater-marks";
import { terrainGeometry } from "./terrain-geometry";
import { terrainNormals } from "./terrain-shading";
import { verdunMap } from "./verdun-map";

describe("corners of the ground that look alike", () => {
  for (const [name, source] of Object.entries({ testYard, gallipoliMap, verdunMap }))
    it(`become one without a change to be seen: ${name}`, () => {
      const map = runtimeMap(source),
        keys = new Set<string>();
      for (const [x, z] of [
        [3, 4],
        [6.5, 5],
        [-5, 2],
      ])
        for (const key of deformExplosion(map, { x, y: groundHeight(x, z, map) + 0.02, z }, artilleryExplosionProfile, () => 1)?.patches ??
          [])
          keys.add(key);
      let loose = 0,
        kept = 0;
      for (const key of keys) {
        const data = terrainGeometry(map, key),
          given = {
            ...data,
            normals: terrainNormals(map, data, vertexNormals(data.positions, data.indices)),
            colors: paintCraterMarks(data.positions, data.colors, undefined, craterSoil(groundMaterial(map)), !!map.terrain),
          },
          welded = weldGround(given);
        loose += data.positions.length / 3;
        kept += welded.positions.length / 3;
        // Every triangle with any width is still there, in its order, and each
        // of its corners as it was to within what the eye can tell.
        let at = 0,
          worst = 0,
          dropped = 0;
        for (let i = 0; i < data.indices.length; i += 3) {
          const off = [0, 1, 2].map((k) => {
            const a = data.indices[i + k],
              b = welded.indices[at + k];
            let most = 0;
            for (const [part, size] of [
              ["positions", 3],
              ["normals", 3],
              ["uvs", 2],
              ["colors", 4],
            ] as const)
              for (let n = 0; n < size; n++) most = Math.max(most, Math.abs(given[part][a * size + n] - welded[part][b * size + n]));
            return most;
          });
          if (Math.max(...off) < 0.005) {
            worst = Math.max(worst, ...off);
            at += 3;
            continue;
          }
          dropped++;
          const [a, b, c] = [0, 1, 2].map((k) => data.positions.slice(data.indices[i + k] * 3, data.indices[i + k] * 3 + 3));
          expect(
            Math.min(
              Math.hypot(...a.map((v, n) => v - b[n])),
              Math.hypot(...b.map((v, n) => v - c[n])),
              Math.hypot(...c.map((v, n) => v - a[n])),
            ),
          ).toBeLessThan(0.0011);
        }
        expect(at, key).toBe(welded.indices.length);
        expect(worst).toBeLessThan(0.0041);
        expect(dropped * 3 + at).toBe(data.indices.length);
      }
      // The yard is mostly walls, whose corners are their own.
      expect(loose / kept).toBeGreaterThan(source === testYard ? 1.9 : 2.8);
    });
});
