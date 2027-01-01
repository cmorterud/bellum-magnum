import { supportHeight, type MapDefinition } from "./map";
import { groundGaitRules } from "./ground-gait";

export const footRules = {
  // The hip joints, this far out from the middle.
  hip: 0.145,
  thigh: 0.42,
  calf: 0.4,
  sole: 0.1125,
  near: 26,
  far: 32,
  maxGroundDelta: 0.34,
  // Standing still: a foot this far (m) or this far turned (rad) from where it
  // belongs steps there, one foot at a time, taking stepSeconds per step.
  settleDistance: 0.11,
  settleYaw: 0.42,
  stepSeconds: 0.22,
  stepLift: 0.07,
  stepYaw: 1.6,
  // The lower body keeps facing where the feet point until the aim has turned
  // past turnStart, then turns at turnRate (rad/s) with the feet stepping round.
  turnStart: (35 * Math.PI) / 180,
  turnRate: 3.2,
  maxTwist: (60 * Math.PI) / 180,
  // Fraction of full leg length a planted foot may be reached with.
  reach: 0.975,
};
export type FootContact = {
  x: number;
  y: number;
  z: number;
  stance: boolean;
  yaw: number;
  revision: number;
  pitch?: number;
  roll?: number;
  // Where the boot left the ground, so a swing starts exactly there.
  liftX?: number;
  liftZ?: number;
  // A standing step (settle or turn): progress 0..1 and where it started.
  step?: number;
  fromX?: number;
  fromZ?: number;
  fromYaw?: number;
  // The boot's own pitch through a recorded standing step (degrees), and whether it turns him.
  tilt?: number;
  turns?: boolean;
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (v: number) => {
  v = clamp(v, 0, 1);
  return v * v * (3 - 2 * v);
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// Gait phase advances by this many radians per metre actually travelled, so a
// full cycle (two steps) is 2π/gaitFrequency metres long.
export const gaitFrequency = (motion: number, sprint: number, crouch: number) =>
  (2.7 + 2.4 * crouch - 0.45 * sprint) / (0.4 + 0.6 * motion);
// One leg's place in the cycle. stride is how far the body travels while the
// foot is planted, which is exactly the distance the planted foot moves back
// relative to the hip: phase is driven by distance, so stance never slides.
// wade (0..1) lifts each boot clear of the water and keeps it down longer;
// mud (0..1) keeps the swing low, as boots dragged out of it.
export function footCycle(phase: number, motion: number, sprint: number, crouch: number, cadence = 1, wade = 0, mud = 0) {
  const duty = 0.58 - 0.3 * motion * (1 - 0.65 * crouch) - 0.04 * sprint + groundGaitRules.wadeDuty * wade;
  const cycle = (((phase / (Math.PI * 2)) % 1) + 1) % 1,
    stance = motion < 0.06 || cycle < duty;
  const swing = clamp((cycle - duty) / (1 - duty), 0, 1),
    length = (Math.PI * 2) / (gaitFrequency(motion, sprint, crouch) * cadence),
    stride = length * duty;
  return {
    stance,
    duty,
    cycle,
    swing,
    stride,
    length,
    along: stance ? stride * (0.5 - cycle / duty) : stride * (-0.5 + smooth(swing)),
    lift: stance
      ? 0
      : Math.sin(swing * Math.PI) *
        ((0.085 + 0.065 * sprint - 0.025 * crouch) * (1 - groundGaitRules.mudLift * mud) + groundGaitRules.wadeLift * wade) *
        Math.min(1, 0.35 + motion),
  };
}
// How far the hip must drop below a straight leg for both feet of the current
// stride to stay within reach: a slow walker takes short steps standing tall,
// a runner sinks into longer ones.
export function strideDip(stride: number, hipHeight: number) {
  const legs = (footRules.thigh + footRules.calf) * footRules.reach;
  return Math.max(0, hipHeight - Math.sqrt(Math.max(0, legs * legs - (stride * 0.5) ** 2)));
}

// Standing turns: the lower body holds its facing until the aim has swung past
// turnStart, then follows it round (the feet step to match). Moving, it faces
// the aim; the hips' strafe twist is added on top by the renderer.
export type StandTurn = { legYaw: number; turning: boolean; sign?: number };
export function advanceStandTurn(state: StandTurn, yaw: number, still: boolean, dt: number) {
  const diff = wrap(yaw - state.legYaw);
  if (!still) {
    state.legYaw = yaw;
    state.turning = false;
    return state;
  }
  if (Math.abs(diff) > footRules.turnStart) state.turning = true;
  if (state.turning) {
    const step = Math.sign(diff) * Math.min(Math.abs(diff), footRules.turnRate * Math.max(0, dt));
    if (step) state.sign = Math.sign(step);
    state.legYaw = wrap(state.legYaw + step);
    if (Math.abs(diff - step) < 0.03) state.turning = false;
  }
  // A sudden flick of the aim drags the hips along rather than wringing them.
  const twist = wrap(yaw - state.legYaw);
  if (Math.abs(twist) > footRules.maxTwist) state.legYaw = wrap(yaw - Math.sign(twist) * footRules.maxTwist);
  return state;
}

// A five-point sole footprint follows the same terrain used by movement. A
// nearby vertical trench wall is not a surface that can pull the boot upward.
export function footSupport(map: MapDefinition, x: number, z: number, yaw: number, rootY: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const sample = (dx: number, dz: number) => supportHeight(x + c * dx - s * dz, z + s * dx + c * dz, map, rootY + 0.23);
  const center = sample(0, 0),
    toe = sample(0, -0.18),
    heel = sample(0, 0.07),
    left = sample(-0.08, 0),
    right = sample(0.08, 0);
  if ([center, toe, heel, left, right].some((y) => !Number.isFinite(y) || Math.abs(y - rootY) > footRules.maxGroundDelta)) return null;
  const pitch = clamp(-Math.atan2(heel - toe, 0.25), -0.38, 0.38),
    roll = clamp(Math.atan2(right - left, 0.16), -0.3, 0.3);
  // Raise the sole enough for the highest footprint sample after its tilt.
  let height = center + footRules.sole;
  for (const [dx, dz, y] of [
    [0, -0.18, toe],
    [0, 0.07, heel],
    [-0.08, 0, left],
    [0.08, 0, right],
  ]) {
    const soleY = dx * Math.sin(roll) - dz * Math.sin(pitch) - footRules.sole * Math.cos(pitch) * Math.cos(roll);
    height = Math.max(height, y - soleY);
  }
  return { height, pitch, roll };
}
const flatSupport = (rootY: number) => ({ height: rootY + footRules.sole, pitch: 0, roll: 0 });

export type FootInput = {
  x: number;
  z: number;
  yaw: number;
  rootY: number;
  phase: number;
  motion: number;
  sprint: number;
  crouch: number;
  forward: number;
  sideways: number;
  side: number;
  revision: number;
  dt?: number;
  // Which way the lower body faces (defaults to yaw), cycle length scale, and
  // whether this foot may start a standing step (the other foot is planted).
  facing?: number;
  cadence?: number;
  mayStep?: boolean;
  // Set when the body has all but stopped, so a boot still in the air lands at once.
  still?: boolean;
  // Which way a standing turn is going, so both boots turn the same way round.
  turnSign?: number;
  // Where a standing turn is heading: steps aim there, not at the hips' yaw
  // part-way round, so a quarter turn takes two or three steps, not four.
  turnTo?: number;
  // The ground's effect on the stride (src/ground-gait.ts): water depth as a
  // wade 0..1, mud 0..1 (a fresh plant slips back up to groundGaitRules.mudSlip).
  wade?: number;
  mud?: number;
  // Where this boot belongs when he stands still (src/stance.ts); square under the hip if not given.
  home?: FootHome;
  // A stride taken from a recording (src/recorded-gait.ts), in place of footCycle's.
  stride?: RecordedStride;
  // Standing steps taken from a recording, in place of the drawn one.
  steps?: StandingSteps;
};
/** How a standing boot goes from place to place, `t` (0 to 1) of the way: how far it has come and turned, its height (metres) and pitch (degrees). `turning`: a step that turns him. */
export type StandingSteps = {
  seconds(turning: boolean): number;
  at(turning: boolean, t: number): { progress: number; turn: number; raise: number; pitch: number };
};
/** How a recorded stride goes, laid over footCycle's by `weight`: how long it is (metres), the part of it a boot is down, how far ahead of the hip it lands and how wide it tracks, and how far a swinging boot has come. */
export type RecordedStride = { weight: number; length: number; duty: number; land: number; width: number; progress: number };
type StrideCycle = ReturnType<typeof footCycle> & { land: number; width: number; travel: number };
/** footCycle with a recorded stride laid over it: also how far ahead of the hip a boot lands, how wide it tracks and how far a swinging one has come. */
export function strideCycle(
  phase: number,
  motion: number,
  sprint: number,
  crouch: number,
  cadence: number,
  wade: number,
  mud: number,
  over?: RecordedStride,
) {
  const cycle: StrideCycle = Object.assign(footCycle(phase, motion, sprint, crouch, cadence, wade, mud), { land: 0, width: 1, travel: 0 });
  cycle.land = cycle.stride * 0.5;
  cycle.travel = smooth(cycle.swing);
  if (!over || over.weight <= 0) return cycle;
  const w = over.weight,
    mix = (a: number, b: number) => a + (b - a) * w;
  cycle.land = mix(cycle.land, over.land * over.length);
  cycle.duty = mix(cycle.duty, over.duty);
  cycle.length = mix(cycle.length, over.length);
  cycle.stride = cycle.length * cycle.duty;
  cycle.stance = motion < 0.06 || cycle.cycle < cycle.duty;
  cycle.swing = clamp((cycle.cycle - cycle.duty) / (1 - cycle.duty), 0, 1);
  cycle.along = cycle.land - cycle.cycle * cycle.length;
  cycle.lift *= 1 - w;
  cycle.width = mix(1, over.width);
  cycle.travel = mix(smooth(cycle.swing), over.progress);
  return cycle;
}
/** A standing boot's place in the frame the hips face: metres to the right and ahead, toe turned out (degrees to the right), heel up (degrees) and the ankle's rise that goes with it. */
export type FootHome = { side: number; ahead: number; toe: number; heel: number; raise: number };
// map null: flat ground at rootY, for soldiers past terrain-IK range.
export function updateFootContact(previous: FootContact | undefined, input: FootInput, map: MapDefinition | null) {
  const dt = Math.max(0, input.dt ?? 1 / 60),
    facing = input.facing ?? input.yaw;
  const gait = strideCycle(
    input.phase,
    input.motion,
    input.sprint,
    input.crouch,
    input.cadence ?? 1,
    input.wade ?? 0,
    input.mud ?? 0,
    input.stride,
  );
  const c = Math.cos(input.yaw),
    s = Math.sin(input.yaw),
    length = Math.max(0.001, Math.hypot(input.forward, input.sideways));
  const dx = (s * input.forward + c * input.sideways) / length,
    dz = (-c * input.forward + s * input.sideways) / length;
  const fc = Math.cos(facing),
    fs = Math.sin(facing);
  const track = input.side * footRules.hip * gait.width,
    baseX = input.x + fc * track,
    baseZ = input.z + fs * track;
  const home = input.home,
    toe = home ? (home.toe * Math.PI) / 180 : 0,
    out = home ? home.side : input.side * footRules.hip,
    front = home ? home.ahead : 0;
  // Where the boot stands with the hips facing `yaw`.
  const homeX = (yaw: number) => input.x + Math.cos(yaw) * out + Math.sin(yaw) * front,
    homeZ = (yaw: number) => input.z + Math.sin(yaw) * out - Math.cos(yaw) * front;
  const old = previous && previous.revision === input.revision ? previous : undefined;
  const goal = input.turnTo ?? facing,
    moving = input.motion >= 0.06 && !input.still,
    blend = 1 - Math.exp(-18 * dt);
  let x: number,
    z: number,
    yaw: number,
    lift = gait.lift,
    stance = gait.stance,
    step: number | undefined,
    liftX = old?.liftX,
    liftZ = old?.liftZ;
  let fromX = old?.fromX,
    fromZ = old?.fromZ,
    fromYaw = old?.fromYaw,
    turns = old?.turns,
    tilt: number | undefined;
  const toward = (a: number, b: number, t: number) => a + wrap(b - a) * t;
  if (moving) {
    yaw = old ? toward(old.yaw, facing, blend) : facing;
    if (gait.stance) {
      // Keep a planted boot where it is; only a new plant lands where the cycle says.
      const held =
        old && old.stance && old.step === undefined && Math.hypot(old.x - baseX, old.z - baseZ) < Math.max(0.2, gait.stride * 0.5 + 0.12);
      x = held ? old.x : baseX + dx * gait.along;
      z = held ? old.z : baseZ + dz * gait.along;
      // In mud a boot just put down skids back a few centimetres before it bites.
      if (held && input.mud && gait.cycle < gait.duty * 0.3) {
        const slide =
          groundGaitRules.mudSlip * input.mud * Math.min(1, dt / ((0.3 * gait.duty * gait.length) / Math.max(0.5, 4.5 * input.motion)));
        x -= dx * slide;
        z -= dz * slide;
      }
    } else {
      // Swing from exactly where the boot lifted to the spot it will land on:
      // half a stride ahead of where the hip will be at touchdown. Both ends are
      // still in world space, so the boot neither jumps nor skids at either.
      // A man who sets off while a boot is still in the air from turning round swings it on from there.
      if (!old || old.stance || old.step !== undefined || liftX === undefined) {
        liftX = old ? old.x : baseX - dx * (gait.stride - gait.land);
        liftZ = old ? old.z : baseZ - dz * (gait.stride - gait.land);
      }
      const ahead = gait.land + (1 - gait.swing) * (1 - gait.duty) * gait.length;
      const t = gait.travel,
        landX = baseX + dx * ahead,
        landZ = baseZ + dz * ahead;
      x = liftX! + (landX - liftX!) * t;
      z = liftZ! + (landZ - liftZ!) * t;
    }
  } else if (
    old &&
    (old.step !== undefined ||
      !old.stance ||
      (input.mayStep !== false &&
        (Math.hypot(old.x - homeX(goal), old.z - homeZ(goal)) > footRules.settleDistance ||
          Math.abs(wrap(goal + toe - old.yaw)) > footRules.settleYaw)))
  ) {
    // Standing: a boot caught mid-stride, left behind on stopping, or turned
    // out by a standing turn takes one short step to where it belongs.
    if (old.step === undefined) {
      step = 0;
      fromX = old.x;
      fromZ = old.z;
      fromYaw = old.yaw;
    } else step = old.step;
    if (step === 0) turns = Math.abs(wrap(goal + toe - fromYaw!)) > footRules.settleYaw;
    step = Math.min(1, step + dt / (input.steps?.seconds(!!turns) ?? footRules.stepSeconds));
    // One step turns the boot at most stepYaw; a bigger turn takes more steps.
    let want = wrap(goal + toe - fromYaw!);
    if (input.turnSign && Math.abs(want) > 2 && Math.sign(want) !== input.turnSign) want += input.turnSign * Math.PI * 2;
    const taken = input.steps?.at(!!turns, step),
      t = taken?.progress ?? smooth(step),
      turn = clamp(want, -footRules.stepYaw, footRules.stepYaw),
      toYaw = fromYaw! + turn;
    const toX = homeX(toYaw - toe),
      toZ = homeZ(toYaw - toe);
    x = fromX! + (toX - fromX!) * t;
    z = fromZ! + (toZ - fromZ!) * t;
    yaw = fromYaw! + turn * (taken?.turn ?? t);
    tilt = taken?.pitch;
    lift = taken?.raise ?? Math.sin(step * Math.PI) * footRules.stepLift * (1 - 0.3 * input.crouch);
    stance = step >= 1;
    if (stance) step = undefined;
  } else if (old) {
    // Planted and close enough: the boot does not move or swivel.
    x = old.x;
    z = old.z;
    yaw = old.yaw;
    stance = true;
  } else {
    x = homeX(facing);
    z = homeZ(facing);
    yaw = facing + toe;
    stance = true;
  }
  let support = map ? footSupport(map, x, z, yaw, input.rootY) : flatSupport(input.rootY);
  if (!support) {
    x = baseX;
    z = baseZ;
    step = undefined;
    support = footSupport(map!, x, z, yaw, input.rootY);
  }
  if (!support) return null;
  const pitch = (old?.pitch ?? support.pitch) + (support.pitch - (old?.pitch ?? support.pitch)) * blend;
  const roll = (old?.roll ?? support.roll) + (support.roll - (old?.roll ?? support.roll)) * blend;
  const clearance = Math.abs(support.pitch - pitch) * 0.21 + Math.abs(support.roll - roll) * 0.1;
  let y = support.height + lift + clearance;
  if (old && old.stance && stance && y < old.y) y = Math.max(y, old.y + (y - old.y) * blend);
  const contact: FootContact = previous ?? { x, y: support.height, z, stance, yaw, revision: input.revision };
  Object.assign(contact, {
    x,
    y,
    z,
    stance,
    yaw,
    revision: input.revision,
    pitch,
    roll,
    liftX,
    liftZ,
    step,
    fromX,
    fromZ,
    fromYaw,
    tilt,
    turns,
  });
  return { contact, pitch, roll };
}
