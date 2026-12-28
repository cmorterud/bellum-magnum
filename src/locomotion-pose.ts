// Presentation only: how a moving soldier's body carries itself (thread
// "Animate soldier movement dramatically better", 2026-12-09). The planted-foot
// gait (src/foot-placement.ts) decides where the boots go; this decides what
// the pelvis, chest and rifle do over them, and how each boot rolls from heel
// to toe. Everything here is a few sines per soldier, so it costs nothing at
// 64 a side. Angles are degrees, lengths metres, in the rig's frames (y up,
// -z ahead, +x to the soldier's right).
import { footCycle } from "./foot-placement";

export const locomotionRules = {
  // Body rise and fall per step: a walker vaults over a straight leg (highest
  // mid-stance), a runner sinks into the stance leg and floats between steps.
  bobWalk: 0.026,
  bobRun: 0.05,
  bobSprint: 0.062,
  // Side to side over the standing leg, less the faster he goes.
  swayWalk: 0.032,
  swayRun: 0.014,
  // The free hip drops (roll) and the pelvis swings with the leg (yaw); the
  // chest turns against the pelvis so the shoulders stay square to the aim.
  hipRoll: 5,
  hipYawWalk: 8,
  hipYawRun: 14,
  chestCounter: 0.85,
  // Forward lean by gait, and how strongly a start or a stop throws the
  // body forward or back (degrees per m/s² of travel change, capped).
  leanRun: 8,
  leanSprint: 21,
  leanCrouch: 19,
  accelLean: 1.1,
  accelCap: 15,
  // Heel strike, roll over and toe off.
  heelStrike: 16,
  toeOff: 34,
  swingToe: 30,
  toeLength: 0.17,
  heelLength: 0.07,
  // A sprinter's heel kicks up behind him before the knee drives through.
  heelKick: 0.24,
  heelBack: 0.18,
  kneeDrive: 0.08,
  // Rifle carry blend speeds (1/s).
  carryRate: 7,
  standLow: 0.94,
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const clamp01 = (v: number) => clamp(v, 0, 1);
const smooth = (v: number) => {
  v = clamp01(v);
  return v * v * (3 - 2 * v);
};

export type GaitBody = {
  // Pelvis: rise/fall and sway added to the body joint; roll and yaw on the hips.
  bob: number;
  sway: number;
  roll: number;
  hipYaw: number;
  // Chest: counter turn, counter roll and the small nod each footfall gives it.
  chestYaw: number;
  chestRoll: number;
  chestPitch: number;
  // How much of a run (0 walk .. 1 run) the gait is.
  run: number;
};
// Leg 0 is the left: its stance starts at phase 0 and is centred at π·duty.
export function gaitBody(phase: number, motion: number, sprint: number, crouch: number, cadence = 1): GaitBody {
  const r = locomotionRules;
  if (motion < 0.04) return { bob: 0, sway: 0, roll: 0, hipYaw: 0, chestYaw: 0, chestRoll: 0, chestPitch: 0, run: 0 };
  const { duty } = footCycle(phase, motion, sprint, crouch, cadence);
  const run = smooth((motion - 0.45) / 0.4);
  const weight = Math.min(1, motion * 3) * (1 - 0.45 * crouch);
  const mid = phase - Math.PI * duty;
  const step = Math.cos(2 * mid);
  // Walking: highest at mid-stance. Running: lowest at mid-stance.
  const height = r.bobWalk + (r.bobRun - r.bobWalk) * run + (r.bobSprint - r.bobRun) * sprint;
  const bob = height * (step * (1 - 2 * run) - 1) * 0.5 * weight;
  const over = Math.cos(mid);
  const sway = -(r.swayWalk + (r.swayRun - r.swayWalk) * run) * over * weight;
  const roll = -r.hipRoll * over * weight * (1 - 0.4 * run);
  // The pelvis turns with the leg swinging forward (left hip ahead while the
  // right foot stands, i.e. half a cycle after the left's stance midpoint).
  const hipYaw = (r.hipYawWalk + (r.hipYawRun - r.hipYawWalk) * run) * Math.sin(mid) * weight;
  return {
    bob,
    sway,
    roll,
    hipYaw,
    run,
    chestYaw: -hipYaw * r.chestCounter,
    chestRoll: -roll * 0.35,
    // Each footfall's load nods the chest down a touch, a beat after it lands.
    chestPitch: -(1.2 + 2.2 * run) * Math.max(0, Math.cos(2 * phase - 0.7)) * weight,
  };
}

// How much of a stride's hip drop is taken at this point of the cycle. A runner
// stays down in his knees; a walker comes up over a straight leg at mid-stance
// and only drops between steps, when the rear heel is up and the front one down.
export function strideDrop(phase: number, motion: number, sprint: number, crouch: number, cadence = 1) {
  if (motion < 0.06) return 1;
  const { duty } = footCycle(phase, motion, sprint, crouch, cadence),
    walk = (1 - smooth((motion - 0.45) / 0.4)) * smooth((motion - 0.06) / 0.12) * (1 - crouch),
    between = 0.5 - 0.5 * Math.cos(2 * (phase - Math.PI * duty));
  return 1 - walk * (0.9 - 0.45 * between);
}

// Forward lean (negative = forward) from the gait plus a start or stop: the
// body pitches into acceleration and is thrown back by braking.
export function gaitLean(
  forward: number,
  motion: number,
  sprint: number,
  crouch: number,
  acceleration: number,
  recorded?: { weight: number; lean: number },
) {
  const r = locomotionRules;
  // Backing off he leans back only a little.
  const own = -forward * (forward < 0 ? 0.4 : 1) * motion * (r.leanRun + (r.leanSprint - r.leanRun) * sprint);
  const travel = (recorded ? own + (recorded.lean - own) * recorded.weight : own) - r.leanCrouch * crouch * Math.min(1, motion * 2.5);
  const surge = -clamp(acceleration * r.accelLean, -r.accelCap, r.accelCap);
  return travel + surge;
}

export type FootRoll = { pitch: number; raise: number; back: number };
// One boot's roll through the cycle: heel strike, flat, heel off over the toe,
// toe pointed through the swing, and a sprinter's heel kick.
export function footRoll(phase: number, motion: number, sprint: number, crouch: number, cadence = 1, wade = 0, mud = 0): FootRoll {
  const r = locomotionRules;
  if (motion < 0.06) return { pitch: 0, raise: 0, back: 0 };
  const g = footCycle(phase, motion, sprint, crouch, cadence, wade, mud);
  const amount = Math.min(1, (motion - 0.06) * 3) * (1 - 0.5 * crouch) * (1 - 0.6 * mud) * (1 - 0.5 * wade);
  const run = smooth((motion - 0.45) / 0.4);
  let pitch = 0,
    raise = 0,
    back = 0;
  if (g.stance) {
    const t = g.cycle / g.duty;
    // Lands on the heel (toe up) and rolls flat over the first fifth.
    const strike = (1 - smooth(t / 0.22)) * r.heelStrike * (1 - 0.6 * run);
    // Heel comes up over the toe for the last part of the stance.
    const off = smooth((t - 0.62) / 0.38) * r.toeOff * (0.8 + 0.4 * run);
    pitch = strike - off;
    raise = Math.sin((strike * Math.PI) / 180) * r.heelLength + Math.sin((off * Math.PI) / 180) * r.toeLength;
  } else {
    const s = g.swing;
    // Toe still pointed as the foot leaves, flattening, then up for the heel strike.
    pitch = -(1 - smooth(s / 0.55)) * r.swingToe * (0.7 + 0.5 * run) + smooth((s - 0.6) / 0.4) * r.heelStrike * (1 - 0.6 * run);
    // Heel kick: early in the swing the boot rises behind the runner.
    const kick = (Math.sin(Math.PI * clamp01(s / 0.75)) * (run * 0.45 + sprint)) / 1.45;
    // Then the knee drives through high before the boot reaches for the ground.
    const drive = Math.sin(Math.PI * clamp01((s - 0.45) / 0.45)) * sprint;
    raise = r.heelKick * kick + r.kneeDrive * drive + Math.sin((-Math.min(0, pitch) * Math.PI) / 180) * r.toeLength * 0.5;
    back = r.heelBack * kick * (1 - s);
  }
  return { pitch: pitch * amount, raise: raise * amount, back: back * amount };
}

// How the rifle is carried when it isn't up: down off the shoulder while he
// stands or moves, at the port (across the chest, muzzle up by the left
// shoulder) at a sprint. Offsets from the shouldered pose, in the upper
// body's frame.
export type Carry = { low: number; port: number };
export function advanceCarry(
  carry: Carry,
  ready: boolean,
  motion: number,
  sprint: number,
  longGun: boolean,
  dt: number,
  most = longGun ? 1 : 0.6,
) {
  const r = locomotionRules;
  const portTarget = !ready && longGun ? smooth((sprint - 0.25) / 0.5) : 0;
  // Standing at ease the muzzle still rests low, a little higher than on the move.
  const lowTarget = !ready ? (r.standLow + (1 - r.standLow) * Math.min(1, motion * 2.2)) * (1 - portTarget) * most : 0;
  // Raising to the shoulder is quicker than lowering.
  const k = 1 - Math.exp(-locomotionRules.carryRate * (ready ? 1.8 : 1) * dt);
  carry.low += (lowTarget - carry.low) * k;
  carry.port += (portTarget - carry.port) * k;
  return carry;
}
// Men carry a rifle their own way: muzzle down with the butt still in the
// shoulder, level across the belt with both arms let down, or up across the
// chest. Position from the shouldered rifle's, then turns in the rifle's own
// frame after the aim: yaw (muzzle to the left), pitch (muzzle up), and roll
// about the barrel.
export type Hold = { x: number; y: number; z: number; pitch: number; yaw: number; roll: number };
export const carryHolds = {
  ready: { x: -0.055, y: -0.16, z: 0.05, pitch: -30, yaw: 22, roll: -8 },
  belt: { x: -0.1, y: -0.35, z: 0.2, pitch: 7, yaw: 60, roll: -14 },
  chest: { x: -0.13, y: -0.2, z: 0.18, pitch: 34, yaw: 44, roll: 12 },
  port: { x: -0.19, y: -0.1, z: 0.19, pitch: 46, yaw: 54, roll: 22 },
} satisfies Record<string, Hold>;
export type CarryHold = "ready" | "belt" | "chest";
/** How this man carries his weapon: a gun too heavy to shoulder always hangs level at the belt, a pistol points at the ground. */
export const holdFor = (id: number, longGun: boolean, heavy: boolean): CarryHold =>
  heavy ? "belt" : !longGun ? "ready" : (["ready", "belt", "ready", "chest", "belt"] as const)[(id * 7 + (id >> 2)) % 5];
export function carryOffset(carry: Carry, phase: number, motion: number, crouch: number, hold: CarryHold = "ready"): Hold {
  const { low, port } = carry,
    a = carryHolds[hold],
    b = carryHolds.port;
  const pump = Math.sin(phase) * motion;
  // On his knees or bent low, the muzzle clears the ground and a level rifle lies over the raised thigh.
  const lifted = crouch * low;
  return {
    x: a.x * low + b.x * port,
    y: a.y * low + b.y * port + (hold === "belt" ? 0.13 : 0.02) * lifted + 0.025 * Math.abs(Math.cos(phase)) * port * motion,
    z: a.z * low + b.z * port,
    pitch: a.pitch * low + b.pitch * port + (hold === "ready" ? 24 : 4) * lifted + pump * 2.5 * low,
    yaw: a.yaw * low + b.yaw * port + pump * (3 * low + 10 * port),
    roll: a.roll * low + b.roll * port,
  };
}
