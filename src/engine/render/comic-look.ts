import type * as pc from "playcanvas";
import { smokeVeilGLSL } from "./smoke-veil";
import { novelLambert, novelRules, novelWarp } from "./novel-look";
import { deviceChunks } from "./shader-chunks";

// The look every battle starts with (Cody, 29 December 2026): drawn like an
// inked comic. The lithograph poster (print-look.ts) is the other, one setting
// away (src/art-look.ts); `?style=comic` and `?style=poster` ask for either.
//
// - The sun's light falls in two flat steps and shadows have a hard edge,
//   in each material.
// - Fine texture is washed out: colour is read from a smaller picture, and the
//   last pass takes, of four patches round a pixel, the one most of one colour.
// - Ink lines round shapes and along their folds, found from the depth and
//   settled by temporal anti-aliasing like the poster's keylines.
// - The scene's own inks (PrintInks), as the poster uses them, with more of a
//   thing's own colour. Signals and fire keep all of theirs.
//
// It is chosen as the page loads and changes the shaders' own text, so neither
// look costs the other anything. Outlines and patches are Medium's and High's;
// Low has the flat light and the inks.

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
  own: [0.7, 0.35],
  /** How strong the inks' own colours are. */
  chroma: 0.62,
  /** Only faces steeper than this take a line along a fold: how far up they look, at most. */
  steep: 0.72,
};

/** The look the game asks for; src/art-look.ts sets it before anything draws. */
export const comicChoice = { on: false };
const styleAsked = () => (typeof location === "undefined" ? null : new URLSearchParams(location.search).get("style"));
/** Whether the battle is drawn as a comic: the address decides, else the player. One look for as long as the page is open. */
export const comicLook = () => (styleAsked() ? styleAsked() === "comic" || novelLook() : comicChoice.on);
/** The trial of a graphic novel, which starts from the comic (novel-look.ts). */
export const novelLook = () => styleAsked() === "novel";

const f = (n: number) => n.toFixed(4);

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
  chunks.set("lightDiffuseLambertPS", novelLook() ? novelLambert : lambert);
  const transform = novelLook() && chunks.get("transformVS");
  if (transform) chunks.set("transformVS", novelWarp(transform));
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
export const comicEdgeGLSL = () => `
uniform vec4 bmPrintLens;
uniform vec3 bmPrintRight;
uniform vec3 bmPrintUp;
uniform vec3 bmPrintAhead;
float bmPrintDepth(ivec2 p, ivec2 size) {
  float d = texelFetch(uSceneDepthMap, clamp(p, ivec2(0), size - 1), 0).r;
  return bmPrintLens.x * bmPrintLens.y / (bmPrintLens.y - d * (bmPrintLens.y - bmPrintLens.x));
}
float bmPrintEdge(vec2 uv, out bool broken) {
  ivec2 size = textureSize(uSceneDepthMap, 0), p = ivec2(uv * vec2(size));
  float depth = bmPrintDepth(p, size);
  // Lines thin out with distance, so far things aren't all ink.
  int w = max(1, int(float(size.y) / mix(${novelLook() ? "270.0, 640.0" : "480.0, 1000.0"}, smoothstep(6.0, 40.0, depth)) + 0.5));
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
  // Ground seen edge-on falls away fast without a break, and goes on doing so: only a jump is an outline.
  vec2 off = vec2(h.x > h.y ? l : r, v.x > v.y ? d : u), on = vec2(h.x > h.y ? left : right, v.x > v.y ? below : above);
  vec2 slope = max(1.0 / off - 1.0 / on, vec2(1e-6)) * float(w) / float(reach - w);
  rim *= smoothstep(vec2(1.5), vec2(3.0), (1.0 / vec2(depth) - 1.0 / off) / slope);
  // And the shape must run on in one piece: a leaf lying just over the ground has the ground beside it, not itself.
  int half1 = max(reach / 2, w + 1);
  float midX = bmPrintDepth(p + ivec2(h.x > h.y ? half1 : -half1, 0), size), midY = bmPrintDepth(p + ivec2(0, v.x > v.y ? half1 : -half1), size);
  vec2 part = float(half1) / float(reach) * (depth / vec2(inX, inY) - 1.0);
  vec2 torn = abs(depth / vec2(midX, midY) - 1.0 - part) / max(1.0 - depth / off, vec2(1e-4));
  rim *= 1.0 - smoothstep(vec2(0.25), vec2(0.5), torn);
  float line = max(rim.x, rim.y) * (1.0 - smoothstep(${f(comicRules.lineFade[0])}, ${f(comicRules.lineFade[1])}, depth));
  // On a flat surface 1/depth is a straight line across the screen. Where it
  // bends, two faces meet: by how much, whatever the distance.
  float metre = 2.0 * bmPrintLens.z * float(w) / float(size.y);
  vec2 bend = abs(vec2(depth / l + depth / r, depth / d + depth / u) - 2.0) / metre;
  // The same must hold a few centimetres out, or it is only grass before the ground.
  vec2 wide = abs(vec2(depth / left + depth / right, depth / below + depth / above) - 2.0) / metre * float(w) / float(reach);
  // Each face must also run on as it began: a leaf on the ground bends the same way for one pixel only.
  vec4 near4 = depth / vec4(l, r, d, u) - 1.0, far4 = (depth / vec4(left, right, below, above) - 1.0) * float(w) / float(reach);
  vec4 stray = abs(near4 - far4);
  bend *= 1.0 - smoothstep(vec2(0.25), vec2(0.5), (stray.xz + stray.yw) / max(bend * metre, vec2(1e-5)));
  bend = min(bend, wide) * (1.0 - smoothstep(vec2(5.0), vec2(9.0), bend));
  float fold = smoothstep(0.7, 1.3, max(bend.x, bend.y)) * (1.0 - gone.z) * (1.0 - smoothstep(${f(comicRules.foldFade[0])}, ${f(comicRules.foldFade[1])}, depth));
  // Open ground folds everywhere and is not drawn so: one of the two faces must be steep.
  if (fold > 0.0) {
    vec2 a = 2.0 * bmPrintLens.z / vec2(size.y) * float(w), m = (uv * 2.0 - 1.0) * vec2(float(size.x) / float(size.y), 1.0) * bmPrintLens.z;
    vec3 here = vec3(m, 1.0) * depth, toR = vec3(m.x + a.x, m.y, 1.0) * r - here, toL = vec3(m.x - a.x, m.y, 1.0) * l - here;
    vec3 toU = vec3(m.x, m.y + a.y, 1.0) * u - here, toD = vec3(m.x, m.y - a.y, 1.0) * d - here;
    vec3 sky = vec3(bmPrintRight.y, bmPrintUp.y, bmPrintAhead.y);
    float up = min(min(abs(dot(normalize(cross(toR, toU)), sky)), abs(dot(normalize(cross(toL, toD)), sky))),
      min(abs(dot(normalize(cross(toR, toD)), sky)), abs(dot(normalize(cross(toL, toU)), sky))));
    fold *= 1.0 - smoothstep(${f(comicRules.steep - 0.08)}, ${f(comicRules.steep)}, up);
  }
  float front = min(min(l, r), min(d, u)), back = max(max(l, r), max(d, u));
  broken = max(back, depth) > min(front, depth) * 1.02;
  return max(line, fold * 0.6);
}
`;

/** Takes the place of print-look's page in the compose pass. */
const novelPage = () => `
  // One strong colour; the rest is ink, wash and paper.
  float ruddy = smoothstep(0.5, 0.8, lead) * smoothstep(0.3, 0.55, sat) * (1.0 - far);
  float lum = dot(c, bmLumaWeights);
  lum = clamp((lum - 0.06) * 1.22, 0.0, 1.0);
  vec3 wash = mix(mix(bmInks[0], bmInks[1], 0.35), mix(bmInks[5], bmInks[2], 0.3), smoothstep(0.05, 0.85, lum));
  wash = mix(vec3(lum), wash * lum / max(dot(wash, bmLumaWeights), 0.05), 0.85);
  vec3 one = mix(vec3(0.62, 0.13, 0.07), vec3(0.93, 0.42, 0.2), smoothstep(0.2, 0.75, lum));
  // Whose side a thing is on stays plain to see.
  float side = smoothstep(0.35, 0.5, sat) * smoothstep(0.02, 0.1, g.b - g.r) * smoothstep(0.25, 0.4, hi) * (1.0 - far);
  c = mix(mix(wash, one, ruddy * 0.75), g, side);
  c = mix(bmInks[0] * 0.55, c, open ? 1.0 : mix(smoothstep(${f(novelRules.black[0])}, ${f(novelRules.black[1])}, lum), 1.0, far));
`;
export const comicComposeGLSL = () => `
uniform highp sampler2D uSceneDepthMap;
${comicEdgeGLSL()}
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
  l = pow(l, 0.88);
  float lead = (g.r - g.g) / max(g.r - g.b, 0.02) * step(g.b, g.r) * step(g.g, g.r);
  float warm = smoothstep(0.55, 0.75, lead) * smoothstep(0.18, 0.4, sat) * (1.0 - far);
  vec3 mid = mix(mix(bmInks[1], bmInks[4] * 0.85, warm), bmInks[3] * 0.72, far);
  vec3 light = mix(mix(bmInks[2], mix(bmInks[4], bmInks[2], 0.35), warm), bmInks[3], far);
  vec3 ink = mix(bmInks[0], mid, smoothstep(0.02, 0.34, l));
  ink = mix(ink, light, smoothstep(0.3, 0.66, l));
  ink = mix(ink, bmInks[5], smoothstep(0.66, 0.96, l));
  // The inks give the hue; how light a thing is stays its own.
  float inked = dot(ink, bmLumaWeights);
  vec3 c = mix(inked, l, 0.6) + (ink - inked) * ${f(comicRules.chroma)} + (g - luma) * mix(${f(comicRules.own[0])}, ${f(comicRules.own[1])}, far);
${novelLook() ? novelPage() : ""}  float blue = smoothstep(0.62, 0.8, sat) * step(g.r, g.b) * smoothstep(0.52, 0.7, hi) * (1.0 - far);
  float hot = smoothstep(0.5, 0.75, sat) * step(g.b, g.r) * smoothstep(0.55, 0.8, hi);
  c = mix(c, g, max(blue, hot));
  bool broken;
  if (bmPrintLens.w < 0.5) edge = bmPrintEdge(uv, broken);
  edge = smoothstep(0.2, 0.65, edge) * (1.0 - 0.9 * far) * clear.x;
  if (open && bmPrintSun.w > 0.5) c = mix(c, bmPrintDisc(c, uv, aspect, 0.0), clear.y);
  return mix(c, bmInks[0] * 0.7, edge * ${f(comicRules.line)});
}
`;
export const comicComposeEnd = `
result = pow(max(bmComicPage(pow(clamp(result, 0.0, 1.0), vec3(1.0 / 2.2)), uv, scene.a), vec3(0.0)), vec3(2.2));
`;
