import * as pc from "playcanvas";
import { smokeVeilGLSL } from "./smoke-veil";
import { skyToCompare, sunHiddenGLSL } from "./sun-hidden";

// The scene printed like a lithograph: a few flat inks laid in steps, crayon
// grain where one ink gives way to the next, and a dark keyline round every
// broad shape. One set of inks a scene, so everything in it belongs together
// whatever it was painted with.
//
// How a pixel is printed, after the grade and the tone curve:
// - Its lightness, in steps, picks an ink between `key` (the darkest) and
//   `paper` (the lightest): `land` and `light` near by, `sky` far off, `warm`
//   for brick, tile and rust.
// - Some of its own colour stays, so grass and cloth still differ. The
//   strong blues, reds and fire of a game's signals pass through untouched:
//   nothing else on the page is that bright.
// - The sun is one flat disc with a pale ring, in `disc`.
// - The whole print, lines and grain too, is laid over the scene's own picture
//   at `strength`.
//
// Medium and High print in CameraFrame's compose pass, which has the depth
// for keylines and far ink. Low has no compose pass: each material prints its
// own pixels inside the tone map chunk (tone-curve.ts), without keylines or
// grain. Both are driven by uniforms, so switching costs no new shader.
//
// The grain comes from one small volume of noise read at the pixel's place in
// the world, at the power of two nearest a few pixels wide. It therefore stays
// on the ground as the view moves instead of sliding with the screen.
// What is nearer than `handDepth` rides with the camera and takes the view's.
//
// The depth is nudged by a sub-pixel each frame for temporal anti-aliasing, so
// a line drawn straight from it would crawl. That pass (temporal-aa.ts) finds
// the edges instead and settles them with the picture, in its spare channel.
//
// Cost: two reads of a 64 cube, six nearest reads of the depth, no pass, target
// or draw call of its own.

export type Rgb = [number, number, number];
/** The inks of one scene, sRGB 0..1. */
export interface PrintInks {
  key: Rgb;
  land: Rgb;
  light: Rgb;
  sky: Rgb;
  warm: Rgb;
  paper: Rgb;
  disc: Rgb;
  /** Under 1 opens the shadows, for dark scenes. */
  lift: number;
  /** How much of a thing's own colour stays in the ink: more where lamps tell one place from another. */
  own?: number;
}

export const printRules = {
  /** Steps between the darkest and the lightest ink. */
  steps: 5,
  /** Width of a grain, in pixels of a picture 800 high. */
  grainPixels: 2.2,
  /** How far the grain pushes a step's edge about. */
  grain: 0.16,
  /** Keylines fade out between these depths, in metres. */
  lineFade: [45, 120],
  line: 0.6,
  /** A pale edge outside the keyline lifts a figure off the ground behind. */
  halo: 0.12,
  /** Metres: nearer than this is held in the hands (temporal-aa.ts viewModelDepth). */
  handDepth: 1.15,
  /** How much of the scene's own light and shade stays. The inks alone pull the middle tones apart, which looks burnt. The darks go without, so that they stay opened by `lift`. */
  tone: 0.6,
  /** How strong the printed colours are. Signals keep all of theirs. */
  chroma: 0.7,
  /** How deep into the fog the sky's ink begins to take over from the land's. */
  farFrom: 0.18,
  /** How much of a thing's own colour stays in the ink. */
  own: 0.45,
  /** Low has no occlusion to darken its corners, so its shadows open less. */
  lowLift: 1.25,
  /** The sun's radius in degrees, and its ring's in suns. */
  disc: 3.4,
  ring: 1.9,
};

const f = (n: number) => n.toFixed(4);

/** Shared by every shader that tone maps: the inks and how a colour takes them. */
export const printInksGLSL = `
uniform vec4 bmPrint; // x: 1 in the compose pass, 2 in each material (Low); y: shadow lift; zw: far ink starts and ends
uniform float bmPrintOwn; // how much of its own colour a pixel keeps
uniform float bmPrintStrength; // how much of the print shows over the scene's own picture
uniform vec3 bmInks[7]; // key, land, light, sky, warm, paper, disc
uniform vec4 bmPrintSun; // xy: on screen, 0..1; z: radius in heights; w: shown
const vec3 bmLumaWeights = vec3(0.299, 0.587, 0.114);
float bmPrintFar(float depth) { return smoothstep(bmPrint.z, bmPrint.w, depth); }
vec3 bmPrintInk(vec3 g, float far, float grain) {
  float luma = dot(g, bmLumaWeights);
  float hi = max(g.r, max(g.g, g.b)), lo = min(g.r, min(g.g, g.b));
  float sat = (hi - lo) / max(hi, 0.05);
  float near = 1.0 - smoothstep(0.9, 1.0, far);
  // Brick, tile and rust: red leads, and green sits by blue.
  float lead = (g.r - g.g) / max(g.r - g.b, 0.02) * step(g.b, g.r) * step(g.g, g.r);
  float warm = smoothstep(0.55, 0.75, lead) * smoothstep(0.18, 0.4, sat) * (1.0 - far);
  float l = pow(luma, bmPrint.y);
  float t = l * ${f(printRules.steps)} + grain * ${f(printRules.grain)};
  l = mix(l, (floor(t) + smoothstep(0.1, 0.9, fract(t))) / ${f(printRules.steps)}, 0.5);
  vec3 mid = mix(mix(bmInks[1], bmInks[4] * 0.82, warm), bmInks[3] * 0.74, far);
  vec3 light = mix(mix(bmInks[2], mix(bmInks[4], bmInks[2], 0.35), warm), bmInks[3], far);
  vec3 ink = mix(bmInks[0], mid, smoothstep(0.03, 0.30, l));
  ink = mix(ink, light, smoothstep(0.28, 0.62, l));
  ink = mix(ink, bmInks[5], smoothstep(0.64, 0.95, l));
  // Cool cloth keeps its colour: field grey and horizon blue are how a man is known.
  float cool = smoothstep(0.12, 0.4, sat) * step(g.r, g.b) * near;
  vec3 printed = ink + (g - luma) * mix(bmPrintOwn * near, max(bmPrintOwn, 0.95), cool);
  float inked = dot(printed, bmLumaWeights);
  printed = mix(inked, luma, ${f(printRules.tone)} * smoothstep(0.08, 0.3, luma)) + (printed - inked) * ${f(printRules.chroma)};
  float blue = smoothstep(0.62, 0.8, sat) * step(g.r, g.b) * smoothstep(0.52, 0.7, hi);
  // Fire over the sky is thin and paler, and no sky is that orange.
  float hot = smoothstep(mix(0.4, 0.7, near), mix(0.6, 0.85, near), sat) * step(g.b, g.r) * smoothstep(0.6, 0.8, hi);
  // Fire has no depth of its own: a tracer against the sky must not print as sky.
  return mix(printed, g, max(blue * near, hot));
}
vec3 bmPrintDisc(vec3 c, vec2 uv, float aspect, float grain) {
  float r = length((uv - bmPrintSun.xy) * vec2(aspect, 1.0)) / max(bmPrintSun.z, 1e-4) + grain * 0.03;
  c = mix(c, bmInks[6], 0.38 * (1.0 - smoothstep(${f(printRules.ring - 0.05)}, ${f(printRules.ring + 0.05)}, r)));
  return mix(c, bmInks[6], 1.0 - smoothstep(0.985, 1.015, r));
}
`;

/**
 * Low: each material prints its own pixels. `color` is linear and tone mapped; in the tone map chunk.
 * What only adds light (flashes, tracers, fire) goes without: the darkest ink isn't black, so the
 * empty corners of every glow would show as a pale square.
 */
export const printMaterialGLSL = `
#if LIT_BLEND_TYPE != ADDITIVE && LIT_BLEND_TYPE != ADDITIVEALPHA && LIT_BLEND_TYPE != PREMULTIPLIED
  if (bmPrint.x > 1.5) {
    bool open = gl_FragCoord.z > 0.99999;
    vec3 plain = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));
    vec3 printed = bmPrintInk(plain, open ? 1.0 : bmPrintFar(1.0 / gl_FragCoord.w), 0.0);
    if (open && bmPrintSun.w > 0.5) printed = bmPrintDisc(printed, gl_FragCoord.xy / bmViewport, bmViewport.x / bmViewport.y, 0.0);
    color = pow(max(mix(plain, printed, bmPrintStrength), vec3(0.0)), vec3(2.2));
  }
#endif
`;

/**
 * How much keyline (up to 1) or pale edge outside it (down to -1) a pixel
 * takes. Reads `uSceneDepthMap`, which the shader it goes into must declare.
 */
export const printEdgeGLSL = `
uniform vec4 bmPrintLens; // near, far, tangent of half the view's height, 1 when temporal anti-aliasing carries the edges
float bmPrintDepth(ivec2 p, ivec2 size) {
  float d = texelFetch(uSceneDepthMap, clamp(p, ivec2(0), size - 1), 0).r;
  return bmPrintLens.x * bmPrintLens.y / (bmPrintLens.y - d * (bmPrintLens.y - bmPrintLens.x));
}
// \`broken\` says whether any of the five samples lies clear of another.
float bmPrintEdge(vec2 uv, out bool broken) {
  ivec2 size = textureSize(uSceneDepthMap, 0), p = ivec2(uv * vec2(size));
  int w = max(1, int(float(size.y) / 900.0 + 0.5));
  float depth = bmPrintDepth(p, size);
  // How far the surface falls away on each hand, as a share of its nearness.
  // On a flat surface the two hands cancel, however steeply it is seen.
  float l = bmPrintDepth(p - ivec2(w, 0), size), r = bmPrintDepth(p + ivec2(w, 0), size);
  float d = bmPrintDepth(p - ivec2(0, w), size), u = bmPrintDepth(p + ivec2(0, w), size);
  vec2 h = 1.0 - depth / vec2(l, r), v = 1.0 - depth / vec2(d, u);
  // A keyline is the rim of something broad: away on one hand, level on the
  // other. A grass blade or a wire falls away on both and gets none.
  vec2 rim = smoothstep(vec2(0.03), vec2(0.09), vec2(max(h.x, h.y), max(v.x, v.y)))
    * (1.0 - smoothstep(vec2(0.02), vec2(0.06), vec2(min(h.x, h.y), min(v.x, v.y))))
    * smoothstep(vec2(0.02), vec2(0.05), abs(vec2(h.x + h.y, v.x + v.y)));
  float line = max(rim.x, rim.y) * (1.0 - smoothstep(${f(printRules.lineFade[0])}, ${f(printRules.lineFade[1])}, depth));
  // The other side of that rim: a pale edge on what lies well behind.
  float front = min(min(l, r), min(d, u)), back = max(max(l, r), max(d, u));
  float behind = smoothstep(0.12, 0.4, 1.0 - front / depth) * step(${f(printRules.handDepth)}, front) * (1.0 - smoothstep(${f(printRules.lineFade[0])}, ${f(printRules.lineFade[1])}, front));
  broken = max(back, depth) > min(front, depth) * 1.03;
  return line - behind * (1.0 - line) * step(depth, bmPrintLens.y * 0.97);
}
`;

export const printComposeGLSL = `
#ifndef BM_PRINT_COMPOSE
#define BM_PRINT_COMPOSE
uniform highp sampler2D uSceneDepthMap;
uniform highp sampler3D bmGrain;
${printEdgeGLSL}
${smokeVeilGLSL}
uniform vec3 bmPrintEye;
uniform vec3 bmPrintRight;
uniform vec3 bmPrintUp;
uniform vec3 bmPrintAhead;
${sunHiddenGLSL}
// Crayon grain, -0.5 to 0.5, that lies on the world.
float bmPrintGrain(vec2 uv, float aspect, float depth) {
  vec2 lens = (uv * 2.0 - 1.0) * vec2(aspect, 1.0) * bmPrintLens.z;
  highp vec3 at = depth < ${f(printRules.handDepth)}
    ? vec3(lens, 1.0) * depth
    : bmPrintEye + (bmPrintAhead + bmPrintRight * lens.x + bmPrintUp * lens.y) * depth;
  // Metres a grain spans here, between two powers of two.
  float level = log2(depth * bmPrintLens.z * ${f((2 * printRules.grainPixels) / 800)});
  float size = exp2(floor(level));
  float blend = fract(level);
  float n = mix(texture(bmGrain, at / (size * 64.0)).r, texture(bmGrain, at / (size * 128.0)).r, blend);
  // Two noises mixed are flatter than one: give the middle its bite back.
  return (n - 0.5) * inversesqrt(blend * blend + (1.0 - blend) * (1.0 - blend));
}
// \`edge\` is what temporal anti-aliasing has settled on, where it runs.
vec3 bmPrintPage(vec3 g, vec2 uv, float edge) {
  ivec2 size = textureSize(uSceneDepthMap, 0), p = ivec2(uv * vec2(size));
  float aspect = float(size.x) / float(size.y);
  float depth = bmPrintDepth(p, size);
  float grain = bmPrintGrain(uv, aspect, min(depth, bmPrintLens.y));
  bool open = depth > bmPrintLens.y * 0.97;
  // Smoke has no depth: what stands behind it must not be drawn on it, nor choose its ink.
  vec2 clear = 1.0 - bmVeil(vec3((uv * 2.0 - 1.0) * vec2(aspect, 1.0) * bmPrintLens.z, -1.0) * depth);
  grain *= clear.y;
  vec3 c = bmPrintInk(g, (open ? 1.0 : bmPrintFar(depth)) * clear.y, grain);
  if (open && bmPrintSun.w > 0.5) c = mix(c, bmPrintDisc(c, uv, aspect, grain), clear.y * (1.0 - bmSunHidden(uv, (uv * 2.0 - 1.0) * vec2(aspect, 1.0) * bmPrintLens.z)));
  bool broken;
  // A settled line is spread over the pixels it wandered between: ink it full.
  if (bmPrintLens.w < 0.5) edge = bmPrintEdge(uv, broken);
  else edge = clamp(edge * 1.7, -1.0, 1.0);
  // A rim deep in the fog is not drawn: it stood on the haze like wire.
  edge *= 1.0 - bmPrintFar(depth);
  edge *= clear.x;
  c = mix(c, bmInks[0], max(edge, 0.0) * ${f(printRules.line)});
  c = mix(c, mix(c, bmInks[5], 0.6), max(-edge, 0.0) * ${f(printRules.halo)});
  return mix(g, c, bmPrintStrength);
}
#endif
`;

/** At the head of the compose shader's end hook, before the film grain. */
export const printComposeEnd = `
if (bmPrint.x > 0.5 && bmPrint.x < 1.5)
  result = pow(max(bmPrintPage(pow(clamp(result, 0.0, 1.0), vec3(1.0 / 2.2)), uv, scene.a), vec3(0.0)), vec3(2.2));
`;

/** A cube of noise: coarse lumps with a finer tooth, wrapping on every side. */
export function grainVolume(size = 64) {
  let seed = 0x2f6e2b1;
  const next = () => {
    seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0;
    return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296;
  };
  const half = size / 2,
    lumps = Float32Array.from({ length: half ** 3 }, next),
    data = new Uint8Array(size ** 3);
  let i = 0;
  for (let z = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++, i++) data[i] = 255 * (lumps[(x >> 1) + half * ((y >> 1) + half * (z >> 1))] * 0.55 + next() * 0.45);
  return data;
}

const grains = new WeakMap<pc.GraphicsDevice, pc.Texture>();
function grainTexture(device: pc.GraphicsDevice) {
  let texture = grains.get(device);
  if (!texture) {
    texture = new pc.Texture(device, {
      name: "print grain",
      volume: true,
      width: 64,
      height: 64,
      depth: 64,
      format: pc.PIXELFORMAT_R8,
      mipmaps: false,
      minFilter: pc.FILTER_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_REPEAT,
      addressV: pc.ADDRESS_REPEAT,
      addressW: pc.ADDRESS_REPEAT,
      levels: [grainVolume()],
    });
    grains.set(device, texture);
  }
  return texture;
}

export interface PrintState {
  /** Nothing is printed without them. */
  inks?: PrintInks;
  /** How much of the print shows over the scene's own picture, 0 to 1. */
  strength: number;
  /** Whether the compose pass prints (Medium and High) or each material does (Low). */
  compose: boolean;
  fog: { start: number; end: number };
  camera: pc.CameraComponent;
  /** Whether temporal anti-aliasing runs, and so settles the edges. */
  settled?: boolean;
  /** Towards the sun; none where the sky has none to show. */
  sun?: pc.Vec3;
  /** The sky as it is drawn, to tell where smoke covers the sun. */
  sky?: pc.Texture | null;
}

const flat = new Float32Array(21),
  at = new pc.Vec3();
const triple = (v: pc.Vec3) => [v.x, v.y, v.z];

/** Sets this frame's uniforms (global, so they reach every shader). */
export function applyPrint(device: pc.GraphicsDevice, s: PrintState) {
  const scope = device.scope,
    inks = s.inks;
  scope.resolve("bmSky").setValue(skyToCompare(device, s.sky));
  if (!inks) {
    scope.resolve("bmPrint").setValue([0, 1, 0, 1]);
    scope.resolve("bmGrain").setValue(grainTexture(device));
    return;
  }
  scope
    .resolve("bmPrint")
    .setValue([
      s.compose ? 1 : 2,
      inks.lift * (s.compose ? 1 : printRules.lowLift),
      s.fog.start + (s.fog.end - s.fog.start) * printRules.farFrom,
      Math.max(s.fog.start + 1, s.fog.end * 0.8),
    ]);
  [inks.key, inks.land, inks.light, inks.sky, inks.warm, inks.paper, inks.disc].forEach((c, i) => flat.set(c, i * 3));
  scope.resolve("bmPrintOwn").setValue(inks.own ?? printRules.own);
  scope.resolve("bmPrintStrength").setValue(s.strength);
  scope.resolve("bmInks[0]").setValue(flat);
  scope.resolve("bmGrain").setValue(grainTexture(device));
  const camera = s.camera,
    eye = camera.entity;
  const tangent = Math.tan((camera.fov * Math.PI) / 360);
  scope.resolve("bmPrintLens").setValue([camera.nearClip, camera.farClip, tangent, s.settled ? 1 : 0]);
  scope.resolve("bmPrintEye").setValue(triple(eye.getPosition()));
  scope.resolve("bmPrintRight").setValue(triple(eye.right));
  scope.resolve("bmPrintUp").setValue(triple(eye.up));
  scope.resolve("bmPrintAhead").setValue(triple(eye.forward));
  const ahead = s.sun ? eye.forward.dot(s.sun) : 0;
  if (!s.sun || ahead <= 0.05) return scope.resolve("bmPrintSun").setValue([0, 0, 1, 0]);
  at.copy(s.sun).mulScalar(1 / (ahead * tangent));
  const aspect = device.width / Math.max(1, device.height);
  scope
    .resolve("bmPrintSun")
    .setValue([
      0.5 + (at.dot(eye.right) / aspect) * 0.5,
      0.5 + at.dot(eye.up) * 0.5,
      Math.tan((printRules.disc * Math.PI) / 180) / (2 * tangent),
      1,
    ]);
}
