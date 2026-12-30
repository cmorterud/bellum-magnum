// Where a soldier looks. His head is part of the one torso mesh, so it turns
// in the vertex shader about the neck (headTurnTransformVS) instead of being a
// piece of its own: no draw call, no bone, and his shadow turns with it.
//
// Presentation only. The simulation knows where he aims; this keeps his eyes
// there while the body leans, twists and bobs under them, lays his cheek to
// the stock when he shoulders the rifle, drops his eyes to the breech when he
// loads, and has a man at ease look about him. Angles are degrees: yaw to the
// right, pitch up and roll to the right are positive.

export const headRules = {
  // The joint the head turns on, in the upper body's space, and the height
  // over which the neck bends with it.
  pivot: { y: 0.52, z: 0.01 },
  neck: { from: 0.5, to: 0.57 },
  // Collar and shoulder kit this far out from the neck stays with the chest.
  collar: { from: 0.12, to: 0.16, below: 0.6 },
  // So does what stands off his back this far behind the neck, however high: a rolled stretcher, a
  // spade. Every helmet and hat ends short of it.
  back: 0.245,
  // How far a neck goes from square on to the chest.
  yaw: 72,
  down: 42,
  up: 48,
  roll: 24,
  // How quickly the head follows (1/s): on the sights, and looking about.
  aimRate: 16,
  lookRate: 7.5,
  // Cheek to the stock.
  cheekRoll: 15,
  cheekDown: 4,
  // Eyes down to the breech while loading.
  loadDown: 30,
  // Looking about: seconds a look lasts, and how far it goes.
  lookFor: 2.4,
  lookYaw: 54,
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const hash = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export type Look = { yaw: number; pitch: number; roll: number };

/** Where a man with nothing to shoot at is looking, off his front: one steady look after another, some straight ahead. */
export function lookAbout(id: number, seconds: number, out: Look): Look {
  const t = seconds / headRules.lookFor + hash(id, 0) * 40,
    slot = Math.floor(t),
    // Some looks are cut short, so a row of men never turns in step.
    at = t - slot > 0.35 + 0.65 * hash(id, slot + 3) ? slot + 1 : slot,
    side = hash(id, at + 11) * 2 - 1;
  out.roll = 0;
  if (hash(id, at + 5) < 0.3) {
    out.yaw = out.pitch = 0;
    return out;
  }
  out.yaw = side * Math.abs(side) ** 0.4 * headRules.lookYaw;
  out.pitch = -7 + 12 * hash(id, at + 17);
  return out;
}

export type HeadState = Look & {
  // The turn as drawn: a unit quaternion (x, y, z, w), w never negative.
  turn: Float32Array;
};
export const headState = (): HeadState => ({ yaw: 0, pitch: 0, roll: 0, turn: new Float32Array([0, 0, 0, 1]) });

type Q = { x: number; y: number; z: number; w: number };
// v turned by the inverse of q.
function unturn(q: Q, x: number, y: number, z: number, out: number[]) {
  const qx = -q.x,
    qy = -q.y,
    qz = -q.z,
    tx = 2 * (qy * z - qz * y),
    ty = 2 * (qz * x - qx * z),
    tz = 2 * (qx * y - qy * x);
  out[0] = x + q.w * tx + (qy * tz - qz * ty);
  out[1] = y + q.w * ty + (qz * tx - qx * tz);
  out[2] = z + q.w * tz + (qx * ty - qy * tx);
}
const ahead = [0, 0, 0],
  above = [0, 0, 0];
const rad = Math.PI / 180;

/**
 * Turns the head toward `look`, given in the world's upright frame off the
 * way he faces (`facing`, degrees to the right), from a chest turned by
 * `chest` (its world rotation). `limit` is how much of its reach the neck has (a gas mask's
 * hose holds it back), `rate` how quickly it follows.
 */
export function turnHead(state: HeadState, chest: Q, facing: number, look: Look, limit: number, rate: number, dt: number) {
  const r = headRules,
    yaw = (facing + look.yaw) * rad,
    pitch = look.pitch * rad,
    level = Math.cos(pitch);
  // The way he looks and the way up, seen from the chest.
  unturn(chest, Math.sin(yaw) * level, Math.sin(pitch), -Math.cos(yaw) * level, ahead);
  unturn(chest, 0, 1, 0, above);
  let toYaw = Math.atan2(ahead[0], -ahead[2]) / rad;
  const toPitch = Math.asin(clamp(ahead[1], -1, 1)) / rad;
  // Behind him is as far round as the neck goes, on the side it already is.
  if (Math.abs(toYaw) > 150) toYaw = Math.abs(toYaw) * (state.yaw < 0 ? -1 : 1);
  // The head stays level as the chest rolls, except lying down, where level means nothing.
  const upright = clamp((above[1] - 0.35) / 0.4, 0, 1),
    c = Math.cos(toYaw * rad),
    s = Math.sin(toYaw * rad),
    toRoll = (Math.atan2(above[0] * c + above[2] * s, Math.max(0.2, above[1])) / rad) * 0.7 * upright + look.roll;
  const k = 1 - Math.exp(-rate * Math.max(0, dt));
  state.yaw += (clamp(toYaw, -r.yaw * limit, r.yaw * limit) - state.yaw) * k;
  state.pitch += (clamp(toPitch, -r.down * limit, r.up * limit) - state.pitch) * k;
  state.roll += (clamp(toRoll, -r.roll * limit, r.roll * limit) - state.roll) * k;
  setTurn(state);
}

function setTurn(state: HeadState) {
  // Yaw, then pitch, then roll, each about the turned head's own axes.
  const y = (-state.yaw * rad) / 2,
    x = (state.pitch * rad) / 2,
    z = (-state.roll * rad) / 2;
  const cy = Math.cos(y),
    sy = Math.sin(y),
    cx = Math.cos(x),
    sx = Math.sin(x),
    cz = Math.cos(z),
    sz = Math.sin(z);
  // (yaw * pitch) * roll
  const ax = cy * sx,
    ay = sy * cx,
    az = -sy * sx,
    aw = cy * cx;
  const w = aw * cz - az * sz,
    sign = w < 0 ? -1 : 1;
  state.turn[0] = (ax * cz + ay * sz) * sign;
  state.turn[1] = (ay * cz - ax * sz) * sign;
  state.turn[2] = (az * cz + aw * sz) * sign;
  state.turn[3] = w * sign;
}

const f = (v: number) => v.toFixed(4);
// How much of the turn a point of the torso mesh takes, and the turn itself.
const headTurnGLSL = `
uniform vec4 head_turn;
vec4 headTurnQ = vec4(0.0, 0.0, 0.0, 1.0);
vec3 headSpin(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
vec3 headTurned(vec3 p) {
  float w = smoothstep(${f(headRules.neck.from)}, ${f(headRules.neck.to)}, p.y);
  if (p.y < ${f(headRules.collar.below)}) w *= 1.0 - smoothstep(${f(headRules.collar.from)}, ${f(headRules.collar.to)}, length(p.xz));
  if (p.z > ${f(headRules.back)}) w = 0.0;
  #ifdef INSTANCING
    vec4 turn = vec4(instance_line1.w, instance_line2.w, instance_line3.w, 0.0);
    turn.w = sqrt(max(0.0, 1.0 - dot(turn.xyz, turn.xyz)));
  #else
    vec4 turn = head_turn;
  #endif
  headTurnQ = normalize(mix(vec4(0.0, 0.0, 0.0, 1.0), turn, w));
  vec3 pivot = vec3(0.0, ${f(headRules.pivot.y)}, ${f(headRules.pivot.z)});
  return pivot + headSpin(headTurnQ, p - pivot);
}
`;

// The engine's own instancing chunk, but for the turn that rides in the
// unused last row of each instance's matrix (src/engine/render/instanced-casters.ts).
export const headTurnInstancingVS = `
attribute vec4 instance_line1;
attribute vec4 instance_line2;
attribute vec4 instance_line3;
attribute vec4 instance_line4;
mat4 getModelMatrix() {
  return matrix_model * mat4(vec4(instance_line1.xyz, 0.0), vec4(instance_line2.xyz, 0.0), vec4(instance_line3.xyz, 0.0), instance_line4);
}
`;
export const headTurnTransformVS = `
${headTurnGLSL}
vec4 evalWorldPosition(vec3 vertexPosition, mat4 modelMatrix) {
  return modelMatrix * vec4(headTurned(getLocalPosition(vertexPosition)), 1.0);
}
vec4 getPosition() {
  dModelMatrix = getModelMatrix();
  vec4 posW = evalWorldPosition(vertex_position.xyz, dModelMatrix);
  dPositionW = posW.xyz;
  return matrix_viewProjection * posW;
}
vec3 getWorldPosition() {
  return dPositionW;
}
`;
export const headTurnNormalVS = `
mat3 dNormalMatrix;
vec3 getNormal() {
  dNormalMatrix = getNormalMatrix(dModelMatrix);
  dNormalMatrix = mat3(
    dNormalMatrix * headSpin(headTurnQ, vec3(1.0, 0.0, 0.0)),
    dNormalMatrix * headSpin(headTurnQ, vec3(0.0, 1.0, 0.0)),
    dNormalMatrix * headSpin(headTurnQ, vec3(0.0, 0.0, 1.0)));
  return normalize(dNormalMatrix * getLocalNormal(vertex_normal));
}
`;
