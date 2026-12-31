import { expect, it } from "vitest";
import { mapLooks } from "./map-look";
import { modelWearDiffusePS } from "./model-wear";
import { artStrength, plates, printInksFor } from "./print-inks";
import { printStrength } from "./print-strength";
import { grainVolume, printComposeEnd, printComposeGLSL, printRules } from "./engine/render/print-look";
import { toneMapChunk } from "./engine/render/tone-curve";

const luma = ([r, g, b]: readonly number[]) => 0.299 * r + 0.587 * g + 0.114 * b;
const ids = Object.keys(mapLooks) as (keyof typeof mapLooks)[];

it("prints every battlefield, all on the same paper with the same key", () => {
  expect(Object.keys(plates).sort()).toEqual([...ids].sort());
  const [first, ...rest] = ids.map((id) => printInksFor({ id }));
  for (const inks of rest) {
    expect(inks.key).toEqual(first.key);
    expect(inks.paper).toEqual(first.paper);
  }
});

it("keeps each plate's inks in order from dark to light, so the picture reads", () => {
  for (const id of ids) {
    const inks = printInksFor({ id });
    expect(luma(inks.land) - luma(inks.key), id).toBeGreaterThan(0.1);
    expect(luma(inks.light) - luma(inks.land), id).toBeGreaterThan(0.18);
    expect(luma(inks.paper) - luma(inks.light), id).toBeGreaterThan(0.1);
  }
});

it("leaves strong blue and red to the two sides: no ink comes near them", () => {
  for (const id of ids) {
    const { land, light, sky, warm } = printInksFor({ id });
    for (const ink of [land, light, sky, warm]) {
      const most = Math.max(...ink),
        strength = (most - Math.min(...ink)) / most;
      // The shader passes a colour through as a signal from these up.
      if (ink[2] === most) expect(strength < 0.62 || most < 0.45, id).toBe(true);
      if (ink[0] === most) expect(strength < 0.72 || most < 0.72, id).toBe(true);
    }
  }
});

it("prints in the compose pass or, on Low, in each material, by uniforms only", () => {
  expect(toneMapChunk).toContain("if (bmPrint.x > 1.5)");
  expect(printComposeEnd).toContain("bmPrint.x > 0.5 && bmPrint.x < 1.5");
  // Glows go without: ink in their empty corners showed as pale squares. How a
  // material blends never changes, so this switch compiles nothing in a match.
  expect(toneMapChunk.match(/#if.*/g)).toEqual([
    "#if LIT_BLEND_TYPE != ADDITIVE && LIT_BLEND_TYPE != ADDITIVEALPHA && LIT_BLEND_TYPE != PREMULTIPLIED",
  ]);
  // Only the compose pass has the scene's depth and the grain to read.
  expect(toneMapChunk).not.toContain("texelFetch(uSceneDepthMap");
  expect(printComposeGLSL).toContain("sampler3D bmGrain");
  expect(modelWearDiffusePS).toContain("if (wearPrint > 0.0)");
});

it("prints at half strength unless the player or the address asks otherwise", () => {
  expect(printStrength).toBe(0.5);
  expect(artStrength(undefined, "poster")).toBe(printStrength);
  expect(artStrength(0.8, "poster")).toBe(0.8);
  // A battle starts with the poster.
  for (const unasked of [null, ""]) expect(artStrength(0.8, unasked)).toBe(0.8);
  // The comic look has no strength to choose.
  expect(artStrength(0.8, "comic")).toBe(1);
  expect(artStrength(0.8, "natural")).toBe(0);
  expect(artStrength(0.8, "0")).toBe(0);
  expect(artStrength(0.8, "25")).toBe(0.25);
  expect(artStrength(0.8, "900")).toBe(1);
  // Both ways of printing lay it over the picture they were given.
  expect(toneMapChunk).toContain("mix(plain, printed, bmPrintStrength)");
  expect(printComposeGLSL).toContain("mix(g, c, bmPrintStrength)");
});

// Players called the first print "deep fried", twice.
it("keeps the print gentle: the scene's own light and shade, soft steps, no lines in the fog", () => {
  expect(printRules.tone).toBeGreaterThanOrEqual(0.5);
  expect(printRules.chroma).toBeLessThanOrEqual(0.8);
  expect(printRules.grain).toBeLessThanOrEqual(0.2);
  expect(printRules.line).toBeLessThanOrEqual(0.65);
  expect(printComposeGLSL).toContain("edge *= 1.0 - bmPrintFar(depth)");
});

it("bakes the same grain every time, spread evenly about the middle", () => {
  const grain = grainVolume(16);
  expect(grain).toEqual(grainVolume(16));
  const mean = grain.reduce((sum, v) => sum + v, 0) / grain.length;
  expect(mean).toBeGreaterThan(118);
  expect(mean).toBeLessThan(137);
});
