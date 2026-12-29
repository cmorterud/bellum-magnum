// The ground on a basic computer at Low (src/basic-computer.ts).
//
// Colouring each pixel of ground and walls is most of a frame there. The full
// ground (src/environment-surface.ts) reads up to thirty textures a pixel and
// skips most of them by distance and slope. Direct3D, which draws for every
// Windows browser, can't skip a read that picks its own sharpness: its compiler
// moves those out of the branch, so all of them are made for every pixel.
// This one makes six, none in a branch, and has no relief or shine.
//
// It takes the same uniforms, so the ground is the same colours in the same
// places: grass, setts, turned earth, chalk, scorched craters and cloud shade.
import { cloudShadowGLSL } from "./engine/render/cloud-shadow";
import { craterMarkRules } from "./crater-marks";

export const plainGroundPS = `
uniform sampler2D earthDiffuse;
uniform sampler2D groundLayerMap;
uniform vec3 turfGreen;
uniform vec3 turfStraw;
uniform vec3 settStone;
uniform vec3 groundLayers;
uniform vec3 material_diffuse;
uniform float chalkLine;
uniform vec3 cutTint;
uniform vec4 freshCraters[${craterMarkRules.freshSlots}];
uniform vec2 earthDiffuseFar;
${cloudShadowGLSL}
void getAlbedo() {
  vec4 paintedRaw = texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_UV}, {STD_TEXTURE_BIAS});
  vec3 painted = {STD_DIFFUSE_TEXTURE_DECODE}(paintedRaw).rgb;
  float far = smoothstep(earthDiffuseFar.x, earthDiffuseFar.y, gl_FragCoord.z / gl_FragCoord.w);
  // Read along the way the face looks most. The slopes are chosen with it, or
  // the seam between two ways would read the smallest picture and show as a line.
  vec3 p = vPositionW * 0.625, dx = dFdx(p), dy = dFdy(p), side = abs(dVertexNormalW);
  bool level = side.y >= max(side.x, side.z), east = side.x > side.z;
  vec2 at = level ? p.xz : east ? p.zy : p.xy;
  vec3 soil = texture2DGrad(earthDiffuse, at, level ? dx.xz : east ? dx.zy : dx.xy, level ? dy.xz : east ? dy.zy : dy.xy).rgb;
  float clumps = texture2D(earthDiffuse, vPositionW.xz * 0.21).r;
  float chalky = 1.0 - smoothstep(chalkLine - 0.15, chalkLine + 0.15, vPositionW.y + (clumps - 0.5) * 0.5);
  chalky = max(chalky, smoothstep(clumps * 0.6 + 0.2, clumps * 0.6 + 0.45, vVertexColor.a - 1.0) * step(-1000.0, chalkLine));
  soil = mix(soil, vec3(0.82, 0.78, 0.68) * (0.7 + 0.6 * soil.r), chalky);
  float steep = 1.0 - side.y;
  soil *= mix(vec3(1.0), cutTint, smoothstep(0.3, 0.75, steep) * (0.75 + clumps * 0.25));
  float cover = clamp(vVertexColor.a, 0.0, 1.0);
  cover = cover >= 0.999 ? 1.0 : smoothstep(clumps * 0.5, clumps * 0.5 + 0.5, cover);
  float exposed = max(cover, smoothstep(0.35, 0.8, steep));
  float burn = 0.0;
  for (int i = 0; i < ${craterMarkRules.freshSlots}; i++) {
    vec4 c = freshCraters[i];
    if (c.w <= 0.0) continue;
    burn = max(burn, c.w * (1.0 - smoothstep(0.3, 1.25, length(vPositionW.xz - c.xy) / c.z + (clumps - 0.5) * 0.6)));
  }
  painted *= mix(vec3(1.0), soil / vec3(0.50, 0.42, 0.30), 0.5);
  // Turf and setts, as src/ground-layers.ts lays them.
  float up = smoothstep(0.62, 0.86, side.y) * (1.0 - exposed) * step(0.5, groundLayers.x);
  float turf = clamp(paintedRaw.a * 2.0 - 1.0, 0.0, 1.0) * up;
  float road = clamp(1.0 - paintedRaw.a * 2.0, 0.0, 1.0) * up;
  vec4 t = mix(texture2D(groundLayerMap, vPositionW.xz * groundLayers.z), vec4(0.5, 0.5, 0.6, 0.5), far);
  float drift = 2.0 * texture2D(earthDiffuse, vPositionW.xz * 0.019).r;
  float dryness = clamp(smoothstep(0.62, 1.15, drift) * 0.85 + (t.g - 0.5) * 0.7, 0.0, 1.0);
  float grass = mix(smoothstep(0.0, 0.25, turf * 1.3 + t.r * 0.7 - 0.62), smoothstep(0.15, 0.7, turf), far) * step(0.004, turf);
  float stone = mix(smoothstep(0.0, 0.2, road * 1.25 + t.b * 0.7 - 0.72), smoothstep(0.2, 0.7, road), far) * step(0.004, road);
  painted = mix(painted, mix(turfGreen, turfStraw, dryness) * (0.3 + t.r * 1.4), grass);
  painted = mix(painted, settStone * (0.2 + t.a * 1.6) * (0.86 + drift * 0.14), stone);
  dAlbedo = material_diffuse * vVertexColor.rgb * mix(painted, soil, exposed) * (1.0 - 0.85 * burn) * cloudShade();
}
`;
