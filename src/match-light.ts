import { hexColor, type MapLook } from "./map-look";
import { fogLifted } from "./morning-fog";

// Light and weather over a match (polish E8): the sun climbing on Spring
// Offensive and Verdun, and Ypres's rain coming in showers that open the
// distance and lift the light between squalls. Pure: match time in, the
// light to draw out. Presentation only, but for Spring Offensive's fog: its
// times come from src/morning-fog.ts, which also limits what soldiers see.

export type MatchLight = {
  elevation: number;
  azimuth: number;
  intensity: number;
  // sRGB 0-1.
  color: [number, number, number];
  shadowStrength: number;
  fogStart: number;
  fogEnd: number;
};

const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// How far along its path the sun is: eased in and out, held at the end.
export const sunProgress = (look: Pick<MapLook, "sunPath">, seconds: number) =>
  look.sunPath ? smooth(Math.min(1, Math.max(0, seconds / look.sunPath.seconds))) : 0;

// `dry` is the map's own look and `wet` its rain look, when it is raining
// with shower strength `shower` (src/weather.ts rainIntensity). Between
// squalls the light goes a third of the way back toward the dry look.
export function matchLight(dry: MapLook, seconds: number, wet?: MapLook, shower = 1): MatchLight {
  const base = wet ?? dry,
    k = sunProgress(base, seconds),
    path = base.sunPath;
  const from = hexColor(base.sun.color),
    to = path ? hexColor(path.color) : from;
  const light: MatchLight = {
    elevation: path ? lerp(base.sun.elevation, path.elevation, k) : base.sun.elevation,
    azimuth: path ? lerp(base.sun.azimuth, path.azimuth, k) : base.sun.azimuth,
    intensity: path ? lerp(base.sun.intensity, path.intensity, k) : base.sun.intensity,
    color: [0, 1, 2].map((i) => lerp(from[i], to[i], k)) as [number, number, number],
    shadowStrength: path ? lerp(base.sun.shadowStrength, path.shadowStrength, k) : base.sun.shadowStrength,
    fogStart: base.fog.start,
    fogEnd: base.fog.end,
  };
  if (wet) {
    // A lull: part way back to the dry day's light and distance.
    const lull = Math.max(0, Math.min(1, 1 - shower)) * 0.4,
      dryColor = hexColor(dry.sun.color);
    light.intensity = lerp(light.intensity, dry.sun.intensity, lull);
    light.shadowStrength = lerp(light.shadowStrength, dry.sun.shadowStrength, lull * 0.8);
    light.color = light.color.map((c, i) => lerp(c, dryColor[i], lull)) as [number, number, number];
    light.fogStart = lerp(wet.fog.start, dry.fog.start, lull);
    light.fogEnd = lerp(wet.fog.end, dry.fog.end, lull);
    // And the heaviest of a squall closes the distance a little more.
    const squall = Math.max(0, shower - 0.9) * 10;
    light.fogEnd *= 1 - 0.12 * squall;
  }
  return light;
}

// Degrees the sun may move before the sky (its glow) and the lighting
// cubemap are baked again, a slice at a time over a few seconds.
export const skyRebakeDegrees = 3;

// How far the morning fog (MapLook.fogLift) has thinned, 0 (thick, the
// whistle) to 1 (lifted), eased. A filmed camera high over the field (the
// match intro's flight, the landing's live battle) looks down through the
// fog's thin top rather than along the ground, and has objectives to show
// beyond 55 m: it sees the lifted distance from `aloft.full` meters up and
// the ground fog again by `aloft.from`, so the intro's drop eases back into
// what the player sees. That view is presentation only; the fog on the ground
// also hides men where the map says so (src/morning-fog.ts).
export const fogAloft = { from: 3, full: 16 };
export function fogLiftProgress(lift: { seconds: number }, seconds: number, filmHeight?: number) {
  const time = fogLifted(seconds, lift.seconds);
  if (filmHeight === undefined) return time;
  const up = smooth(Math.min(1, Math.max(0, (filmHeight - fogAloft.from) / (fogAloft.full - fogAloft.from))));
  return Math.max(time, up);
}
