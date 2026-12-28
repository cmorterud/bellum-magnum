import type * as pc from "playcanvas";
import type { Sight } from "../engine/render/shown-parts";
import type { Renderer } from "../rendering";

// On Mons 48 soldiers were near enough to be drawn in full, and the graphics chip
// worked out every vertex of all of them, though most stood behind the player or
// beside him: more than 500,000 triangles in the frames where Cody's M3 fell to
// 48 a second (2026-12-28).

export const sightRules = {
  /** Metres round the middle of a man that he, his weapon and his cloak keep to, lying down too. */
  reach: 2.6,
  /** The middle of a man above his feet. */
  middle: 0.9,
  /** Radians beyond the corners of the view, so that few come in at once as the player turns. */
  margin: 0.2,
};

/** Whether a ball round (x, y, z) reaches into the cone about `ahead` of this half angle, all from the eye. */
export function inCone(x: number, y: number, z: number, radius: number, ahead: { x: number; y: number; z: number }, halfAngle: number) {
  const depth = x * ahead.x + y * ahead.y + z * ahead.z,
    away = Math.sqrt(Math.max(0, x * x + y * y + z * z - depth * depth));
  // Within reach of the eye itself, or of the cone's side.
  return x * x + y * y + z * z <= radius * radius || away * Math.cos(halfAngle) - depth * Math.sin(halfAngle) <= radius;
}

/**
 * The soldiers the player's camera may see. Everyone while the warm-up draws from a camera of its
 * own, as it has to draw every batch for its shaders, and in render reviews.
 */
export const soldiersInSight = (self: Renderer): Sight => {
  const seen = new Map<pc.GraphNode, boolean>();
  let eye: pc.Vec3, ahead: pc.Vec3, halfAngle: number;
  const sees = (owner: pc.GraphNode) => {
    let is = seen.get(owner);
    if (is === undefined) {
      const at = owner.getPosition(),
        { reach, middle } = sightRules;
      seen.set(owner, (is = inCone(at.x - eye.x, at.y + middle - eye.y, at.z - eye.z, reach, ahead, halfAngle)));
    }
    return is;
  };
  return () => {
    const camera = self.camera?.camera;
    if (!camera || !self.patientInBattle || self.gathersShaders || self.app.systems.camera!.cameras.length > 1) return undefined;
    seen.clear();
    eye = self.camera.getPosition();
    ahead = self.camera.forward;
    const { data } = camera.projectionMatrix;
    halfAngle = Math.atan(Math.hypot(1 / data[0], 1 / data[5])) + sightRules.margin;
    return sees;
  };
};
