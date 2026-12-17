// Getting into and out of the patrol car (src/sidecar.ts) without a jump cut.
// Presentation only: the simulation still puts a rider on his seat, or back
// on the ground, in a single tick, so nothing about who sits where or when he
// can shoot changes, and co-op needs nothing new on the wire. The renderer
// sees a soldier's place in the car change and, for a moment, draws him on a
// short step from where he was last drawn to where he is now: up over the
// side and down onto the seat, or over the side and down to the ground, with
// the leading leg raised and the body turning to its new facing. The end of
// the path follows the seat, so a moving car carries the step with it.

export const carBoardingRules = {
  // How long each step takes, seconds.
  boardSeconds: 0.6,
  exitSeconds: 0.45,
  // Moving to another seat in the same car (a bot making room for a player).
  swapSeconds: 0.45,
  // Height of the step over the car's side above a straight line, metres.
  lift: 0.32,
  // A change of place farther than this from where he was drawn (a respawn,
  // a car fetched back to its shed) is not stepped.
  reach: 4,
};

export type CarStepKind = "board" | "exit" | "swap";
export type CarStepPlace = { x: number; y: number; z: number; yaw: number };
export interface CarStep {
  kind: CarStepKind;
  from: CarStepPlace;
  // Whether he was sitting where he started, and whether he sits at the end.
  fromSeated: boolean;
  toSeated: boolean;
  // Draw tick the step began on.
  start: number;
  seconds: number;
}
export interface CarStepFrame extends CarStepPlace {
  // How far through the step, 0..1.
  t: number;
  // Leading leg raised over the side, 0..1.
  leg: number;
  // Eased seated weight, 0 standing .. 1 sitting, for the first-person eye.
  seated: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** A step for a change of place in the car, or none when the change is not one to step. */
export function startCarStep(
  before: string | undefined,
  after: string,
  from: CarStepPlace | undefined,
  to: { x: number; z: number },
  tick: number,
  fromSeated: boolean,
  toSeated: boolean,
): CarStep | undefined {
  // First sight of a soldier, or no change of place.
  if (before === undefined || before === after || !from || !Number.isFinite(from.x)) return undefined;
  if (Math.hypot(to.x - from.x, to.z - from.z) > carBoardingRules.reach) return undefined;
  const kind: CarStepKind = !before ? "board" : !after ? "exit" : "swap";
  const r = carBoardingRules;
  return {
    kind,
    from: { ...from },
    fromSeated,
    toSeated,
    start: tick,
    seconds: kind === "board" ? r.boardSeconds : kind === "exit" ? r.exitSeconds : r.swapSeconds,
  };
}

/** Where to draw the soldier on his step this frame; undefined once it is over. */
export function carStepFrame(step: CarStep, to: CarStepPlace, tick: number): CarStepFrame | undefined {
  const t = clamp01((tick - step.start) / 30 / step.seconds);
  if (t >= 1) return undefined;
  const { from } = step,
    along = smooth(t);
  // Climbing in, the body rises early (up onto the running board) and settles
  // late; climbing out it stays up and drops at the end. Either way a hump
  // carries it over the car's side.
  const rising = to.y >= from.y;
  const height = rising ? 1 - (1 - t) * (1 - t) : t * t;
  const hump = Math.sin(Math.PI * t) * carBoardingRules.lift * (step.kind === "swap" ? 0.5 : 1);
  return {
    x: from.x + (to.x - from.x) * along,
    y: from.y + (to.y - from.y) * height + hump,
    z: from.z + (to.z - from.z) * along,
    yaw: from.yaw + turn(from.yaw, to.yaw) * smooth(clamp01(t * 1.4)),
    t,
    leg: Math.sin(Math.PI * clamp01(t * 1.15)),
    seated: Number(step.fromSeated) + (Number(step.toSeated) - Number(step.fromSeated)) * smooth(clamp01((t - 0.25) / 0.75)),
  };
}
