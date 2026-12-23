// The land in front of a skyline (src/skylines.ts). A skyline stands darker than
// the sky, but the woods and ground before it lie deep in the fog and took the
// sky's own pale colour, so the ridge hung in the air over a bank of cloud.
// Toward a skyline the fog's colour therefore goes over, with distance, to the
// skyline's own: the far land darkens into it and carries it. Presentation only.
import type { HeightFog } from "./height-fog";

type Rgb = readonly [number, number, number];

export const horizonHaze = {
  // How thin a morning's mist must be before a skyline shows at all, and when
  // it shows in full: shares of the day's own sight. Before that even the
  // field's own trees are lost in it, and nothing past them could be seen.
  from: 0.45,
  full: 0.8,
  // Where along the fog's length the land begins to take the skyline's colour, and has it.
  near: 0.4,
  far: 0.85,
  // Its reach to each side, in half widths of the skyline: whole, and gone.
  // Wide, or from the air the dark land ends at an edge of its own.
  side: [0.9, 3.4],
  // It is gone by here (radians) however near the skyline is.
  widest: 2.4,
  // Metres over the skyline's foot where it gives out: a balloon or an
  // aeroplane above the ridge fades into the sky as ever.
  over: [24, 44],
} as const;

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** How much of a skyline the mist lets through, 0 to 1. */
export function horizonOpen(fogEnd: number, dayEnd: number) {
  const t = clamp((fogEnd / dayEnd - horizonHaze.from) / (horizonHaze.full - horizonHaze.from));
  return t * t * (3 - 2 * t);
}

/** The haze's own colour that way (sRGB): the fog's, warmed where the sun is behind it, as src/height-fog.ts does. */
export function hazeToward(fog: Rgb, glow: Rgb, sun: Rgb, toward: Rgb, settings: HeightFog | undefined): Rgb {
  if (!settings) return fog;
  const length = Math.hypot(...toward) || 1,
    facing = Math.max(0, (toward[0] * sun[0] + toward[1] * sun[1] + toward[2] * sun[2]) / length),
    k = facing ** 6 * settings.glow;
  const mix = (i: number) => (fog[i] ** 2.2 * (1 - k) + glow[i] * k) ** (1 / 2.2);
  return [mix(0), mix(1), mix(2)];
}

/** That colour taken down toward a cold dark: a skyline's, and the far land's before it. */
export const skylineTone = ([r, g, b]: Rgb, k: number): Rgb => [r * (1 - k), g * (1 - k * 0.95), b * (1 - k * 0.86)];

/** The fog shader's bmHazeAt: which way the skyline lies, and the cosines where its reach is gone and whole. */
export function hazeSector(eye: { x: number; z: number }, at: { x: number; z: number }, half: number) {
  const dx = at.x - eye.x,
    dz = at.z - eye.z,
    away = Math.hypot(dx, dz) || 1,
    angle = Math.atan2(half, away),
    [whole, gone] = horizonHaze.side;
  return [dx / away, dz / away, Math.cos(Math.min(horizonHaze.widest, angle * gone)), Math.cos(angle * whole)];
}
