// The cloak's shader: bends one shared cloth along each wearer's strings
// (src/cloak-motion.ts), and lays weave, seams, wear and the map's mud on it.
import { weaves } from "./cloak-cape";
import { cloakChain } from "./cloak-motion";
import { clothLight, printClothPS } from "./model-wear";
import { soldierClassIds } from "./soldier-classes";

/** Floats an instance takes: nine vec4s, laid out as below. */
export const cloakStride = 36;
// 0-11   the upper body's matrix, three rows
// 12-29  the strings: left 1, 2, 3 then right 1, 2, 3
// 30-32  the dye's fade, how much mud, how hard it flutters
// 33     a phase of his own; 34 the patch (1 the player's side, 0 the enemy) plus twice his class (src/class-dress.ts), and 64 more for no patch at all (a spy, src/spy.ts); 35 metres of cloth between points

export const cloakInstancingVS = `
attribute vec4 cloak_a;
attribute vec4 cloak_b;
attribute vec4 cloak_c;
attribute vec4 cloak_d;
attribute vec4 cloak_e;
attribute vec4 cloak_f;
attribute vec4 cloak_g;
attribute vec4 cloak_h;
attribute vec4 cloak_i;
mat4 getModelMatrix() {
  return mat4(
    cloak_a.x, cloak_b.x, cloak_c.x, 0.0,
    cloak_a.y, cloak_b.y, cloak_c.y, 0.0,
    cloak_a.z, cloak_b.z, cloak_c.z, 0.0,
    cloak_a.w, cloak_b.w, cloak_c.w, 1.0);
}
`;

// skin: x how far down the strings (0 at the shoulder blades, below 0 on the
// shoulders, which move with the body), y across from left (0) to right (1),
// z how far off the strings' sheet, w how freely it flutters.
export const cloakTransformVS = `
attribute vec4 cloak_skin;
uniform vec4 wind_state;
uniform float cloakWidth[${soldierClassIds.length}];
varying vec4 vCloak;
mat3 cloakFrame;
vec3 cloakString(vec3 p0, vec3 p1, vec3 p2, vec3 p3, vec3 up, float s, out vec3 along) {
  vec3 a, b, c, d;
  float t;
  if (s < 1.0) { a = p0 + up; b = p0; c = p1; d = p2; t = s; }
  else if (s < 2.0) { a = p0; b = p1; c = p2; d = p3; t = s - 1.0; }
  else { a = p1; b = p2; c = p3; d = p3 * 2.0 - p2; t = s - 2.0; }
  vec3 k1 = (c - a) * 0.5;
  vec3 k2 = a - b * 2.5 + c * 2.0 - d * 0.5;
  vec3 k3 = (d - a) * 0.5 + (b - c) * 1.5;
  along = k1 + t * (2.0 * k2 + 3.0 * t * k3);
  return b + t * (k1 + t * (k2 + t * k3));
}
vec4 cloakPosition(vec3 rest, mat4 m) {
  float s = cloak_skin.x;
  cloakFrame = mat3(m[0].xyz, m[1].xyz, m[2].xyz);
  vec3 place = (m * vec4(rest, 1.0)).xyz;
  if (s > 0.0) {
    vec3 up = m[1].xyz * cloak_i.w;
    vec3 left = (m * vec4(${(-cloakChain.half).toFixed(3)}, ${cloakChain.top.toFixed(3)}, ${cloakChain.back.toFixed(3)}, 1.0)).xyz;
    vec3 right = (m * vec4(${cloakChain.half.toFixed(3)}, ${cloakChain.top.toFixed(3)}, ${cloakChain.back.toFixed(3)}, 1.0)).xyz;
    vec3 l1 = cloak_d.xyz, l2 = vec3(cloak_d.w, cloak_e.xy), l3 = vec3(cloak_e.zw, cloak_f.x);
    vec3 r1 = cloak_f.yzw, r2 = cloak_g.xyz, r3 = vec3(cloak_g.w, cloak_h.xy);
    vec3 tl, tr;
    vec3 onLeft = cloakString(left, l1, l2, l3, up, s, tl);
    vec3 onRight = cloakString(right, r1, r2, r3, up, s, tr);
    float across = 0.5 + (cloak_skin.y - 0.5) * mix(1.0, cloakWidth[int(cloak_i.z * 0.5 + 0.1)], smoothstep(0.0, 1.5, s));
    vec3 side = normalize(onRight - onLeft);
    vec3 down = normalize(mix(tl, tr, clamp(across, 0.0, 1.0)));
    vec3 out_ = normalize(cross(down, side));
    out_ = normalize(mix(m[2].xyz, out_, smoothstep(0.0, 0.7, s)));
    // Ripples run down the cloth; the light follows them.
    float t = wind_state.z, blow = cloak_i.x * cloak_skin.w;
    float p1 = s * 3.4 - t * 8.2 + across * 2.3 + cloak_i.y;
    float p2 = s * 1.7 - t * 5.1 - across * 5.2 + cloak_i.y * 1.7;
    float ripple = (sin(p1) * 0.6 + sin(p2)) * blow * 0.034;
    float slopeDown = (cos(p1) * 2.04 + cos(p2) * 1.7) * blow * 0.034 / cloak_i.w;
    float slopeSide = (cos(p1) * 1.4 - cos(p2) * 5.2) * blow * 0.034 / ${(cloakChain.half * 2).toFixed(3)};
    place = mix(onLeft, onRight, across) + out_ * (cloak_skin.z + ripple);
    vec3 lit = normalize(out_ - down * slopeDown - side * slopeSide);
    cloakFrame = mat3(side, normalize(cross(lit, side)), lit);
  }
  vCloak = vec4(s, cloak_h.zw, cloak_i.z);
  return vec4(place, 1.0);
}
vec4 evalWorldPosition(vec3 vertexPosition, mat4 modelMatrix) {
  return cloakPosition(vertexPosition, modelMatrix);
}
vec4 getPosition() {
  dModelMatrix = getModelMatrix();
  vec4 posW = cloakPosition(vertex_position.xyz, dModelMatrix);
  dPositionW = posW.xyz;
  return matrix_viewProjection * posW;
}
vec3 getWorldPosition() {
  return dPositionW;
}
`;

export const cloakNormalVS = `
mat3 dNormalMatrix;
vec3 getNormal() {
  dNormalMatrix = cloakFrame;
  return normalize(dNormalMatrix * vertex_normal);
}
`;

// Vertex colour: r the folds' own shade, g how near the hem (0..1), b from the
// edge in (0 on the edge, 1 past the seam), a what it is: 1 cloth, 0.5 the
// patch, 0 metal.
export const cloakDiffusePS = `
uniform vec3 material_diffuse;
uniform vec3 cloakLining;
uniform vec3 cloakMetal;
// Each class's own dye; w: 0 his army's, 1 his own, 2 in blotches, 3 with fleece on the shoulders.
uniform vec4 cloakDye[${soldierClassIds.length}];
uniform vec3 cloakBlue;
uniform vec3 cloakRed;
uniform vec3 wearSoil;
uniform vec3 wearDust;
uniform vec2 wearAmount;
uniform float cloakWet;
// The whole cloak laid flat (src/cloak-cape.ts): r how open to the light, b how readily mud gets there.
uniform sampler2D cloakCape;
varying vec4 vCloak;
${printClothPS}
void getAlbedo() {
  vec4 kind = vVertexColor;
  float weave = 1.0, broad = 0.5;
  #ifdef STD_DIFFUSE_TEXTURE
    vec2 uv = vUv0 * vec2(${weaves.map((n) => n.toFixed(3)).join(", ")});
    weave = texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, uv, {STD_TEXTURE_BIAS}).r;
    broad = texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, uv * 0.17 + mod(floor(vCloak.w + 0.1), 2.0) * 0.31, {STD_TEXTURE_BIAS}).a;
  #endif
  bool outside = gl_FrontFacing;
  vec4 cape = texture2DBias(cloakCape, vUv0, {STD_TEXTURE_BIAS});
  float open = clamp(kind.r * (0.36 + 1.28 * cape.r), 0.0, 1.0);
  float side = floor(vCloak.w + 0.1);
  float bare = step(63.5, side);
  side -= bare * 64.0;
  int worn = int(side * 0.5 + 0.1);
  side -= float(worn) * 2.0;
  vec4 own = cloakDye[worn];
  vec3 dye = outside ? material_diffuse : cloakLining;
  if (own.w > 0.5) dye = outside ? own.rgb : own.rgb * 0.5;
  if (own.w > 2.5) {
    if (outside) dye = mix(vec3(0.62, 0.52, 0.34), dye, smoothstep(-0.62, -0.54, vCloak.x + (weave - 0.5) * 0.06));
  } else if (own.w > 1.5) dye = mix(dye, dye * vec3(0.3, 0.36, 0.24), smoothstep(0.46, 0.52, broad));
  dye *= vCloak.y;
  // Sun and rain have faded the shoulders and the ridges of the folds.
  float faded = smoothstep(0.6, -0.8, vCloak.x) * 0.16 + (broad - 0.5) * 0.42;
  dye *= 1.0 + faded;
  // The poster gives an army's cloth its own strong hue; a class's dye is printed as it is.
  if (own.w > 0.5) dye *= mix(1.0, ${clothLight.toFixed(2)}, wearPrint);
  else if (wearPrint > 0.0) dye = printCloth(dye);
  float patchOn = (1.0 - smoothstep(0.1, 0.2, abs(kind.a - 0.5))) * (1.0 - bare);
  dye = mix(dye, (side > 0.5 ? cloakBlue : cloakRed) * (0.72 + broad * 0.4), patchOn);
  float cloth = smoothstep(0.1, 0.3, kind.a);
  // The turned edge: worn pale at the fold, a dark seam and its stitches inside.
  float edge = kind.b;
  float seam = smoothstep(0.62, 0.74, edge) * (1.0 - smoothstep(0.86, 0.97, edge)) * (1.0 - patchOn);
  float rim = 1.0 - smoothstep(0.0, 0.3, edge);
  dye *= 1.0 + rim * 0.2 - seam * 0.36;
  // Lightness picks a poster's ink, so there the folds are cut deeper and the weave goes.
  dAlbedo = dye * mix(weave * (0.2 + 0.86 * open), 0.12 + 0.98 * smoothstep(0.3, 1.0, open), wearPrint);
  // Mud climbs from the hem in splashes, darkest where it is still wet.
  float reach = kind.g + (cape.b - 0.5) * 0.95 + (broad - 0.5) * 0.4;
  float mud = 0.8 * smoothstep(0.68, 0.92, reach) * wearAmount.x * vCloak.z;
  dAlbedo = mix(dAlbedo, wearSoil * (0.36 + 0.44 * weave) * (0.5 + 0.6 * open), mud);
  float up = smoothstep(0.55, 1.0, outside ? dVertexNormalW.y : 0.0) * wearAmount.y;
  dAlbedo = mix(dAlbedo, wearDust * (0.65 + 0.4 * broad), up);
  // Fibres standing off the cloth catch the light at the outline.
  float facing = abs(dot(normalize(view_position - vPositionW), normalize(vNormalW)));
  dAlbedo *= 1.0 + 0.45 * pow(1.0 - facing, 3.0);
  dAlbedo *= 1.0 - 0.3 * cloakWet;
  dAlbedo = mix(cloakMetal * (0.7 + 0.5 * kind.r), dAlbedo, cloth);
}
`;
