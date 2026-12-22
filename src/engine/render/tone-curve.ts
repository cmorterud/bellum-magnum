import type * as pc from "playcanvas";
import { restEye } from "./eye-adaptation";
import { deviceChunks, type ChunkPair } from "./shader-chunks";

// One colour pipeline on every graphics level (visual upgrades idea 1).
//
// Medium and High draw the scene in HDR and CameraFrame's compose pass grades
// it (src/rendering.ts setQuality). Low has no CameraFrame: each material
// tone maps its own pixels, and until now that meant no grade and no vignette,
// so Low lost every map's palette. This replaces the engine's NEUTRAL tone map
// chunk, which every Low material, particle and the sky include, with one that
// grades first (the compose pass's tint, brightness and saturation, in the same
// order, with a hue-safe contrast), then runs
// the tone curve, then vignettes.
//
// Everything is driven by uniforms, so changing level mid-match (Auto quality)
// or switching curve compiles nothing new:
// - bmGradeOn: 1 on Low, 0 where CameraFrame grades (its compose pass includes
//   this chunk too, so the grade must not run twice).
// - bmToneCurve: 0 = Khronos PBR Neutral (the engine's), 1 = filmic (ACES
//   fitted, hue kept by applying it to luminance-scaled colour).
//
// `?tone=neutral|filmic` picks the curve for comparisons.

export type ToneCurve = "neutral" | "filmic";

export const toneCurveFor = (): ToneCurve => {
  const v = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("tone");
  return v === "neutral" ? "neutral" : v === "filmic" ? "filmic" : defaultToneCurve;
};
// Neutral stays the default: the maps' exposure and ambient were tuned on it,
// and their lit ground sits near 1.0 in HDR, where filmic's shoulder takes
// 15-25% off (captures 2026-12-12: every map darker and greyer). Filmic is
// kept behind ?tone=filmic for a later retune of every map's exposure.
export const defaultToneCurve: ToneCurve = "neutral";

const toneMapGLSL = `
uniform float bmGradeOn;
// Eye adaptation's exposure (eye-adaptation.ts). Only the compose shader sets
// it, from a one-pixel texture; no other shader reads that texture.
float bmAdapt = 1.0;
uniform highp sampler2D bmEyeState;
uniform float bmToneCurve;
uniform vec3 bmGrade;
uniform vec3 bmTint;
uniform vec4 bmVignette;
uniform vec2 bmViewport;
vec3 bmNeutral(vec3 color) {
  float startCompression = 0.8 - 0.04;
  float desaturation = 0.15;
  float x = min(color.r, min(color.g, color.b));
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= offset;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < startCompression) return color;
  float d = 1. - startCompression;
  float newPeak = 1. - d * d / (peak + d - startCompression);
  color *= newPeak / peak;
  float g = 1. - 1. / (desaturation * (peak - newPeak) + 1.);
  return mix(color, newPeak * vec3(1, 1, 1), g);
}
// Filmic: the ACES fitted curve (Narkowicz) run on luminance, with the
// colour scaled to match, so hue and saturation hold through the shoulder
// instead of washing to grey; only colour pushed past white blends toward
// it. Scaled so mid grey lands where Neutral puts it, so each map's exposure
// keeps its meaning; highlights roll off instead of clipping.
float bmAces(float x) {
  x *= 0.6;
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
vec3 bmFilmic(vec3 color) {
  float l = dot(color, vec3(0.2126, 0.7152, 0.0722));
  vec3 c = color * (bmAces(l) / max(l, 1e-5));
  float peak = max(c.r, max(c.g, c.b));
  return peak > 1.0 ? mix(c / peak, vec3(1.0), clamp((peak - 1.0) * 0.5, 0.0, 1.0)) : c;
}
vec3 toneMap(vec3 color) {
  if (bmGradeOn > 0.5) {
    color *= bmTint;
    color *= bmGrade.x;
    float grey = dot(color, vec3(0.3, 0.59, 0.11));
    grey = grey / max(1.0, max(color.r, max(color.g, color.b)));
    color = mix(vec3(grey), color, bmGrade.z);
    // Contrast as a power curve about linear mid grey. CameraFrame's linear
    // mix about 0.5 drives dark channels below zero, which on Low (no mist
    // billboards lifting the darks) turned dark bark pure red.
    color = 0.18 * pow(max(color, vec3(0.0)) / 0.18, vec3(bmGrade.y));
  }
  color *= getExposure() * bmAdapt;
  color = mix(bmNeutral(color), bmFilmic(color), bmToneCurve);
  if (bmGradeOn > 0.5 && bmVignette.x > 0.0) {
    vec2 uv = gl_FragCoord.xy / bmViewport * 2.0 - 1.0;
    float r = length(uv * mix(vec2(1.0), vec2(bmViewport.x / bmViewport.y, 1.0), bmVignette.w) * 0.70710678);
    color *= 1.0 - bmVignette.x * smoothstep(bmVignette.y, bmVignette.z, r);
  }
  return color;
}
`;

const toneMapWGSL = `
uniform bmGradeOn: f32;
var<private> bmAdapt: f32 = 1.0;
var bmEyeState: texture_2d<uff>;
uniform bmToneCurve: f32;
uniform bmGrade: vec3f;
uniform bmTint: vec3f;
uniform bmVignette: vec4f;
uniform bmViewport: vec2f;
fn bmNeutral(colorIn: vec3f) -> vec3f {
  let startCompression = 0.8 - 0.04;
  let desaturation = 0.15;
  let x = min(colorIn.r, min(colorIn.g, colorIn.b));
  var color = colorIn - vec3f(select(0.04, x - 6.25 * x * x, x < 0.08));
  let peak = max(color.r, max(color.g, color.b));
  if (peak < startCompression) { return color; }
  let d = 1.0 - startCompression;
  let newPeak = 1.0 - d * d / (peak + d - startCompression);
  color *= newPeak / peak;
  let g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
  return mix(color, vec3f(newPeak), g);
}
fn bmAces(xIn: f32) -> f32 {
  let x = xIn * 0.6;
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
fn bmFilmic(color: vec3f) -> vec3f {
  let l = dot(color, vec3f(0.2126, 0.7152, 0.0722));
  let c = color * (bmAces(l) / max(l, 1e-5));
  let peak = max(c.r, max(c.g, c.b));
  if (peak > 1.0) { return mix(c / peak, vec3f(1.0), clamp((peak - 1.0) * 0.5, 0.0, 1.0)); }
  return c;
}
fn toneMap(colorIn: vec3f) -> vec3f {
  var color = colorIn;
  if (uniform.bmGradeOn > 0.5) {
    color *= uniform.bmTint;
    color *= uniform.bmGrade.x;
    var grey = dot(color, vec3f(0.3, 0.59, 0.11));
    grey = grey / max(1.0, max(color.r, max(color.g, color.b)));
    color = mix(vec3f(grey), color, uniform.bmGrade.z);
    color = 0.18 * pow(max(color, vec3f(0.0)) / 0.18, vec3f(uniform.bmGrade.y));
  }
  color *= getExposure() * bmAdapt;
  color = mix(bmNeutral(color), bmFilmic(color), uniform.bmToneCurve);
  if (uniform.bmGradeOn > 0.5 && uniform.bmVignette.x > 0.0) {
    let uv = pcPosition.xy / uniform.bmViewport * 2.0 - 1.0;
    let r = length(uv * mix(vec2f(1.0), vec2f(uniform.bmViewport.x / uniform.bmViewport.y, 1.0), uniform.bmVignette.w) * 0.70710678);
    color *= 1.0 - uniform.bmVignette.x * smoothstep(uniform.bmVignette.y, uniform.bmVignette.z, r);
  }
  return color;
}
`;

export const toneMapChunk: ChunkPair = { glsl: toneMapGLSL, wgsl: toneMapWGSL };
const readEye: ChunkPair = {
  glsl: "bmAdapt = texelFetch(bmEyeState, ivec2(0), 0).g;",
  wgsl: "bmAdapt = textureLoad(bmEyeState, vec2i(0), 0).g;",
};

// Installs the chunk; call once before any material compiles.
export function installToneCurve(device: pc.GraphicsDevice) {
  const chunks = deviceChunks(device);
  if (!chunks) return false;
  chunks.map.set("tonemappingNeutralPS", toneMapChunk[chunks.language]);
  chunks.map.set("composeMainStartPS", readEye[chunks.language]);
  restEye(device);
  return true;
}

export interface ToneState {
  gradeOn: boolean;
  curve: ToneCurve;
  grade: { brightness: number; contrast: number; saturation: number; tint: [number, number, number] };
  vignette: number;
  viewport: [number, number];
}

// Sets the chunk's uniforms (global scope values, so they reach every shader).
export function applyToneState(device: pc.GraphicsDevice, s: ToneState) {
  const scope = device.scope;
  scope.resolve("bmGradeOn").setValue(s.gradeOn ? 1 : 0);
  scope.resolve("bmToneCurve").setValue(s.curve === "filmic" ? 1 : 0);
  scope.resolve("bmGrade").setValue([1 + s.grade.brightness, s.grade.contrast, s.grade.saturation]);
  scope.resolve("bmTint").setValue(s.grade.tint);
  // Same shape as the CameraFrame vignette set in setQuality: inner 0.55, outer 1.35, curvature 0.6.
  scope.resolve("bmVignette").setValue([s.vignette, 0.55, 1.35, 0.6]);
  scope.resolve("bmViewport").setValue([Math.max(1, s.viewport[0]), Math.max(1, s.viewport[1])]);
}
