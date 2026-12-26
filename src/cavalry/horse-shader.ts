// The shader that rides: every horse and rider on the field is one mesh drawn
// many times, its bones read from a table of poses (src/cavalry/gait.ts), so a
// hundred riders cost the page a hundred short rows of numbers a frame.
import { printClothPS } from "../model-wear";
import { riderFrom } from "./skin-builder";

/** Floats an instance takes: four vec4s. */
export const riderStride = 16;
// 0-3   where he stands, and which way he faces
// 4-7   nose up, leaning, size, a number of his own from 0 to 1
// 8-11  his row in the table, the row he comes from, how far he has come, the rider's row
// 12-15 the coat (0-3), his side (1 the player's, and 2 more for the player's own eyes: no head), how hard he is blown about, seconds

export const riderInstancingVS = `
attribute vec4 rider_a;
attribute vec4 rider_b;
attribute vec4 rider_c;
attribute vec4 rider_d;
mat4 getModelMatrix() {
  float cy = cos(rider_a.w), sy = sin(rider_a.w), cp = cos(rider_b.x), sp = sin(rider_b.x), cr = cos(rider_b.y), sr = sin(rider_b.y);
  mat3 yaw = mat3(cy, 0.0, sy, 0.0, 1.0, 0.0, -sy, 0.0, cy);
  mat3 pitch = mat3(1.0, 0.0, 0.0, 0.0, cp, sp, 0.0, -sp, cp);
  mat3 roll = mat3(cr, -sr, 0.0, sr, cr, 0.0, 0.0, 0.0, 1.0);
  mat3 m = yaw * pitch * roll * rider_b.z;
  return mat4(vec4(m[0], 0.0), vec4(m[1], 0.0), vec4(m[2], 0.0), vec4(rider_a.xyz, 1.0));
}
`;
export const riderTransformVS = `
attribute vec4 rider_skin;
uniform highp sampler2D riderPoses;
const float ownCollar = 2.1;
varying vec4 vRider;
mat3 riderFrame;
mat4 riderBone(float bone, float row) {
  int x = int(bone) * 3, y = int(row);
  vec4 a = texelFetch(riderPoses, ivec2(x, y), 0), b = texelFetch(riderPoses, ivec2(x + 1, y), 0), c = texelFetch(riderPoses, ivec2(x + 2, y), 0);
  return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0);
}
mat4 horsePose(float bone) {
  mat4 now = riderBone(bone, rider_c.x);
  if (rider_c.z >= 0.999) return now;
  return riderBone(bone, rider_c.y) * (1.0 - rider_c.z) + now * rider_c.z;
}
mat4 riderSkin(float bone) {
  if (bone < ${riderFrom}.0) return horsePose(bone);
  // The man sits on the horse's back, wherever it has got to.
  return horsePose(0.0) * riderBone(bone - ${riderFrom}.0, rider_c.w);
}
vec4 riderPosition(vec3 rest, mat4 model) {
  mat4 bones = riderSkin(rider_skin.x);
  if (rider_skin.z < 0.999) bones = bones * rider_skin.z + riderSkin(rider_skin.y) * (1.0 - rider_skin.z);
  float blow = rider_skin.w * rider_d.z, t = rider_d.w + rider_b.w * 17.0;
  vec3 p = rest;
  p.x += blow * 0.05 * sin(t * 13.0 + rest.y * 9.0 + rest.z * 5.0);
  p.z += blow * 0.05 * (1.0 + sin(t * 17.0 + rest.y * 7.0));
  p.y += blow * 0.035 * sin(t * 15.0 + rest.z * 11.0 + rest.x * 6.0);
  mat4 all = model * bones;
  // His own eyes see his chest and shoulders below them, set back a little as his eyes are before his neck, but no head and no stump of a neck.
  vec4 back = vec4(0.0);
  if (rider_d.y > 1.5 && rider_skin.x > ${riderFrom}.5) {
    if (rider_skin.x > ${riderFrom}.0 + 1.5 && rider_skin.x < ${riderFrom}.0 + 2.5) all = mat4(0.0);
    else back = model * vec4(0.0, 0.0, 0.2 * smoothstep(1.55, 2.1, rest.y), 0.0);
    p.y = min(p.y, ownCollar + 0.12 * (p.y - ownCollar));
  }
  riderFrame = mat3(all);
  vRider = vec4(rider_d.x, mod(rider_d.y, 2.0), rider_b.w, rest.y);
  return all * vec4(p, 1.0) + back;
}
vec4 evalWorldPosition(vec3 vertexPosition, mat4 modelMatrix) {
  return riderPosition(vertexPosition, modelMatrix);
}
vec4 getPosition() {
  dModelMatrix = getModelMatrix();
  vec4 posW = riderPosition(vertex_position.xyz, dModelMatrix);
  dPositionW = posW.xyz;
  return matrix_viewProjection * posW;
}
vec3 getWorldPosition() {
  return dPositionW;
}
`;
export const riderNormalVS = `
mat3 dNormalMatrix;
vec3 getNormal() {
  dNormalMatrix = riderFrame;
  return normalize(dNormalMatrix * vertex_normal);
}
`;
// Vertex colour's fourth: 1 the coat, 0.75 mane and points, 0.5 a white marking that one in three has, 0.25 his side's patch, 0 as it stands.
export const riderDiffusePS = `
uniform vec3 riderCoats[4];
uniform vec3 riderManes[4];
uniform vec3 riderBlue;
uniform vec3 riderRed;
uniform vec3 riderDust;
varying vec4 vRider;
${printClothPS}
void getAlbedo() {
  vec4 kind = vVertexColor;
  int coat = int(vRider.x + 0.5);
  vec3 dye = kind.rgb;
  vec3 own = riderCoats[coat] * (0.86 + 0.28 * vRider.z);
  if (kind.a > 0.9) dye *= own;
  else if (kind.a > 0.6) dye *= riderManes[coat];
  else if (kind.a > 0.4) dye *= fract(vRider.z * 7.0) > 0.66 ? vec3(0.62, 0.57, 0.5) : own;
  else if (kind.a > 0.12) dye = vRider.y > 0.5 ? riderBlue : riderRed;
  // The weave, grain and wear of the soldiers' own atlas, and the plain's soil worked into them.
  #ifdef STD_DIFFUSE_TEXTURE
    vec4 texel = texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_UV}, {STD_TEXTURE_BIAS});
    dye *= {STD_DIFFUSE_TEXTURE_DECODE}(texel).rgb;
    dye = mix(dye, riderDust * 0.6, (1.0 - texel.a) * 0.3);
  #endif
  // The plain's dust lies on his legs and belly.
  dye = mix(dye, riderDust, 0.16 * (1.0 - smoothstep(0.05, 0.8, vRider.w)));
  if (wearPrint > 0.0) dye = printCloth(dye);
  dAlbedo = dye;
}
`;
