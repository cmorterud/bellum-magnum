import { nightField } from "./night";
import type { MapDefinition } from "./map";
import { mapTraits } from "./map-traits";

// Light shafts through the morning mist (PlayCanvas's volumetric fog pass):
// the low sun on Ypres, the Spring Offensive and Verdun lights the haze, and
// shadowed air behind ruins, stumps and parapets stays dark, so the light
// comes through in shafts. High quality only, on these misty maps only.
//
// It marches through the sun's shadow map for each pixel at half resolution,
// so it is off by default until a real-GPU profile shows what it costs
// (`npm run profile` with and without `&shafts=1`). `?shafts=1` turns it on.

export interface LightShafts {
  density: number;
  heightFalloff: number;
  anisotropy: number;
  intensity: number;
  maxDistance: number;
  steps: number;
  scale: number;
}

// The mist dims what lies behind it less than it glows, and its shaded side
// takes the sky's light, so looking away from the sun doesn't go grey-dark.
export const shaftAir = { extinction: 0.5, ambientIntensity: 0.15 };

const misty: Partial<Record<MapDefinition["id"], LightShafts>> = {
  trenches: { density: 0.006, heightFalloff: 0.09, anisotropy: 0.6, intensity: 0.9, maxDistance: 140, steps: 20, scale: 0.5 },
  "spring-offensive": { density: 0.0055, heightFalloff: 0.08, anisotropy: 0.6, intensity: 0.9, maxDistance: 150, steps: 20, scale: 0.5 },
  verdun: { density: 0.005, heightFalloff: 0.08, anisotropy: 0.55, intensity: 0.8, maxDistance: 130, steps: 20, scale: 0.5 },
};

misty.souville = misty.verdun;

export function lightShaftsFor(map: Pick<MapDefinition, "id" | "night" | "hold">, enabled: boolean): LightShafts | undefined {
  if (!enabled || nightField(map)) return undefined;
  return misty[map.id];
}

export const lightShaftsEnabled = (map?: Pick<MapDefinition, "id">) => {
  const flag = typeof location !== "undefined" ? new URLSearchParams(location.search).get("shafts") : null;
  return flag === "1" || (flag !== "0" && !!map && !!mapTraits(map).lightShafts);
};
