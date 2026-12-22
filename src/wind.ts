import type { MapDefinition } from "./map";

// One wind per map: a direction it blows toward, a mean strength and how hard
// it gusts. Presentation only. It bends tree crowns, scrub, grass and flags in
// a vertex shader (no CPU per plant), and the same numbers drift the mist and
// lean the smoke, so everything in view agrees on which way the air moves.
// Nothing in the simulation reads it: gas, smoke screens and bullets keep their
// own rules, and the seeded battle hash is unchanged.
export interface Wind {
  // Unit vector on the ground the air moves toward.
  dir: { x: number; z: number };
  // Mean strength, 0 (dead calm) to 1 (a strong breeze).
  strength: number;
  // Peak extra strength a gust adds as it rolls across the field.
  gust: number;
}

// Per map: strength, gust, and the compass bearing the wind blows toward in
// degrees (0 = +z, 90 = +x). Each follows the map's day where we know it.
const settings: Record<MapDefinition["id"], { strength: number; gust: number; toward: number }> = {
  // Frezenberg, August 1917: overcast and windless for days, water stood.
  trenches: { strength: 0.16, gust: 0.14, toward: 64 },
  // A night raid: a light, steady night air.
  "night-raid": { strength: 0.22, gust: 0.12, toward: 110 },
  // 21 March 1918: dense still fog at dawn, so barely a breath of wind.
  "spring-offensive": { strength: 0.2, gust: 0.18, toward: 75 },
  // Fleury, June 1916: a warm summer breeze through the stripped wood.
  verdun: { strength: 0.42, gust: 0.32, toward: 120 },
  // Anzac, August 1915: the afternoon sea breeze off the Aegean.
  gallipoli: { strength: 0.58, gust: 0.42, toward: 95 },
  // An exposed headland: the strongest wind in the game.
  headland: { strength: 0.75, gust: 0.5, toward: 80 },
  // A mountain valley: the breeze runs along it, gusting through the pines.
  sawmill: { strength: 0.45, gust: 0.38, toward: 90 },
  village: { strength: 0.4, gust: 0.3, toward: 58 },
  "test-yard": { strength: 0.32, gust: 0.26, toward: 135 },
  training: { strength: 0.36, gust: 0.24, toward: 70 },
  // On an airship's deck high above the cloud.
  zeppelin: { strength: 0.85, gust: 0.4, toward: 90 },
  // A walled yard: the wind comes over the sheds in fits.
  railhead: { strength: 0.28, gust: 0.3, toward: 100 },
  // Inside the fort: still air.
  "fort-vaux": { strength: 0, gust: 0, toward: 0 },
};

export function mapWind(map: Pick<MapDefinition, "id" | "fort">): Wind {
  const s = settings[map.id] ?? { strength: 0.3, gust: 0.2, toward: 90 };
  const a = (s.toward * Math.PI) / 180;
  if (map.fort) return { dir: { x: Math.sin(a), z: Math.cos(a) }, strength: 0, gust: 0 };
  return { dir: { x: Math.sin(a), z: Math.cos(a) }, strength: s.strength, gust: s.gust };
}

// How hard the wind blows at a point and time, 0 to about 1.5. A slow swell
// plus gust fronts that roll downwind at about 7 m/s, so a gust is seen to
// cross the field: the grass ahead bends first, then the trees beside you.
// windStrengthGLSL below is the same function for the vertex shader.
export function windStrength(wind: Wind, seconds: number, x: number, z: number): number {
  const along = x * wind.dir.x + z * wind.dir.z;
  const swell = 0.78 + 0.22 * Math.sin(seconds * 0.53 - along * 0.07);
  const front = (0.5 + 0.5 * Math.sin(seconds * 0.31 - along * 0.045)) ** 4;
  const season = 0.6 + 0.4 * Math.sin(seconds * 0.13 + 1.7);
  return wind.strength * swell + wind.gust * front * season;
}

// How far smoke and mist travel downwind, in metres per second at strength s.
export const driftSpeed = (s: number) => 0.15 + 2.2 * s;

// The per-vertex sway stream: x bend weight, y flutter weight, z phase (radians),
// w spare. It is copied as is when meshes are batched (the batcher keeps any
// stream it does not transform), which is why the weight lives on the vertex
// rather than coming from the model matrix: in a batch that matrix is identity.
export const phaseOf = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return (s - Math.floor(s)) * Math.PI * 2;
};

// Plants whose mesh stands on its origin and is one unit tall (src/forest-geometry.ts):
// bend grows with the square of height, so roots stay put and tops travel.
export function rootedSway(positions: ArrayLike<number>, flutter: number): Float32Array {
  const out = new Float32Array((positions.length / 3) * 4);
  for (let i = 0, v = 0; i < positions.length; i += 3, v += 4) {
    const y = Math.max(0, Math.min(1, positions[i + 1]));
    out[v] = y * y;
    out[v + 1] = flutter * y;
    out[v + 2] = phaseOf(positions[i], positions[i + 1], positions[i + 2]);
  }
  return out;
}

// Unit primitives centred on their origin (a crown sphere, a pine cone, a grass
// blade): `base` of the bend at the bottom rising to 1 at the top. A crown up a
// tree moves nearly as a whole; a blade of grass rooted in the ground uses base 0.
export function centredSway(positions: ArrayLike<number>, base: number, flutter: number): Float32Array {
  const out = new Float32Array((positions.length / 3) * 4);
  for (let i = 0, v = 0; i < positions.length; i += 3, v += 4) {
    const y = Math.max(0, Math.min(1, positions[i + 1] + 0.5));
    out[v] = base + (1 - base) * y * y;
    out[v + 1] = flutter * y;
    out[v + 2] = phaseOf(positions[i], positions[i + 1], positions[i + 2]);
  }
  return out;
}

// Cloth hanging from a staff along +x (src/flag.ts): the hoist is held, the fly
// end ripples most. The phase is distance out, so waves travel toward the fly.
export function clothSway(positions: ArrayLike<number>, length: number): Float32Array {
  const out = new Float32Array((positions.length / 3) * 4);
  for (let i = 0, v = 0; i < positions.length; i += 3, v += 4) {
    const u = Math.max(0, Math.min(1, positions[i] / length));
    out[v] = u ** 1.3;
    out[v + 1] = u;
    out[v + 2] = u * 7.5;
  }
  return out;
}

// Material response, in metres at full strength: how far a weight-1 vertex
// bends downwind, how far it flutters, and the cloth switch (1 ripples along
// the model's z, the cloth's face, instead of bending downwind).
export const swayKinds = {
  tree: { bend: 0.34, flutter: 0.05, cloth: 0 },
  crown: { bend: 0.3, flutter: 0.07, cloth: 0 },
  scrub: { bend: 0.14, flutter: 0.04, cloth: 0 },
  grass: { bend: 0.16, flutter: 0.025, cloth: 0 },
  flag: { bend: 0.13, flutter: 0.05, cloth: 1 },
} as const;
export type SwayKind = keyof typeof swayKinds;

// A flag lifts with the wind: limp in calm air, flying in a breeze.
export const flagDroop = (wind: Wind, still = 34) => (wind.strength <= 0 ? still : Math.max(12, Math.min(60, 58 - 62 * wind.strength)));

// GLSL: the engine's transformVS with the sway added once the world position is
// known, so the colour pass and the shadow pass bend alike. wind_state is set
// once per frame on the device scope (dir x, dir z, seconds, mean strength);
// wind_gust.x is the gust. wind_amp comes from the material (swayKinds).
export const windStrengthGLSL = `
float windStrength(vec2 p) {
  float along = dot(p, wind_state.xy);
  float t = wind_state.z;
  float swell = 0.78 + 0.22 * sin(t * 0.53 - along * 0.07);
  float front = pow(0.5 + 0.5 * sin(t * 0.31 - along * 0.045), 4.0);
  float season = 0.6 + 0.4 * sin(t * 0.13 + 1.7);
  return wind_state.w * swell + wind_gust.x * front * season;
}`;

const windTransformGLSL = `
#ifdef PIXELSNAP
uniform vec4 screen_size;
#endif
#ifdef SCREENSPACE
uniform float projectionFlipY;
#endif
attribute vec4 wind_sway;
uniform vec4 wind_state;
uniform vec4 wind_gust;
uniform vec3 wind_amp;
${windStrengthGLSL}
vec3 windOffset(vec3 posW, mat4 modelMatrix) {
  float s = windStrength(posW.xz);
  float t = wind_state.z;
  vec2 dir = wind_state.xy;
  // Sway about the lean: slower for big weights (a crown) than small (a tuft).
  float sway = sin(t * (1.9 - 0.6 * wind_sway.x) + wind_sway.z * 0.35 + dot(posW.xz, vec2(0.21, 0.17)));
  float flutter = sin(t * 7.3 + wind_sway.z) * wind_sway.y;
  if (wind_amp.z > 0.5) {
    // Cloth: a wave runs out toward the fly end across the cloth's face.
    vec3 face = normalize(modelMatrix[2].xyz);
    float wave = sin(t * (3.0 + 4.0 * s) - wind_sway.z + 0.4 * sway);
    return face * wind_sway.x * wind_amp.x * (0.35 + s) * wave + vec3(0.0, flutter * wind_amp.y * s, 0.0);
  }
  float bend = wind_sway.x * wind_amp.x * s * (0.75 + 0.35 * sway);
  vec3 offset = vec3(dir.x, 0.0, dir.y) * bend;
  // Leaves flick across the wind and a little up and down.
  offset += vec3(-dir.y, 0.6, dir.x) * flutter * wind_amp.y * (0.25 + s);
  // Bending drops the tip a touch, so a crown leans rather than stretches.
  offset.y -= bend * bend * 0.6 * wind_sway.x;
  return offset;
}
vec4 evalWorldPosition(vec3 vertexPosition, mat4 modelMatrix) {
  vec3 localPos = getLocalPosition(vertexPosition);
  #ifdef NINESLICED
    localPos.xz *= outerScale;
    vec2 positiveUnitOffset = clamp(vertexPosition.xz, vec2(0.0), vec2(1.0));
    vec2 negativeUnitOffset = clamp(-vertexPosition.xz, vec2(0.0), vec2(1.0));
    localPos.xz += (-positiveUnitOffset * innerOffset.xy + negativeUnitOffset * innerOffset.zw) * vertex_texCoord0.xy;
    vTiledUv = (localPos.xz - outerScale + innerOffset.xy) * -0.5 + 1.0;
    localPos.xz *= -0.5;
    localPos = localPos.xzy;
  #endif
  vec4 posW = modelMatrix * vec4(localPos, 1.0);
  posW.xyz += windOffset(posW.xyz, modelMatrix);
  #ifdef SCREENSPACE
    posW.zw = vec2(0.0, 1.0);
  #endif
  return posW;
}
vec4 getPosition() {
  dModelMatrix = getModelMatrix();
  vec4 posW = evalWorldPosition(vertex_position.xyz, dModelMatrix);
  dPositionW = posW.xyz;
  vec4 screenPos;
  #ifdef UV1LAYOUT
    screenPos = vec4(vertex_texCoord1.xy * 2.0 - 1.0, 0.5, 1);
    #ifdef WEBGPU
      screenPos.y *= -1.0;
    #endif
  #else
    #ifdef SCREENSPACE
      screenPos = posW;
      screenPos.y *= projectionFlipY;
    #else
      screenPos = matrix_viewProjection * posW;
    #endif
    #ifdef PIXELSNAP
      screenPos.xy = (screenPos.xy * 0.5) + 0.5;
      screenPos.xy *= screen_size.xy;
      screenPos.xy = floor(screenPos.xy);
      screenPos.xy *= screen_size.zw;
      screenPos.xy = (screenPos.xy * 2.0) - 1.0;
    #endif
  #endif
  return screenPos;
}
vec3 getWorldPosition() {
  return dPositionW;
}
`;

// The same for WebGPU: the engine's own transform chunk, less the 2D screen
// and nine-slice cases no plant uses.
const windTransformWGSL = `
attribute wind_sway: vec4f;
uniform wind_state: vec4f;
uniform wind_gust: vec4f;
uniform wind_amp: vec3f;
fn windStrength(p: vec2f) -> f32 {
  let along = dot(p, uniform.wind_state.xy);
  let t = uniform.wind_state.z;
  let swell = 0.78 + 0.22 * sin(t * 0.53 - along * 0.07);
  let front = pow(0.5 + 0.5 * sin(t * 0.31 - along * 0.045), 4.0);
  let season = 0.6 + 0.4 * sin(t * 0.13 + 1.7);
  return uniform.wind_state.w * swell + uniform.wind_gust.x * front * season;
}
fn windOffset(posW: vec3f, modelMatrix: mat4x4f) -> vec3f {
  let s = windStrength(posW.xz);
  let t = uniform.wind_state.z;
  let dir = uniform.wind_state.xy;
  let sway = sin(t * (1.9 - 0.6 * wind_sway.x) + wind_sway.z * 0.35 + dot(posW.xz, vec2f(0.21, 0.17)));
  let flutter = sin(t * 7.3 + wind_sway.z) * wind_sway.y;
  if (uniform.wind_amp.z > 0.5) {
    let face = normalize(modelMatrix[2].xyz);
    let wave = sin(t * (3.0 + 4.0 * s) - wind_sway.z + 0.4 * sway);
    return face * wind_sway.x * uniform.wind_amp.x * (0.35 + s) * wave + vec3f(0.0, flutter * uniform.wind_amp.y * s, 0.0);
  }
  let bend = wind_sway.x * uniform.wind_amp.x * s * (0.75 + 0.35 * sway);
  var offset = vec3f(dir.x, 0.0, dir.y) * bend;
  offset += vec3f(-dir.y, 0.6, dir.x) * flutter * uniform.wind_amp.y * (0.25 + s);
  offset.y -= bend * bend * 0.6 * wind_sway.x;
  return offset;
}
fn evalWorldPosition(vertexPosition: vec3f, modelMatrix: mat4x4f) -> vec4f {
  let posW = modelMatrix * vec4f(getLocalPosition(vertexPosition), 1.0);
  return vec4f(posW.xyz + windOffset(posW.xyz, modelMatrix), posW.w);
}
fn getPosition() -> vec4f {
  dModelMatrix = getModelMatrix();
  let posW = evalWorldPosition(vertex_position.xyz, dModelMatrix);
  dPositionW = posW.xyz;
  return uniform.matrix_viewProjection * posW;
}
fn getWorldPosition() -> vec3f {
  return dPositionW;
}
`;

export const windTransformVS = { glsl: windTransformGLSL, wgsl: windTransformWGSL };
