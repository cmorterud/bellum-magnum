// Where an aeroplane is and how she lies between the ticks she is flown at.
import * as pc from "playcanvas";
import type { V3 } from "../engine/vec";
import type { Plane } from "../missions/types";

const deg = 180 / Math.PI;
export interface Pose extends V3 {
  yaw: number;
  pitch: number;
  roll: number;
}
/** Where a machine is at `tick`, carried on from when it was last flown a step. */
export function poseAt(p: Plane, tick: number): Pose {
  // Co-op draws between copies two ticks apart, or more when one is late.
  const late = Math.max(-6, Math.min(6, tick - p.at));
  return {
    x: p.x + p.vx * late,
    y: p.y + p.vy * late,
    z: p.z + p.vz * late,
    yaw: p.yaw + p.turn * late,
    pitch: p.pitch + (p.nod ?? 0) * late,
    roll: p.roll + (p.lean ?? 0) * late,
  };
}
const axis = { x: new pc.Vec3(1, 0, 0), y: new pc.Vec3(0, 1, 0), z: new pc.Vec3(0, 0, 1) };
const q1 = new pc.Quat(),
  q2 = new pc.Quat();
export function attitude(p: { yaw: number; pitch: number; roll: number }, out = new pc.Quat()) {
  out.setFromAxisAngle(axis.y, -p.yaw * deg);
  out.mul(q1.setFromAxisAngle(axis.x, p.pitch * deg));
  return out.mul(q2.setFromAxisAngle(axis.z, -p.roll * deg));
}
