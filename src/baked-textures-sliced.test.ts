import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { runSliced } from "./engine/sliced-work";
import { groundSurfacePixels, groundSurfacePixelsWork } from "./ground-surface";
import { earthPixels } from "./environment-surface";
import { skyCubemapFaces, skyCubemapFacesWork } from "./sky";
import { lookFor } from "./map-look";
// The classic, narrower Ypres layout these coordinates were written for.
import { classicTrenchMap as trenchMap } from "./classic-trench-map";
import { verdunMap } from "./verdun-map";
import { springOffensiveMap } from "./spring-offensive-map";

// The game's baked textures run as sliced jobs (src/engine/sliced-work.ts)
// and must come out the same whole or in slices.
const digest = (...parts: Uint8Array[]) => {
  const h = createHash("sha256");
  for (const p of parts) h.update(p);
  return h.digest("hex");
};
// Digests recorded from the bakes before they became jobs: slicing must not
// change a single texel.
const recorded = {
  // Spring, Ypres and Verdun re-recorded when turf and setts moved into the shader (2026-12-22).
  // Spring re-recorded for one layout in every mode (whole and sliced agree).
  // Spring re-recorded again for its covered ways and posts (whole and sliced agree).
  spring: "fca95bbcb810008bb2d31f7e4c6615e54916f066b42ee63800e97e587daf7922",
  // Ypres re-recorded when its trench at Potsdam was straightened (whole and sliced agree, 2026-12-24).
  trench: "2bc3d9d1b7ec59c9eb32aab90daf4f38afee58fd62ea6d5d14fc94ce7292b99e",
  // Verdun re-recorded with the living Souville woods (whole and sliced agree).
  // ...and with Fort Souville's gate, its ditch and the road to it (2026-12-23).
  // ...and with the longer ravines (2027-01-02).
  verdun: "b84136ba422d8f980c8a493d911e8c8f185c0c201646e0beaaa24db8a317f87a",
  earth: "311f196545004ebe69ddb6015d5755fa39454e7c1a6d262e10145405f9807183",
  chalk: "e3f8d4c931226675ed01150215b471c4342d191eccdee56fbb01c13e76d0570d",
  sky: "e3077d7aba5b8c9e91217ee8e156bd8b199eb034ebfe5fa89a85c42143d941fe",
};
describe("baked textures as jobs", () => {
  it("bake the same ground atlas whole or in slices", async () => {
    const whole = groundSurfacePixels(trenchMap, 128);
    expect(digest(whole.diffuse, whole.normal, whole.gloss)).toBe(recorded.trench);
    const sliced = await runSliced(groundSurfacePixelsWork(verdunMap, 128), { budgetMs: 1 });
    expect(digest(sliced.diffuse, sliced.normal, sliced.gloss)).toBe(recorded.verdun);
    // Spring Offensive's churn grid is baked in slices before the atlas.
    const spring = await runSliced(groundSurfacePixelsWork(springOffensiveMap, 96), { budgetMs: 1 });
    expect(digest(spring.diffuse, spring.normal, spring.gloss)).toBe(recorded.spring);
  }, 60_000);
  it("keep the earth tile and sky faces unchanged", async () => {
    const earth = earthPixels(64);
    expect(digest(earth.diffuse, earth.normal, earth.gloss)).toBe(recorded.earth);
    const chalk = earthPixels(64, true);
    expect(digest(chalk.diffuse, chalk.normal, chalk.gloss)).toBe(recorded.chalk);
    const look = lookFor(trenchMap),
      sun: [number, number, number] = [0.3, 0.8, 0.5];
    expect(digest(...skyCubemapFaces(look, sun, 16, 0.6))).toBe(recorded.sky);
    expect(digest(...(await runSliced(skyCubemapFacesWork(look, sun, 16, 0.6), { budgetMs: 0 })))).toBe(recorded.sky);
  });
});
