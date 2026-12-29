import type * as pc from "playcanvas";
import { smokeVeilGLSL } from "./smoke-veil";
import { deviceChunks } from "./shader-chunks";

// A trial look, off for players: `?style=comic` on the page's address draws the
// battle like an inked comic, to compare with the poster print (print-look.ts).
//
// - The sun's light falls in two flat steps and shadows have a hard edge,
//   in each material.
// - Fine texture is washed out: colour is read from a smaller picture, and the
//   last pass takes, of four patches round a pixel, the one most of one colour.
// - Ink lines round shapes and along their folds, found from the depth and
//   settled by temporal anti-aliasing like the poster's keylines.
// - One cool run of colours from ink to paper, with some of a thing's own
//   colour. Signals and fire keep all of theirs.
//
// It is chosen as the page loads and changes the shaders' own text, so without
// it nothing compiles or costs any different. Medium and High only.

export const comicRules = {
  /** Sizes to step a colour texture down. */
  blur: 1.5,
  /** The patch's reach in pixels of a picture 900 high. */
  patch: 2.0,
  /** Metres: lines round a shape fade out between these, lines along folds between those. */
  lineFade: [70, 170],
  foldFade: [14, 34],
  line: 0.92,
  /** Metres: what is thinner takes no outline. */
  thin: 0.08,
  /** How much of a thing's own colour is left, near and in the fog. */
  own: [0.62, 0.3],
  /** Dark to light, sRGB. */
  inks: [
    [0.055, 0.075, 0.115],
    [0.2, 0.26, 0.345],
    [0.46, 0.535, 0.61],
    [0.9, 0.925, 0.925],
  ],
};

export const comicLook = () => typeof location !== "undefined" && new URLSearchParams(location.search).get("style") === "comic";

const f = (n: number) => n.toFixed(4);
const v3 = (c: number[]) => `vec3(${c.map(f).join(", ")})`;

const lambert = `
float getLightDiffuse(vec3 worldNormal, vec3 viewDir, vec3 lightDirNorm) {
	float lit = max(dot(normalize(mix(dVertexNormalW, worldNormal, 0.25)), -lightDirNorm), 0.0);
	return smoothstep(0.10, 0.15, lit) * 0.55 + smoothstep(0.48, 0.53, lit) * 0.33;
}
`;

/** Swaps the lit shader's light for the stepped one. Call before anything compiles. */
export function installComicLight(device: pc.GraphicsDevice) {
  const chunks = deviceChunks(device);
  if (!chunks) return;
  chunks.set("lightDiffuseLambertPS", lambert);
  const light = chunks.get("lightFunctionLightPS");
  if (light) chunks.set("lightFunctionLightPS", light.replace("dAtten *= shadow;", "dAtten *= smoothstep(0.4, 0.6, shadow);"));
  // Glints go but for the strongest, which are one flat patch.
  const combine = chunks.get("combinePS");
  if (combine)
    chunks.set(
      "combinePS",
      combine
        .replace("ret += dSpecularLight;", "ret += vec3(0.35) * smoothstep(0.5, 0.6, dot(dSpecularLight, vec3(0.333)));")
        .replace("ret += dReflection.rgb * dReflection.a;", "ret += dReflection.rgb * dReflection.a * 0.4;"),
    );
  // Colour alone: read smaller, the cut-outs of wire and leaves would thin away.
  const diffuse = chunks.get("diffusePS");
  if (diffuse) chunks.set("diffusePS", diffuse.replaceAll("{STD_TEXTURE_BIAS}", f(comicRules.blur)));
}

// In place of the engine's sharpening, whose uniforms and place it takes: of
// the four quarters round a pixel, the mean of the one that varies least.
export const comicPatchChunk = `
#ifdef CAS
uniform float sharpness;
vec3 applyCas(vec3 color, vec2 uv, float sharpness) {
  vec2 step1 = sceneTextureInvRes * max(1.0, 1.0 / (sceneTextureInvRes.y * 900.0)) * ${f(comicRules.patch / 2)};
  vec3 best = color;
  float least = 1e9;
  for (int q = 0; q < 4; q++) {
    vec2 way = vec2(q == 0 || q == 3 ? 1.0 : -1.0, q < 2 ? 1.0 : -1.0) * step1;
    vec3 sum = vec3(0.0), squares = vec3(0.0);
    for (int i = 0; i < 9; i++) {
      vec3 c = min(texture2DLod(sceneTexture, uv + way * vec2(i % 3, i / 3), 0.0).rgb, vec3(8.0));
      sum += c;
      squares += c * c;
    }
    sum /= 9.0;
    vec3 spread = squares / 9.0 - sum * sum;
    float s = (spread.r + spread.g + spread.b) / (dot(sum, sum) + 1e-4);
    if (s < least) { least = s; best = sum; }
  }
  // A wire or a rifle against the sky is no texture: what stands out sharply stays.
  float was = dot(color, vec3(0.3, 0.59, 0.11)), now = dot(best, vec3(0.3, 0.59, 0.11));
  return mix(best, color, smoothstep(0.25, 0.45, abs(was - now) / max(max(was, now), 1e-3)));
}
#endif
`;

/** Takes the place of print-look's edges, by the same name and arguments. */
export const comicEdgeGLSL = `
uniform vec4 bmPrintLens;
float bmPrintDepth(ivec2 p, ivec2 size) {
  float d = texelFetch(uSceneDepthMap, clamp(p, ivec2(0), size - 1), 0).r;
  return bmPrintLens.x * bmPrintLens.y / (bmPrintLens.y - d * (bmPrintLens.y - bmPrintLens.x));
}
float bmPrintEdge(vec2 uv, out bool broken) {
  ivec2 size = textureSize(uSceneDepthMap, 0), p = ivec2(uv * vec2(size));
  float depth = bmPrintDepth(p, size);
  // Lines thin out with distance, so far things aren't all ink.
  int w = max(1, int(float(size.y) / mix(480.0, 1000.0, smoothstep(6.0, 40.0, depth)) + 0.5));
  float l = bmPrintDepth(p - ivec2(w, 0), size), r = bmPrintDepth(p + ivec2(w, 0), size);
  float d = bmPrintDepth(p - ivec2(0, w), size), u = bmPrintDepth(p + ivec2(0, w), size);
  vec2 h = 1.0 - depth / vec2(l, r), v = 1.0 - depth / vec2(d, u);
  vec2 rim = smoothstep(vec2(0.02), vec2(0.05), vec2(max(h.x, h.y), max(v.x, v.y)))
    * (1.0 - smoothstep(vec2(0.02), vec2(0.06), vec2(min(h.x, h.y), min(v.x, v.y))))
    * smoothstep(vec2(0.015), vec2(0.04), abs(vec2(h.x + h.y, v.x + v.y)));
  // Nothing under a few centimetres across is outlined, or each blade of grass is a black tick:
  // that far in from the edge the shape must still be there.
  int reach = int(clamp(${f(comicRules.thin)} * float(size.y) / (2.0 * bmPrintLens.z * depth), float(3 * w), 32.0));
  float left = bmPrintDepth(p - ivec2(reach, 0), size), right = bmPrintDepth(p + ivec2(reach, 0), size);
  float below = bmPrintDepth(p - ivec2(0, reach), size), above = bmPrintDepth(p + ivec2(0, reach), size);
  float inX = h.x > h.y ? right : left, inY = v.x > v.y ? above : below;
  // A blade's tip has the blade below it, but nothing on either hand.
  vec3 gone = smoothstep(vec3(0.03), vec3(0.07), 1.0 - depth / max(vec3(inX, inY, min(left, right)), vec3(depth)));
  rim *= (1.0 - gone.xy) * (1.0 - gone.z);
  float line = max(rim.x, rim.y) * (1.0 - smoothstep(${f(comicRules.lineFade[0])}, ${f(comicRules.lineFade[1])}, depth));
  // On a flat surface 1/depth is a straight line across the screen. Where it
  // bends, two faces meet: by how much, whatever the distance.
  float metre = 2.0 * bmPrintLens.z * float(w) / float(size.y);
  vec2 bend = abs(vec2(depth / l + depth / r, depth / d + depth / u) - 2.0) / metre;
  // The same must hold a few centimetres out, or it is only grass before the ground.
  vec2 wide = abs(vec2(depth / left + depth / right, depth / below + depth / above) - 2.0) / metre * float(w) / float(reach);
  bend = min(bend, wide) * (1.0 - smoothstep(vec2(5.0), vec2(9.0), bend));
  float fold = smoothstep(0.7, 1.3, max(bend.x, bend.y)) * (1.0 - gone.z) * (1.0 - smoothstep(${f(comicRules.foldFade[0])}, ${f(comicRules.foldFade[1])}, depth));
  float front = min(min(l, r), min(d, u)), back = max(max(l, r), max(d, u));
  broken = max(back, depth) > min(front, depth) * 1.02;
  return max(line, fold * 0.6);
}
`;

/** Takes the place of print-look's page in the compose pass. */
export const comicComposeGLSL = `
uniform highp sampler2D uSceneDepthMap;
${comicEdgeGLSL}
${smokeVeilGLSL}
vec3 bmComicPage(vec3 g, vec2 uv, float edge) {
  ivec2 size = textureSize(uSceneDepthMap, 0), p = ivec2(uv * vec2(size));
  float aspect = float(size.x) / float(size.y);
  float depth = bmPrintDepth(p, size);
  bool open = depth > bmPrintLens.y * 0.97;
  vec2 clear = 1.0 - bmVeil(vec3((uv * 2.0 - 1.0) * vec2(aspect, 1.0) * bmPrintLens.z, -1.0) * depth);
  float far = (open ? 1.0 : bmPrintFar(depth)) * clear.y;
  float luma = dot(g, bmLumaWeights);
  float hi = max(g.r, max(g.g, g.b)), lo = min(g.r, min(g.g, g.b));
  float sat = (hi - lo) / max(hi, 0.05);
  // Clouds in flat steps; elsewhere the light already comes in steps.
  float t = luma * 11.0;
  float l = open ? mix(luma, (floor(t) + smoothstep(0.35, 0.65, fract(t))) / 11.0, 0.85) : luma;
  l = pow(l, 0.86);
  vec3 ink = mix(${v3(comicRules.inks[0])}, ${v3(comicRules.inks[1])}, smoothstep(0.0, 0.3, l));
  ink = mix(ink, ${v3(comicRules.inks[2])}, smoothstep(0.26, 0.6, l));
  ink = mix(ink, ${v3(comicRules.inks[3])}, smoothstep(0.58, 0.95, l));
  vec3 c = ink + (g - luma) * mix(${f(comicRules.own[0])}, ${f(comicRules.own[1])}, far);
  float blue = smoothstep(0.62, 0.8, sat) * step(g.r, g.b) * smoothstep(0.52, 0.7, hi) * (1.0 - far);
  float hot = smoothstep(0.5, 0.75, sat) * step(g.b, g.r) * smoothstep(0.55, 0.8, hi);
  c = mix(c, g, max(blue, hot));
  bool broken;
  if (bmPrintLens.w < 0.5) edge = bmPrintEdge(uv, broken);
  edge = smoothstep(0.2, 0.65, edge) * (1.0 - far) * clear.x;
  return mix(c, ${v3(comicRules.inks[0])}, edge * ${f(comicRules.line)});
}
`;
export const comicComposeEnd = `
result = pow(max(bmComicPage(pow(clamp(result, 0.0, 1.0), vec3(1.0 / 2.2)), uv, scene.a), vec3(0.0)), vec3(2.2));
`;
