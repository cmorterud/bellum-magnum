import type { Atmosphere } from "./atmosphere";
import type { MapDefinition } from "./map";
import { mapScenes } from "./maps/scenes";

// Each map's light and mood: sun, generated sky, fog and colour grade.
// Colours are sRGB hex. The sky's horizon colour is also the fog colour, so
// distant ground fades into the sky without a seam.
export interface MapLook {
  sun: { color: string; intensity: number; elevation: number; azimuth: number; shadowStrength: number };
  sky: { zenith: string; horizon: string; ground: string; clouds: number; cloud: string; glow: string };
  // A clear night behind broken cloud (src/sky.ts): the light the moon lays along the edges of the
  // cloud round it, and how many stars show in the gaps, 0 to 1. The moon stands where `sun` does.
  moonlit?: { rim: string; stars: number };
  fog: { start: number; end: number };
  grade: { brightness: number; contrast: number; saturation: number; tint: string };
  vignette: number;
  exposure: number;
  // How much brighter the sky's ambient light is than the sky looks.
  ambient: number;
  // Camera far clip in metres; fog must close before it. Default 210 (180 on the test yard).
  farClip?: number;
  // Ground mist, brazier and crater smoke, cloth on the wire (src/atmosphere.ts).
  atmosphere?: Atmosphere;
  // How bright a flare looks against the usual, for ground that takes the light badly.
  flare?: number;
  // Night maps: what the eye makes out unaided. A soft light that travels with
  // the viewer and reaches about as far as the map's sight rule, so distant
  // ground is dark until a lamp, a flare or a burst lights it.
  nightVision?: { color: string; intensity: number; range: number };
  // A map in the sky looks down on a sea of cloud instead of ground: sunlit
  // tops over shaded hollows, `scale` puffs per unit of view slope.
  cloudSea?: { top: string; shade: string; scale: number };
  // Fog that starts this close and opens out to `fog` over `seconds` of match
  // time: a morning fog lifting. Presentation only; bots see as usual.
  fogLift?: { start: number; end: number; seconds: number };
  // The sun climbing over a match (src/match-light.ts): where it, its colour
  // and its strength have got to after `seconds` of match time, eased from
  // `sun`. Presentation only.
  sunPath?: { seconds: number; elevation: number; azimuth: number; intensity: number; color: string; shadowStrength: number };
  // Height fog and sun glow in the haze (src/height-fog.ts). Omitted = the
  // defaults there; null = plain distance fog (a ship in the sky, a fort's
  // galleries).
  heightFog?: Partial<{ falloff: number; ref: number; glow: number }> | null;
  // Living ground laid over the painted soil (src/ground-layers.ts): how much
  // of the open ground is under grass (0..1), its fresh and dry colours, and
  // the stone the roads are set in (none = beaten earth tracks). Omitted = soil and painted grass only.
  ground?: { cover: number; green: string; straw: string; setts?: string };
}

// Daylight maps keep shadowStrength near 0.7 and ambient near 2 with a light
// ground bounce: darker shadows over weaker fill read as one lamp (2026-12-06).

export const mapLooks = Object.fromEntries(Object.entries(mapScenes).map(([id, scene]) => [id, scene.look])) as Record<
  MapDefinition["id"],
  MapLook
>;

export const lookFor = (map: Pick<MapDefinition, "id">, rain = false) =>
  (rain ? mapScenes[map.id]?.rainLook : undefined) ?? mapLooks[map.id] ?? mapLooks.training;

// Unit vector pointing toward the sun.
export function sunDirection(look: MapLook): [number, number, number] {
  const e = (look.sun.elevation * Math.PI) / 180,
    a = (look.sun.azimuth * Math.PI) / 180;
  return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
}

export const hexColor = (hex: string): [number, number, number] =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
