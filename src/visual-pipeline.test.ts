import { expect, it } from "vitest";
import { toneMapChunk, defaultToneCurve } from "./engine/render/tone-curve";
import { fogChunk, heightFogFor, heightFogDefault } from "./height-fog";
import { mapLooks } from "./map-look";
import { skyShade } from "./terrain-geometry";
import { qualityProfiles } from "./graphics-quality";

it("grades and tone maps Low in the materials' own tone map, switched by uniforms only", () => {
  // The engine's NEUTRAL slot is replaced, so Low materials, particles and
  // the sky all include it; CameraFrame's compose pass does too, so the grade
  // must be switchable off there without a different shader.
  expect(toneMapChunk).toContain("vec3 toneMap(vec3 color)");
  expect(toneMapChunk).toContain("if (bmGradeOn > 0.5)");
  expect(toneMapChunk).toContain("mix(bmNeutral(color), bmFilmic(color), bmToneCurve)");
  // Only how a material blends may pick its shader, and that never changes in a match.
  expect((toneMapChunk.match(/#if.*/g) ?? []).filter((line) => !line.includes("LIT_BLEND_TYPE"))).toEqual([]);
  expect(defaultToneCurve).toBe("neutral");
});

it("keeps the engine's vertex fog and adds height and sun to the fragment fog", () => {
  expect(fogChunk).toContain("#ifdef VERTEXSHADER");
  expect(fogChunk).toContain("vec3 addFog(vec3 color, float depth)");
  expect(fogChunk).toContain("vec3 addFog(vec3 color)");
  // Relief fades out before the fog's end so nothing pops at the far clip.
  expect(fogChunk).toContain("smoothstep(0.6 * fog_end, fog_end, depth)");
});

it("turns height fog off in the sky and the fort, and the sun glow off at night", () => {
  expect(heightFogFor(mapLooks.zeppelin, false, true)).toBeUndefined();
  expect(heightFogFor(mapLooks["fort-vaux"], false, true)).toBeUndefined();
  expect(heightFogFor(mapLooks.verdun, false, true)).toEqual(heightFogDefault);
  expect(heightFogFor(mapLooks["night-raid"], true, true)?.glow).toBe(0);
  expect(heightFogFor(mapLooks.verdun, false, false)).toBeUndefined();
});

it("bakes darker shade into a trench floor than onto open ground", () => {
  // A 1.2 m wide, 2 m deep trench running along z.
  const height = (x: number) => (Math.abs(x) < 0.6 ? -2 : 0);
  const shade = skyShade((x) => height(x), -8, 8, -8, 8);
  const open = shade(5, 0, 0),
    floor = shade(0, -2, 0),
    wallFoot = shade(0.55, -2, 0);
  expect(open).toBe(1);
  expect(floor).toBeLessThan(0.75);
  expect(wallFoot).toBeLessThan(0.8);
  expect(floor).toBeGreaterThanOrEqual(0.42);
});

it("runs High's SSAO at half resolution now the ground carries baked shade", () => {
  expect(qualityProfiles.high.ssao && qualityProfiles.high.ssao.scale).toBe(0.5);
});

it("flies earth and stone as closed, outward-facing clods", async () => {
  const { clodGeometry, lumpyDebris } = await import("./debris-view");
  const { positions, normals } = clodGeometry();
  expect(positions.length % 9).toBe(0);
  expect(positions.length / 9).toBeLessThanOrEqual(48);
  for (let i = 0; i < positions.length; i += 3) {
    expect(Math.hypot(positions[i], positions[i + 1], positions[i + 2])).toBeLessThanOrEqual(0.5 * 1.23);
    expect(Math.hypot(normals[i], normals[i + 1], normals[i + 2])).toBeCloseTo(1, 5);
  }
  expect(lumpyDebris.has("earth") && lumpyDebris.has("stone") && !lumpyDebris.has("brick")).toBe(true);
});

it("grows contact blobs in only as the sun's shadow runs out", async () => {
  const { blobGrowth } = await import("./engine/render/contact-blobs");
  expect(blobGrowth(30, 120)).toBe(0);
  expect(blobGrowth(100, 120)).toBeGreaterThan(0);
  expect(blobGrowth(130, 120)).toBe(1);
  expect(blobGrowth(45, 55)).toBeGreaterThan(0);
});
