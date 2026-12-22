import type { Atmosphere } from "./atmosphere";
import type { MapDefinition } from "./map";

// Each map's light and mood: sun, generated sky, fog and colour grade.
// Colours are sRGB hex. The sky's horizon colour is also the fog colour, so
// distant ground fades into the sky without a seam.
export interface MapLook {
  sun: { color: string; intensity: number; elevation: number; azimuth: number; shadowStrength: number };
  sky: { zenith: string; horizon: string; ground: string; clouds: number; cloud: string; glow: string };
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
export const mapLooks: Record<MapDefinition["id"], MapLook> = {
  "test-yard": {
    sun: { color: "#ffe4b8", intensity: 1.55, elevation: 58, azimuth: -30, shadowStrength: 0.68 },
    sky: { zenith: "#8a979e", horizon: "#b4b1a3", ground: "#77725f", clouds: 0.55, cloud: "#c9c4b5", glow: "#f3e2bd" },
    fog: { start: 35, end: 115 },
    grade: { brightness: 0, contrast: 1, saturation: 0.9, tint: "#fff3e3" },
    vignette: 0.22,
    exposure: 1.08,
    ambient: 1.95,
  },
  // Cold grey dawn over no man's land: a low warm sun under a heavy cloud
  // deck, long shadows, mist lying in the field and pooled in the trenches.
  trenches: {
    sun: { color: "#f2c9a0", intensity: 1.15, elevation: 14, azimuth: 70, shadowStrength: 0.6 },
    sky: { zenith: "#66758a", horizon: "#aab0b3", ground: "#47483f", clouds: 0.85, cloud: "#959aa0", glow: "#efc497" },
    // Long enough to layer the distant woods, ruins and balloons into the haze.
    fog: { start: 30, end: 280 },
    // Tuned on a real GPU, which renders shade far darker than CI's software
    // renderer: a Blue player faces east into this sun, at banks lit only by
    // the sky. Ambient this high keeps them readable; the sky does the mood.
    grade: { brightness: 0, contrast: 1.06, saturation: 0.78, tint: "#e4ecf3" },
    vignette: 0.36,
    exposure: 1.1,
    ambient: 1.9,
    farClip: 420,
    atmosphere: { fieldMist: 0.2, trenchMist: 0.16 },
    ground: { cover: 0.3, green: "#5c6038", straw: "#8b8258", setts: "#7d7a73" },
  },
  // A moonless, overcast night. The sky gives almost nothing: unlit ground is
  // black beyond what the eye makes out at about fifteen meters. Fog stays
  // far, so ground lit by a lamp, a flare or a burst shows at any distance.
  "night-raid": {
    sun: { color: "#a9c0ea", intensity: 0.16, elevation: 48, azimuth: -40, shadowStrength: 0 },
    sky: { zenith: "#1c2536", horizon: "#0b0f15", ground: "#07090c", clouds: 0.7, cloud: "#161d2a", glow: "#141b28" },
    fog: { start: 60, end: 260 },
    grade: { brightness: 0, contrast: 1.04, saturation: 0.6, tint: "#c8d8f6" },
    vignette: 0.45,
    exposure: 1.4,
    ambient: 1.0,
    farClip: 420,
    atmosphere: { fieldMist: 0.03, trenchMist: 0.03 },
    nightVision: { color: "#a9bfe6", intensity: 1.5, range: 21 },
  },
  // 21 March 1918: thick white fog over the chalk at dawn, burning off as
  // the sun climbs behind the German lines.
  "spring-offensive": {
    sun: { color: "#f4dcb8", intensity: 1.05, elevation: 18, azimuth: 80, shadowStrength: 0.5 },
    sky: { zenith: "#7d8a98", horizon: "#c3c6c2", ground: "#55564b", clouds: 0.7, cloud: "#b9bcba", glow: "#f1d6ae" },
    fog: { start: 40, end: 300 },
    fogLift: { start: 4, end: 55, seconds: 180 },
    // Ten minutes of the morning: the low sun climbs out of the fog and whitens.
    sunPath: { seconds: 600, elevation: 33, azimuth: 64, intensity: 1.32, color: "#f7ead8", shadowStrength: 0.68 },
    grade: { brightness: 0, contrast: 1.05, saturation: 0.8, tint: "#eef0ee" },
    vignette: 0.34,
    exposure: 1.1,
    ambient: 1.8,
    farClip: 440,
    atmosphere: { fieldMist: 0.26, trenchMist: 0.2, fieldWidth: 140 },
    // Downland turf at the end of winter: bleached straw with the first green.
    ground: { cover: 0.72, green: "#6b7444", straw: "#a69a68", setts: "#8b8880" },
  },
  // Midday in August at Anzac: a hard, high sun bleaching the scrub and the
  // sandstone, short black shadows, a pale sky and glare off the sea.
  gallipoli: {
    sun: { color: "#fff0d4", intensity: 2.05, elevation: 64, azimuth: -60, shadowStrength: 0.92 },
    sky: { zenith: "#6d93c2", horizon: "#e8dfc8", ground: "#7a6f56", clouds: 0.1, cloud: "#f6eedd", glow: "#fff2d2" },
    fog: { start: 70, end: 340 },
    grade: { brightness: 0.02, contrast: 1.1, saturation: 0.86, tint: "#fff6e6" },
    vignette: 0.22,
    exposure: 1.06,
    ambient: 1.3,
    farClip: 440,
  },
  // Dawn, 23 June 1916 (proposal item 5, 2026-12-09): the attack goes in at
  // first light. A low sun over the German side warms the mist through the
  // woods, which lifts as it climbs; the trees cast long shadows west.
  verdun: {
    sun: { color: "#ffdcb8", intensity: 1.25, elevation: 10, azimuth: 70, shadowStrength: 0.56 },
    sky: { zenith: "#7f90a4", horizon: "#dccbb0", ground: "#585f4c", clouds: 0.55, cloud: "#e4d6c4", glow: "#ffd7a4" },
    // Long enough to fold the far hills, woods and the fort's ridge into the haze.
    fog: { start: 45, end: 260 },
    // The dawn mist close in at the whistle, thinning over the first five minutes.
    fogLift: { start: 14, end: 120, seconds: 300 },
    grade: { brightness: 0.02, contrast: 1.06, saturation: 0.98, tint: "#fbf7ee" },
    vignette: 0.28,
    exposure: 1.2,
    ambient: 1.55,
    farClip: 400,
    // Ten minutes of the morning: the sun climbs out of the mist and whitens.
    sunPath: { seconds: 600, elevation: 27, azimuth: 78, intensity: 1.3, color: "#f5ebdc", shadowStrength: 0.68 },
    // Mist lies thick through the woods and pools in the trenches.
    atmosphere: { fieldMist: 0.26, trenchMist: 0.2, fieldWidth: 132 },
    // Coarse woodland grass and moss, only where the shelling left any.
    ground: { cover: 0.68, green: "#56613a", straw: "#827d55" },
  },
  // Nimy, Sunday 23 August 1914: a misty morning, the sun low over the
  // German side of the canal. The mist off the water burns away and the day
  // turns hot: the sun climbs and whitens, and shadows harden (item 7).
  village: {
    sun: { color: "#ffd9ae", intensity: 1.3, elevation: 17, azimuth: 74, shadowStrength: 0.58 },
    sky: { zenith: "#7c93ad", horizon: "#d9d3c3", ground: "#6f6a5a", clouds: 0.3, cloud: "#efe7d8", glow: "#ffe0b3" },
    fog: { start: 60, end: 190 },
    // Mist close in at the whistle, gone after the first four minutes.
    fogLift: { start: 12, end: 105, seconds: 240 },
    grade: { brightness: 0.01, contrast: 1.02, saturation: 0.9, tint: "#fff6ea" },
    vignette: 0.24,
    exposure: 1.08,
    ambient: 1.8,
    // Fifteen minutes into the day: a high white sun, hard shadows, heat haze.
    sunPath: { seconds: 900, elevation: 46, azimuth: 40, intensity: 1.85, color: "#fff4e4", shadowStrength: 0.76 },
    // Mist lying along the canal and the water meadows.
    atmosphere: { fieldMist: 0.18, trenchMist: 0.12, fieldWidth: 190 },
    // High summer: thick meadow going to seed, granite setts in the streets.
    ground: { cover: 0.92, green: "#5f7a38", straw: "#a89d58", setts: "#8f8c86" },
  },
  // A clear Vosges morning: low sun over the eastern ridge, cool shade in the
  // pines, haze filling the far end of the valley.
  sawmill: {
    sun: { color: "#fff0d8", intensity: 1.75, elevation: 34, azimuth: -60, shadowStrength: 0.7 },
    sky: { zenith: "#5d8fc4", horizon: "#cdd9dc", ground: "#6f7a5e", clouds: 0.3, cloud: "#f5f6f2", glow: "#fff1d6" },
    fog: { start: 80, end: 230 },
    grade: { brightness: 0, contrast: 1.02, saturation: 1.05, tint: "#f8fbf4" },
    vignette: 0.18,
    exposure: 1.03,
    ambient: 2,
    farClip: 240,
    atmosphere: { fieldMist: 0.14, trenchMist: 0, fieldWidth: 200 },
    // A mountain hay meadow in June, uncut because of the war.
    ground: { cover: 0.9, green: "#5b6839", straw: "#9d955f" },
  },
  // Plain daylight for practice.
  // Dusk above a sea of cloud: a low sun warms the hull, the sky deepens overhead.
  zeppelin: {
    sun: { color: "#ffc48a", intensity: 1.25, elevation: 9, azimuth: -68, shadowStrength: 0.8 },
    sky: { zenith: "#3c4a74", horizon: "#e8a77e", ground: "#b98f87", clouds: 0.35, cloud: "#f2c3a1", glow: "#ffd29a" },
    // Clear air at height: the raid's other ships read out to 300 m and more.
    fog: { start: 170, end: 680 },
    grade: { brightness: 0, contrast: 1.06, saturation: 1.05, tint: "#fff1e2" },
    vignette: 0.26,
    exposure: 1.02,
    ambient: 1.1,
    farClip: 820,
    cloudSea: { top: "#f6d6bb", shade: "#9a7f88", scale: 2.4 },
    heightFog: null,
  },
  // First light over Flanders: a low sun in the pilot's eyes on the way out,
  // long clear air, and the far country going into haze. Drawn by src/flight/view.ts.
  "flanders-sky": {
    sun: { color: "#ffd9a6", intensity: 1.75, elevation: 17, azimuth: 62, shadowStrength: 0.72 },
    sky: { zenith: "#5478a8", horizon: "#e9cfb0", ground: "#8c8a72", clouds: 0.42, cloud: "#fbe3c8", glow: "#ffd7a0" },
    fog: { start: 750, end: 4100 },
    grade: { brightness: 0, contrast: 1.06, saturation: 1.05, tint: "#fff4e6" },
    vignette: 0.24,
    exposure: 1.05,
    ambient: 1.85,
    farClip: 4600,
    heightFog: null,
  },
  "fort-vaux": {
    sun: { color: "#d5e5ed", intensity: 0.8, elevation: 55, azimuth: -42, shadowStrength: 0.9 },
    sky: { zenith: "#677b86", horizon: "#939e9d", ground: "#57554b", clouds: 0.8, cloud: "#b3c0c2", glow: "#d8ded7" },
    fog: { start: 34, end: 120 },
    grade: { brightness: 0, contrast: 1.05, saturation: 0.91, tint: "#f2f0e7" },
    // Lifted 2026-12-06 (Cody: "too dark"): the shade stays cool and the lamps
    // still pool, but the far end of a gallery reads.
    vignette: 0.2,
    exposure: 1.1,
    ambient: 1.1,
    heightFog: null,
  },
  // Late afternoon in March over the goods yard: a pale sun low behind the
  // sheds, a coal-smoke haze and long shadows down the sidings. Kept to the
  // daylight balance (shadows near 0.7 over a full sky fill) so the gaps
  // between wagons read at a glance.
  railhead: {
    sun: { color: "#ffd8a8", intensity: 1.35, elevation: 24, azimuth: -60, shadowStrength: 0.68 },
    sky: { zenith: "#75879a", horizon: "#c2b9a6", ground: "#5e584c", clouds: 0.6, cloud: "#d6cdbd", glow: "#f6d7aa" },
    fog: { start: 40, end: 150 },
    grade: { brightness: 0.01, contrast: 1.04, saturation: 0.86, tint: "#fff2e2" },
    vignette: 0.24,
    exposure: 1.1,
    ambient: 1.95,
  },
  // Full, even daylight (2026-12-06): a stronger sky fill and a lighter
  // ground bounce so shaded berm faces and walls don't read as lit by one lamp.
  training: {
    sun: { color: "#fff0d6", intensity: 1.45, elevation: 50, azimuth: -35, shadowStrength: 0.68 },
    sky: { zenith: "#7c98b4", horizon: "#c3c7c1", ground: "#7d7a66", clouds: 0.45, cloud: "#e6e6df", glow: "#fbeed5" },
    fog: { start: 50, end: 170 },
    grade: { brightness: 0.01, contrast: 1, saturation: 1, tint: "#ffffff" },
    vignette: 0.16,
    exposure: 1.1,
    ambient: 2.1,
  },
};

// The same ground under rain (src/weather.ts): the sun lost behind a low,
// dark deck, flat light with faint shadows, the distance closed in by the
// downpour and the colour washed out of everything.
export const rainLooks: Partial<Record<MapDefinition["id"], MapLook>> = {
  trenches: {
    sun: { color: "#d3d2cc", intensity: 0.8, elevation: 30, azimuth: 70, shadowStrength: 0.22 },
    sky: { zenith: "#4c5560", horizon: "#8a9196", ground: "#3c3d37", clouds: 1, cloud: "#6f767c", glow: "#a5abae" },
    fog: { start: 14, end: 190 },
    grade: { brightness: 0, contrast: 1.05, saturation: 0.76, tint: "#eaeceb" },
    vignette: 0.38,
    exposure: 1.2,
    ambient: 2.35,
    farClip: 420,
    atmosphere: { fieldMist: 0.2, trenchMist: 0.16 },
    ground: { cover: 0.3, green: "#50552f", straw: "#7b734c", setts: "#6c6a65" },
  },
};

export const lookFor = (map: Pick<MapDefinition, "id">, rain = false) =>
  (rain ? rainLooks[map.id] : undefined) ?? mapLooks[map.id] ?? mapLooks.training;

// Unit vector pointing toward the sun.
export function sunDirection(look: MapLook): [number, number, number] {
  const e = (look.sun.elevation * Math.PI) / 180,
    a = (look.sun.azimuth * Math.PI) / 180;
  return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
}

export const hexColor = (hex: string): [number, number, number] =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
