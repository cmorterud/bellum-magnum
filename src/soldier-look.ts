import type { Soldier } from "./sim-types";

export type RememberedPose = { x: number; y: number; z: number; yaw?: number; pitch?: number; hp?: number };

/**
 * A copy of a soldier facing part way from where it faced in the remembered
 * state toward where it faces now (blend 0 to 1), turning the short way
 * round. A soldier that was dead or moved more than 2 m (respawned) faces
 * its new way at once.
 */
export function blendLook(was: RememberedPose | undefined, p: Soldier, blend: number): Soldier {
  if (!was || was.yaw === undefined || was.pitch === undefined || !was.hp || Math.hypot(was.x - p.x, was.z - p.z) > 2) return p;
  const turn = Math.atan2(Math.sin(p.yaw - was.yaw), Math.cos(p.yaw - was.yaw));
  return { ...p, yaw: p.yaw - turn * (1 - blend), pitch: was.pitch + (p.pitch - was.pitch) * blend };
}
