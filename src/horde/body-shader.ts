// How the dead move, and what they wear: bent at the joints in the shader, so
// that a horde costs the page twelve numbers a man and the card one draw.
import { bodyJoint as J } from "./body";

/** Floats a man takes. */
export const bodyStride = 12;
// 0-3   where he stands and his heading
// 4-7   how far on in his stride (radians), how hard he runs (0 to 1), how much he claws (0 to 1), his own chance (0 to 1)
// 8-11  how far he has toppled (radians), toward which heading, 1 if he has no legs, and how bright his eyes are

const n = (v: number) => v.toFixed(3);

export const bodyInstancingVS = `
attribute vec4 horde_a;
attribute vec4 horde_b;
attribute vec4 horde_c;
mat4 getModelMatrix() {
  return mat4(1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, horde_a.x, horde_a.y, horde_a.z, 1.0);
}
`;

// horde_bone: x part, y kind, z how loose the cloth is, w how dark (src/horde/body.ts).
export const bodyTransformVS = `
attribute vec4 horde_bone;
// The engine declares its own only after this, and not at all where no light is needed.
attribute vec3 horde_normal;
uniform vec4 wind_state;
varying vec4 vHorde;
varying vec3 vHordeRest;
vec3 hordeNormal;
float hordeChance(float k) { return fract(sin(horde_b.w * 91.7 + k * 17.31) * 4375.5); }
vec3 hordePitch(vec3 v, float a) { float s = sin(a), c = cos(a); return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }
vec3 hordeRoll(vec3 v, float a) { float s = sin(a), c = cos(a); return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }
vec3 hordeTurn(vec3 v, float a) { float s = sin(a), c = cos(a); return vec3(v.x * c - v.z * s, v.y, v.x * s + v.z * c); }
vec4 hordePosition(vec3 rest) {
  vec3 p = rest, m = horde_normal;
  float part = floor(horde_bone.x + 0.5), kind = floor(horde_bone.y + 0.5);
  float ph = horde_b.x, run = horde_b.y, claw = horde_b.z, t = wind_state.z;
  float fallen = smoothstep(0.0, 0.9, abs(horde_c.x)), crawl = horde_c.z;
  float side = rest.x < 0.0 ? -1.0 : 1.0, own = hordeChance(side + 3.0);
  // A helmet stays on two heads in five.
  if (part == 2.0 && kind == 2.0 && hordeChance(9.0) > 0.4) p = vec3(0.0, 1.7, 0.0);
  if (kind == 3.0) {
    float away = distance(view_position, horde_a.xyz + vec3(0.0, 1.6, 0.0));
    p += horde_normal * 0.0145 * max(1.0, away / 11.0) * step(0.02, horde_c.w);
  }
  float step_ = ph + (side < 0.0 ? 0.0 : 3.14159);
  if (horde_bone.z > 0.0) {
    // Rags stream back as he runs, and swing with his legs.
    p.z += horde_bone.z * (0.10 * run + 0.05 * sin(ph * 2.0 + rest.x * 9.0) * run + 0.012 * sin(t * 2.3 + horde_b.w * 20.0));
  }
  if (part >= 3.0 && part <= 6.0) {
    float limp = 0.72 + 0.4 * hordeChance(side + 11.0);
    float thigh = (sin(step_) * 0.92 * limp + 0.22) * run + (own - 0.35) * 0.5 * fallen;
    float knee = -(0.12 + run * (0.25 + 1.25 * limp * max(0.0, cos(step_ - 0.35))) + own * 0.9 * fallen);
    if (crawl > 0.5) {
      // Shot off at the thigh: what is left trails.
      if (part >= 5.0) p = vec3(side * ${n(J.hipOut)}, ${n(J.knee)}, 0.0);
      thigh = 0.12 * sin(step_);
      knee = 0.0;
    }
    if (part >= 5.0) {
      vec3 k = vec3(0.0, ${n(J.knee)}, 0.0);
      p = hordePitch(p - k, knee) + k;
      m = hordePitch(m, knee);
    }
    vec3 h = vec3(0.0, ${n(J.hip)}, 0.0);
    p = hordePitch(p - h, thigh) + h;
    m = hordePitch(m, thigh);
  } else if (part >= 1.0) {
    if (part >= 7.0) {
      // Each arm has a way of its own: stretched out ahead, flung about, or hanging.
      float reach = smoothstep(0.35, 0.5, own), hang = 1.0 - smoothstep(0.12, 0.2, own);
      float swing = -sin(step_) * 1.15 * run + 0.12;
      float raise = mix(swing, 1.25 + 0.3 * own + 0.28 * sin(ph * 1.0 + own * 9.0), reach * (0.25 + 0.75 * run));
      raise = mix(raise, 0.25 * sin(ph + own * 6.0), hang);
      float bend = mix(0.95, 0.35 + 0.3 * sin(ph * 2.0 + own * 5.0), reach) * (1.0 - 0.8 * hang) * (0.3 + 0.7 * run) + 0.15;
      float blow = sin(t * 10.5 + side * 1.4 + horde_b.w * 30.0);
      raise = mix(raise, 1.75 + 0.95 * blow, claw);
      bend = mix(bend, 0.75 - 0.6 * blow, claw);
      raise = mix(raise, 2.75 + 0.45 * sin(step_), crawl);
      bend = mix(bend, 0.2 + 0.7 * max(0.0, cos(step_)), crawl);
      raise = mix(raise, own * 2.8, fallen);
      float splay = side * (0.06 + 0.3 * hordeChance(side + 21.0) * (run + 0.3) + fallen * own * 0.8);
      if (part >= 9.0) {
        vec3 e = vec3(0.0, ${n(J.elbow)}, 0.0);
        p = hordePitch(p - e, bend) + e;
        m = hordePitch(m, bend);
      }
      vec3 s = vec3(side * ${n(J.armOut)}, ${n(J.shoulder)}, 0.0);
      p = hordeRoll(hordePitch(p - s, raise), splay) + s;
      m = hordeRoll(hordePitch(m, raise), splay);
    } else if (part == 2.0) {
      // The head lolls, and twitches.
      float loll = (hordeChance(5.0) - 0.5) * 1.1 + 0.12 * sin(t * 7.0 + horde_b.w * 40.0) * run;
      float up = 0.2 + 0.42 * run + 0.75 * crawl;
      vec3 k = vec3(0.0, ${n(J.neck)}, 0.0);
      p = hordeRoll(hordePitch(p - k, up), loll) + k;
      m = hordeRoll(hordePitch(m, up), loll);
    }
    float lean = -(0.14 + 0.44 * run * (0.75 + 0.5 * hordeChance(2.0)) + 0.18 * claw) * (1.0 - crawl) * (1.0 - fallen);
    float roll = (hordeChance(1.0) - 0.5) * 0.34 + 0.07 * sin(ph) * run;
    float twist = 0.24 * sin(ph) * run + 0.3 * claw * sin(t * 10.5 + horde_b.w * 30.0) + 0.3 * crawl * sin(ph);
    vec3 w = vec3(0.0, ${n(J.waist)}, 0.0);
    p = hordeTurn(hordePitch(hordeRoll(p - w, roll), lean), twist) + w;
    m = hordeTurn(hordePitch(hordeRoll(m, roll), lean), twist);
  }
  p.y += (abs(cos(ph)) * 0.085 - 0.075) * run * (1.0 - crawl);
  if (crawl > 0.5) {
    vec3 h = vec3(0.0, ${n(J.hip)}, 0.0);
    p = hordePitch(p - h, -1.42) + vec3(0.0, 0.17, 0.45);
    m = hordePitch(m, -1.42);
  }
  p *= 0.94 + 0.12 * hordeChance(4.0);
  p = hordeTurn(p, horde_a.w);
  m = hordeTurn(m, horde_a.w);
  if (horde_c.x > 0.0) {
    // Over he goes, about his feet.
    vec2 d = vec2(sin(horde_c.y), -cos(horde_c.y));
    float s = sin(horde_c.x), c = cos(horde_c.x);
    float a = dot(p.xz, d), b = dot(m.xz, d);
    p = vec3(p.x + d.x * (a * c + p.y * s - a), p.y * c - a * s + 0.13 * s, p.z + d.y * (a * c + p.y * s - a));
    m = vec3(m.x + d.x * (b * c + m.y * s - b), m.y * c - b * s, m.z + d.y * (b * c + m.y * s - b));
  }
  hordeNormal = m;
  vHorde = vec4(horde_b.w, kind, horde_bone.w, horde_c.w);
  vHordeRest = rest;
  return vec4(horde_a.xyz + p, 1.0);
}
vec4 evalWorldPosition(vec3 vertexPosition, mat4 modelMatrix) {
  return hordePosition(vertexPosition);
}
vec4 getPosition() {
  dModelMatrix = getModelMatrix();
  vec4 posW = hordePosition(vertex_position.xyz);
  dPositionW = posW.xyz;
  return matrix_viewProjection * posW;
}
vec3 getWorldPosition() {
  return dPositionW;
}
`;

export const bodyNormalVS = `
mat3 dNormalMatrix;
vec3 getNormal() {
  dNormalMatrix = mat3(1.0);
  return normalize(hordeNormal);
}
`;

// Field grey, khaki and horizon blue: three years' dead of every army there.
export const bodyDiffusePS = `
uniform vec3 material_diffuse;
varying vec4 vHorde;
varying vec3 vHordeRest;
float hordeHash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); }
float hordeNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hordeHash(i), hordeHash(i + vec3(1, 0, 0)), f.x), mix(hordeHash(i + vec3(0, 1, 0)), hordeHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hordeHash(i + vec3(0, 0, 1)), hordeHash(i + vec3(1, 0, 1)), f.x), mix(hordeHash(i + vec3(0, 1, 1)), hordeHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
void getAlbedo() {
  float own = vHorde.x, kind = floor(vHorde.y + 0.5);
  vec3 at = vHordeRest + own * 31.0;
  float broad = hordeNoise(at * 9.0), fine = hordeNoise(at * 41.0);
  vec3 skin = mix(vec3(0.30, 0.34, 0.25), vec3(0.20, 0.21, 0.19), broad) * (0.65 + 0.5 * fine);
  vec3 cloth = own < 0.62 ? vec3(0.125, 0.145, 0.115) : own < 0.86 ? vec3(0.19, 0.145, 0.082) : vec3(0.11, 0.145, 0.19);
  cloth *= 0.55 + 0.6 * broad + 0.35 * fine;
  // Holes worn through, black at their edges, and ribs in them.
  float hole = hordeNoise(at * vec3(13.0, 8.0, 13.0) + 7.0);
  float ribs = 0.55 + 0.45 * step(0.45, fract(vHordeRest.y * 22.0));
  cloth = mix(cloth, cloth * 0.18, smoothstep(0.6, 0.66, hole));
  cloth = mix(cloth, skin * 0.75 * ribs, smoothstep(0.68, 0.71, hole));
  vec3 made = kind < 0.5 ? cloth : kind < 1.5 ? skin : kind < 2.5 ? vec3(0.055, 0.047, 0.038) * (0.6 + broad) : vec3(0.004);
  // The mud they got up out of: to the knees on all, and all over some.
  float mud = smoothstep(0.55, 0.1, vHordeRest.y) + smoothstep(0.45, 0.75, broad + 0.25 * own) * 0.75;
  if (kind < 2.5) made = mix(made, vec3(0.085, 0.066, 0.045) * (0.55 + 0.6 * fine), clamp(mud, 0.0, 0.85));
  // The moon is behind them: it catches their edges.
  float facing = abs(dot(normalize(view_position - vPositionW), normalize(vNormalW)));
  dAlbedo = made * 0.7 * (1.0 + 1.3 * pow(1.0 - facing, 2.5));
}
`;

export const bodyEmissionPS = `
uniform vec3 material_emissive;
uniform float material_emissiveIntensity;
uniform vec3 hordeEye;
void getEmission() {
  // The moon behind them draws each one's outline, so that he stands out from the dark trees.
  float edge = pow(1.0 - abs(dot(normalize(view_position - vPositionW), normalize(vNormalW))), 3.0);
  dEmission = vHorde.y > 2.5 && vHorde.y < 3.5 ? hordeEye * vHorde.w : vec3(0.15, 0.2, 0.15) * edge;
}
`;
