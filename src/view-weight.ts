// Weight for the first-person weapon and eye. Presentation only: none of this
// reaches the simulation's aim, and every weapon offset fades out as the sights
// come up so a settled aim stays exactly on the camera ray.
//
// - turning fast, the weapon trails the view a little and swings back past
//   centre when the turn stops;
// - stopping a run (or starting one), the weapon carries on forward and dips,
//   then settles;
// - landing from a hop or a fall, the eye and the weapon dip and spring back,
//   more after a longer drop.
export interface ViewWeightInput {
  yaw: number; // radians, the view's heading
  pitch: number; // radians
  vx: number;
  vz: number; // ground velocity, metres a second, world axes
  airborne: boolean; // hopping or falling
  landedAt: number; // tick of the last landing
  tick: number;
  ads: number; // 0 at the hip, 1 in the sights
}
type Spring = { at: number; speed: number };
const spring = (): Spring => ({ at: 0, speed: 0 });
export interface ViewWeight {
  started: boolean;
  yaw: number;
  pitch: number;
  forward: number;
  side: number; // smoothed camera-local ground speed
  airTicks: number;
  landedAt: number;
  sway: { yaw: Spring; pitch: Spring; z: Spring; dip: Spring; x: Spring; roll: Spring; land: Spring; eye: Spring };
}
export const viewWeightRules = {
  frequency: 2.3,
  damping: 0.5, // a little overshoot before it settles
  turnLag: 0.012,
  maxTurnLag: 4, // degrees of trail per degree a second
  pitchLag: 0.008,
  maxPitchLag: 3,
  surge: 0.0028,
  maxSurge: 0.045, // metres of carry per m/s² of braking
  surgeDip: 0.22,
  maxSurgeDip: 4, // muzzle dip, degrees per m/s²
  sideSway: 0.0016,
  maxSideSway: 0.025,
  sideRoll: 0.25,
  maxSideRoll: 3.5,
  landing: 1.1,
  eyeLanding: 0.75, // m/s kick down at a full landing
};
export function viewWeight(): ViewWeight {
  return {
    started: false,
    yaw: 0,
    pitch: 0,
    forward: 0,
    side: 0,
    airTicks: 0,
    landedAt: -Infinity,
    sway: { yaw: spring(), pitch: spring(), z: spring(), dip: spring(), x: spring(), roll: spring(), land: spring(), eye: spring() },
  };
}
const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const degrees = 180 / Math.PI;

function settle(s: Spring, target: number, dt: number, frequency = viewWeightRules.frequency, damping = viewWeightRules.damping) {
  const w = 2 * Math.PI * frequency;
  s.speed += (-w * w * (s.at - target) - 2 * damping * w * s.speed) * dt;
  s.at += s.speed * dt;
}

export interface ViewWeightPose {
  x: number;
  y: number;
  z: number; // weapon offsets, metres, camera space
  pitch: number;
  yaw: number;
  roll: number; // weapon offsets, degrees
  eye: number; // the eye's dip, metres (negative is down)
}
export function stepViewWeight(state: ViewWeight, input: ViewWeightInput, frameSeconds: number): ViewWeightPose {
  const r = viewWeightRules,
    s = state.sway;
  // The view looks along (sin yaw, -cos yaw); its right is (cos yaw, sin yaw).
  const forwardSpeed = input.vx * Math.sin(input.yaw) - input.vz * Math.cos(input.yaw);
  const sideSpeed = input.vx * Math.cos(input.yaw) + input.vz * Math.sin(input.yaw);
  const turn = wrap(input.yaw - state.yaw),
    tilt = input.pitch - state.pitch;
  // First frame, a respawn or a cut: start at rest rather than lurch.
  if (!state.started || Math.abs(turn) > 1.2 || frameSeconds <= 0) {
    Object.assign(state, viewWeight(), {
      started: true,
      yaw: input.yaw,
      pitch: input.pitch,
      forward: forwardSpeed,
      side: sideSpeed,
      landedAt: input.landedAt,
    });
    return { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, eye: 0 };
  }
  // A long hitch would wind the springs up; step them in short slices.
  const dt = Math.min(frameSeconds, 1 / 15),
    steps = Math.ceil(dt / (1 / 120)),
    h = dt / steps;
  const turnRate = (turn / dt) * degrees,
    tiltRate = (tilt / dt) * degrees;
  // The simulation's velocity steps at 30 Hz: smooth it before taking its change.
  const blend = 1 - Math.exp(-dt / 0.08);
  const forward = state.forward + (forwardSpeed - state.forward) * blend,
    side = state.side + (sideSpeed - state.side) * blend;
  const surge = (forward - state.forward) / dt,
    drift = (side - state.side) / dt;
  Object.assign(state, { yaw: input.yaw, pitch: input.pitch, forward, side });
  if (input.airborne) state.airTicks++;
  if (input.landedAt > state.landedAt) {
    // A short hop lands light; a long drop lands hard.
    const weight = Math.max(0.35, Math.min(1.4, state.airTicks / 18));
    s.land.speed -= r.landing * weight;
    s.eye.speed -= r.eyeLanding * weight;
    state.landedAt = input.landedAt;
    state.airTicks = 0;
  } else if (!input.airborne) state.airTicks = 0;
  for (let i = 0; i < steps; i++) {
    // Yaw grows turning right; the weapon keeps pointing back left (+Y).
    settle(s.yaw, clamp(turnRate * r.turnLag, r.maxTurnLag), h);
    settle(s.pitch, clamp(-tiltRate * r.pitchLag, r.maxPitchLag), h);
    // Braking (surge < 0) carries the weapon forward (camera -z) and dips it.
    settle(s.z, clamp(surge * r.surge, r.maxSurge), h);
    settle(s.dip, clamp(surge * r.surgeDip, r.maxSurgeDip), h);
    settle(s.x, clamp(-drift * r.sideSway, r.maxSideSway), h);
    settle(s.roll, clamp(drift * r.sideRoll, r.maxSideRoll), h);
    settle(s.land, 0, h, 2.6, 0.45);
    settle(s.eye, 0, h, 2.2, 0.6);
  }
  const free = 1 - Math.max(0, Math.min(1, input.ads));
  return {
    x: free * (s.x.at - s.yaw.at * 0.0018),
    // A full landing dips the weapon about 4 cm and its muzzle ~3°, the eye ~4 cm.
    y: free * (s.land.at * 0.6 + s.pitch.at * 0.0015),
    z: free * s.z.at,
    pitch: free * (s.pitch.at + s.dip.at + s.land.at * 40),
    yaw: free * s.yaw.at,
    roll: free * (s.roll.at + s.yaw.at * 0.6),
    eye: s.eye.at * 0.8,
  };
}

// Degrees the eye tips down during a climb or vault, to see the hands plant.
export function mantleGlance(m: { from: { y: number }; to: { y: number }; startTick: number; endTick: number }, tick: number) {
  const t = Math.max(0, Math.min(1, (tick - m.startTick) / (m.endTick - m.startTick)));
  const ease = (v: number) => {
    v = Math.max(0, Math.min(1, v));
    return v * v * (3 - 2 * v);
  };
  return (m.to.y > m.from.y ? 10 : 6) * ease(t / 0.2) * (1 - ease((t - 0.5) / 0.4));
}
