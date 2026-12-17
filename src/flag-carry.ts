// How a capture-the-flag carrier holds the flag: a tall staff gripped in both
// hands in front of the body, the cloth flying well above head height, so a
// carrier is picked out at a glance across no man's land. The same staff is
// seen in first person, rising past the right of the view.
//
// Presentation only (src/ctf-render.ts places the flag, src/rendering.ts
// poses the arms); the rule that the flag takes both hands is ctfCommand.

import * as pc from "playcanvas";

export type V = readonly [number, number, number];
export interface StaffGrip {
  // The staff's foot and its direction, in the frame it is held in.
  foot: V;
  along: V;
  // How far up the staff from the foot each hand grips: [left, right].
  hands: readonly [number, number];
  // Where the shoulders sit while holding it, when the frame sets them.
  shoulders?: readonly [V, V];
}

const unit = (x: number, y: number, z: number): V => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};

// The carried flag is the stand's flag scaled up: about 2.8 m of staff and a
// 1.4 by 0.8 m cloth.
export const carriedFlagScale = 1.6;
// On its stand it is bigger still, a standard on a 3.5 m staff with a 1.7 by
// 1 m cloth, picked out from the far side of no man's land.
export const homeFlagScale = 2;

// On a soldier, in the upper body's frame (x right, y up, -z forward): the
// staff stands just right of centre in front of the belt, leaning a little
// forward, right hand low at the hip and left hand at the chest.
export const bodyGrip: StaffGrip = {
  foot: [0.12, -0.34, -0.25],
  along: unit(0.05, 1, -0.2),
  hands: [0.72, 0.36],
};

// In first person, in the camera's frame: the staff comes up from low right,
// leaning forward so its top and the cloth fly in the upper right of the view.
// In first person, in the camera's frame: the staff crosses the lower right
// of the view, left hand low near the middle and right hand above it, and
// leans well forward so its top and the cloth fly in the upper right.
const viewLeft: V = [0.12, -0.37, -0.5],
  viewAlong = unit(0.45, 0.62, -0.64),
  viewSpan = 0.3,
  viewLow = 0.25;
export const viewGrip: StaffGrip = {
  foot: [viewLeft[0] - viewAlong[0] * viewLow, viewLeft[1] - viewAlong[1] * viewLow, viewLeft[2] - viewAlong[2] * viewLow],
  along: viewAlong,
  hands: [viewLow, viewLow + viewSpan],
  shoulders: [
    [-0.12, -0.5, -0.2],
    [0.42, -0.48, -0.2],
  ],
};

// The staff is slimmed when carried, so the scaled-up flag keeps a staff a
// hand can close round (about 5 cm).
export const carriedStaffThickness = 0.6;

// A point that far up the staff.
export const gripPoint = (grip: StaffGrip, up: number): V => [
  grip.foot[0] + grip.along[0] * up,
  grip.foot[1] + grip.along[1] * up,
  grip.foot[2] + grip.along[2] * up,
];

// The cloth's set about the staff, in degrees of yaw: it streams back and out
// to the right, so it shows its face from the side and from behind.
export const bodyClothYaw = -40;
export const viewClothYaw = -10;

// Turns a staff built standing up (+y) onto that direction.
export const staffRotation = (along: V) => new pc.Quat().setFromDirections(pc.Vec3.UP, new pc.Vec3(along[0], along[1], along[2]));
