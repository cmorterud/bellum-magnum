import { expect, it } from "vitest";
import { fogChunk } from "./height-fog";
import { hazeSector, hazeToward, horizonHaze, horizonOpen, skylineTone } from "./horizon-haze";
import { mapScenes } from "./maps/scenes";
import { skylineAt } from "./skylines";
import { verdunMap } from "./verdun-map";

// Douaumont's ridge hung over a bank of pale woods: they faded to the sky's
// colour while it stood dark behind them.
it("fades the land before a skyline to the skyline's own colour", () => {
  expect(fogChunk).toContain("haze = mix(haze, bmHaze.rgb, land)");
  // Whole before the fog closes, so nothing stands pale in front of it.
  expect(horizonHaze.far).toBeLessThan(1);
});

it("keeps a skyline hidden while the morning mist would hide the land it stands on", () => {
  const { fog, fogLift } = mapScenes.verdun!.look;
  expect(horizonOpen(fogLift!.end, fog.end)).toBeLessThan(0.01);
  expect(horizonOpen(fog.end, fog.end)).toBe(1);
  // Ypres sees its Cloth Hall through the rain.
  const ypres = mapScenes.trenches!;
  expect(horizonOpen(ypres.rainLook!.fog.end, ypres.rainLook!.fog.end)).toBe(1);
});

it("covers the whole ridge from anywhere on the field, and leaves the land behind the player alone", () => {
  const at = skylineAt.douaumont;
  for (const x of [-verdunMap.width / 2, 0, verdunMap.width / 2])
    for (const z of [-60, 0, 60]) {
      const [dx, dz, gone, whole] = hazeSector({ x, z }, at, at.half),
        toward = (px: number, pz: number) => ((px - x) * dx + (pz - z) * dz) / Math.hypot(px - x, pz - z);
      expect(whole).toBeGreaterThan(gone);
      expect(toward(at.x, at.z)).toBeGreaterThan(whole);
      for (const side of [-0.7, 0.7]) expect(toward(at.x, at.z + side * at.half)).toBeGreaterThan(whole);
      expect(toward(x - 50, z)).toBeLessThan(gone);
    }
});

it("warms toward the sun as the fog does, and darkens from there", () => {
  const fog = [0.8, 0.8, 0.7] as const,
    glow = [1, 0.7, 0.4] as const,
    settings = { falloff: 0.07, ref: 0, glow: 0.45 };
  const into = hazeToward(fog, glow, [1, 0, 0], [5, 0, 0], settings),
    away = hazeToward(fog, glow, [1, 0, 0], [-5, 0, 0], settings);
  expect(into[0]).toBeGreaterThan(away[0]);
  away.forEach((v, i) => expect(v).toBeCloseTo(fog[i]));
  expect(skylineTone(fog, 0)).toEqual(fog);
  for (const i of [0, 1, 2]) expect(skylineTone(fog, 0.5)[i]).toBeLessThan(fog[i]);
});
