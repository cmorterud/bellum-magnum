import type * as pc from "playcanvas";
import { deviceChunks } from "./shader-chunks";

// The last touches on the image, after tone mapping (Medium and High only,
// where PlayCanvas's CameraFrame runs):
//
// - Bloom: only the brightest light glows. The scene is drawn in high dynamic
//   range and the threshold sits above anything sunlit (Gallipoli's midday
//   sand stays under 0.8), so muzzle flashes, fires, flares, tracers and lamps
//   (emissive 2-6) bleed light while the sky, chalk and sand do not.
// - Sharpening: PlayCanvas's contrast-adaptive sharpen. Takes the softness off
//   screens that draw below their native pixel ratio (Retina at 1x).
// - Film grain: fine, moving, strongest in the mid-darks and faint in
//   highlights, so it reads as film rather than a dirty screen.
// - Dither: half a step of noise in display space, so fog and sky gradients
//   don't band into stripes.
//
// Grain and dither are a few lines in the compose shader's end hook; bloom and
// sharpening are the engine's own settings. Grain and dither cost almost
// nothing; bloom is one extra half-resolution blur chain.
//
// `?finish=0` turns all four off, for before/after shots and frame times;
// `?bloom=strength[,threshold]` overrides the bloom, for tuning.

export interface PostFinish {
  bloom: number;
  bloomThreshold: number;
  sharpness: number;
  grain: number;
  dither: boolean;
}

// Night maps get a touch more glow (a flare is the brightest thing there) and
// more grain (dark film is grainier).
export function postFinishFor(night: boolean, enabled = true): PostFinish {
  if (!enabled) return { bloom: 0, bloomThreshold: 0, sharpness: 0, grain: 0, dither: false };
  return {
    bloom: night ? 0.5 : 0.45,
    bloomThreshold: night ? 0.65 : 0.8,
    sharpness: 0.35,
    grain: night ? 0.022 : 0.014,
    dither: true,
  };
}

const bloomOverride = () => {
  const v = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("bloom");
  const [intensity, threshold] = (v ?? "").split(",").map(Number);
  return v === null || !Number.isFinite(intensity)
    ? undefined
    : { intensity: Math.max(0, intensity), threshold: Number.isFinite(threshold) ? Math.max(0, threshold) : undefined };
};

export const postFinishEnabled = () => typeof location === "undefined" || new URLSearchParams(location.search).get("finish") !== "0";

// Display-space grain and dither for the compose shader's end hook. `result`
// is linear there (gamma is applied after the hook), so the noise is added to
// the gamma-encoded value and decoded back.
export function finishShader(finish: Pick<PostFinish, "grain" | "dither">) {
  if (finish.grain <= 0 && !finish.dither) return { declarations: "", end: "" };
  const declarations = `
uniform float uFinishTime;
float finishHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;
  const lines = ["{", "  vec3 finishG = pow(max(result, vec3(0.0)), vec3(1.0 / 2.2));", "  vec2 finishPx = gl_FragCoord.xy;"];
  if (finish.grain > 0) {
    lines.push(
      "  vec2 finishSeed = finishPx + fract(uFinishTime * vec2(7.31, 3.17)) * vec2(311.7, 173.3);",
      "  float finishN = finishHash(finishSeed) + finishHash(finishSeed + 57.3) - 1.0;",
      "  float finishL = dot(finishG, vec3(0.299, 0.587, 0.114));",
      `  finishG += finishN * ${finish.grain.toFixed(4)} * mix(1.0, 0.3, smoothstep(0.25, 0.9, finishL)) * (0.35 + 0.65 * smoothstep(0.0, 0.08, finishL));`,
    );
  }
  if (finish.dither) lines.push("  finishG += (finishHash(finishPx * 1.37 + 11.0) + finishHash(finishPx * 0.71 + 3.0) - 1.0) / 255.0;");
  lines.push("  result = pow(max(finishG, vec3(0.0)), vec3(2.2));", "}");
  return { declarations, end: lines.join("\n") };
}

// The same for WebGPU.
export function finishShaderWGSL(finish: Pick<PostFinish, "grain" | "dither">) {
  if (finish.grain <= 0 && !finish.dither) return { declarations: "", end: "" };
  const declarations = `
uniform uFinishTime: f32;
fn finishHash(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;
  const lines = ["{", "  var finishG = pow(max(result, vec3f(0.0)), vec3f(1.0 / 2.2));", "  let finishPx = pcPosition.xy;"];
  if (finish.grain > 0) {
    lines.push(
      "  let finishSeed = finishPx + fract(uniform.uFinishTime * vec2f(7.31, 3.17)) * vec2f(311.7, 173.3);",
      "  let finishN = finishHash(finishSeed) + finishHash(finishSeed + 57.3) - 1.0;",
      "  let finishL = dot(finishG, vec3f(0.299, 0.587, 0.114));",
      `  finishG += finishN * ${finish.grain.toFixed(4)} * mix(1.0, 0.3, smoothstep(0.25, 0.9, finishL)) * (0.35 + 0.65 * smoothstep(0.0, 0.08, finishL));`,
    );
  }
  if (finish.dither) lines.push("  finishG += (finishHash(finishPx * 1.37 + 11.0) + finishHash(finishPx * 0.71 + 3.0) - 1.0) / 255.0;");
  lines.push("  result = pow(max(finishG, vec3f(0.0)), vec3f(2.2));", "}");
  return { declarations, end: lines.join("\n") };
}

const ticking = new WeakSet<pc.AppBase>();

// Applies the finish to a CameraFrame; call frame.update() afterwards.
export function applyPostFinish(app: pc.AppBase, frame: pc.CameraFrame, finish: PostFinish) {
  const override = bloomOverride();
  frame.bloom.intensity = override?.intensity ?? finish.bloom;
  frame.bloom.threshold = override?.threshold ?? finish.bloomThreshold;
  frame.rendering.sharpness = finish.sharpness;
  const device = app.graphicsDevice as pc.GraphicsDevice;
  const chunks = deviceChunks(device);
  if (!chunks) return;
  const shader = chunks.language === "wgsl" ? finishShaderWGSL(finish) : finishShader(finish);
  // The compose pass rebuilds its shader when these chunks change.
  chunks.map.set("composeDeclarationsPS", shader.declarations);
  chunks.map.set("composeMainEndPS", shader.end);
  if (finish.grain > 0 && !ticking.has(app)) {
    ticking.add(app);
    const time = device.scope.resolve("uFinishTime");
    let t = 0;
    app.on("update", (dt: number) => {
      t = (t + dt) % 1000;
      time.setValue(t);
    });
  }
}
