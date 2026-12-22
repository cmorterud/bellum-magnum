import { describe, expect, it } from "vitest";
import * as pc from "playcanvas";
import { CraterMarkIndex, craterSoil, paintCraterMarks } from "./crater-marks";
import { artilleryExplosionProfile, deformExplosion, grenadeExplosionProfile, runtimeMap, type DestructionChange } from "./destruction";
import { GroundShaper, groundCuts, groundMap, groundRevision, type GroundPatch } from "./ground-work";
import { groundMaterial } from "./impact-surface";
import { groundHeight, testYard, type MapDefinition } from "./map";
import { terrainGeometry } from "./terrain-geometry";
import { forgetTerrainNormals, terrainNormals } from "./terrain-shading";
import { gallipoliMap } from "./gallipoli-map";
import { sawmillMap } from "./sawmill-map";
import { springOffensiveMap } from "./spring-offensive-map";
import { ypresMap } from "./trench-map";
import { verdunMap } from "./verdun-map";
import { villageMap } from "./village-map";

// The patch as the page has always worked it out, with nothing remembered.
function fromScratch(map: MapDefinition, key: string, marks: CraterMarkIndex): GroundPatch {
  const data = terrainGeometry(map, key);
  forgetTerrainNormals(map);
  const normals = terrainNormals(map, data, pc.calculateNormals(data.positions, data.indices));
  const colors = paintCraterMarks(data.positions, data.colors, marks.near(key), craterSoil(groundMaterial(map)), !!map.terrain);
  return {
    key,
    positions: Float64Array.from(data.positions),
    drawn: Float32Array.from(data.positions),
    normals: Float32Array.from(normals),
    uvs: Float32Array.from(data.uvs),
    tangents: map.terrain && Float32Array.from(pc.calculateTangents(data.positions, normals, data.uvs, data.indices)),
    colors: Float32Array.from(colors),
    indices: Uint16Array.from(data.indices),
  };
}
const sameBytes = (a: ArrayBufferView, b: ArrayBufferView) =>
  a.byteLength === b.byteLength &&
  Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;
function expectSame(got: GroundPatch, want: GroundPatch) {
  for (const part of ["positions", "drawn", "normals", "uvs", "tangents", "colors", "indices"] as const) {
    const a = got[part],
      b = want[part];
    expect(!!a, `${got.key} ${part}`).toBe(!!b);
    if (a && b) expect(sameBytes(a, b), `${got.key} ${part}`).toBe(true);
  }
}
// As postMessage would hand it over: a copy, or an error for what can't be copied.
const posted = <T>(message: T): T => structuredClone(message);
const shell = (map: MapDefinition, x: number, z: number, profile = artilleryExplosionProfile) =>
  deformExplosion(map, { x, y: groundHeight(x, z, map) + 0.02, z }, profile, () => 1);

describe("the ground worker's copy of a battlefield", () => {
  for (const [name, source] of Object.entries({
    testYard,
    verdunMap,
    springOffensiveMap,
    gallipoliMap,
    ypresMap,
    villageMap,
    sawmillMap,
  }))
    it(`shapes and lights shelled ground as the page does: ${name}`, () => {
      const map = runtimeMap(source),
        marks = new CraterMarkIndex(),
        shaper = new GroundShaper(posted(groundMap(map, craterSoil(groundMaterial(map)))), posted(groundCuts(map)));
      // Overlapping shells, a grenade in the hole, and one some way off.
      const changes: DestructionChange[] = [];
      for (const [x, z, profile] of [
        [3, 4, artilleryExplosionProfile],
        [6.5, 5, artilleryExplosionProfile],
        [4, 4, grenadeExplosionProfile],
        [-22, 13, artilleryExplosionProfile],
      ] as const) {
        const change = shell(map, x, z, profile);
        if (!change) continue;
        changes.push(change);
        const painted = change.crater ? marks.add(change.crater) : [];
        shaper.change(posted(change));
        const keys = new Set([...change.patches, ...painted.slice(0, 3)]);
        for (const key of keys) expectSame(shaper.shape(key, posted(marks.near(key))), fromScratch(map, key, marks));
      }
      expect(changes.some((c) => c.terrain.length)).toBe(true);
      // One that starts from all the cuts at once ends the same.
      const late = new GroundShaper(posted(groundMap(map, craterSoil(groundMaterial(map)))), posted(groundCuts(map)));
      const key = changes.find((c) => c.terrain.length)!.patches[0];
      expectSame(late.shape(key, posted(marks.near(key))), fromScratch(map, key, marks));
      expect(groundRevision(map)).toBeGreaterThan(0);
    });
});
