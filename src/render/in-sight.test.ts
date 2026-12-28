import * as pc from "playcanvas";
import { expect, test } from "vitest";
import type { Renderer } from "../rendering";
import { inCone, sightRules, soldiersInSight } from "./in-sight";

test("the cone takes in every man of whom anything can show in the view", () => {
  const camera = new pc.Camera(new pc.NullGraphicsDevice());
  camera.aspectRatio = 16 / 9;
  camera.fov = 70;
  camera.nearClip = 0.08;
  camera.node = new pc.GraphNode();
  camera.node.setEulerAngles(-12, 50, 0);
  const frustum = new pc.Frustum(),
    data = camera.projectionMatrix.data,
    ahead = camera.node.forward,
    angle = Math.atan(Math.hypot(1 / data[0], 1 / data[5]));
  frustum.setFromMat4(new pc.Mat4().mul2(camera.projectionMatrix, camera.node.getWorldTransform().clone().invert()));
  let seen = 0,
    left = 0;
  for (let i = 0; i < 4000; i++) {
    const at = new pc.Vec3(Math.sin(i * 12.9) * 45, Math.sin(i * 4.1) * 8, Math.sin(i * 7.7) * 45),
      cone = inCone(at.x, at.y, at.z, sightRules.reach, ahead, angle);
    // Points all over the ball: the engine's own test of a ball lets some by that no point of it bears out.
    const shows = Array.from({ length: 40 }, (_, k) =>
      new pc.Vec3(Math.sin(k * 5.3 + i), Math.sin(k * 2.9), Math.sin(k * 9.1)).normalize().mulScalar(sightRules.reach).add(at),
    ).some((point) => frustum.containsPoint(point));
    if (shows) {
      seen++;
      expect(cone).toBe(true);
    } else if (!cone) left++;
  }
  expect(seen).toBeGreaterThan(400);
  // And most of the others are left out.
  expect(left / (4000 - seen)).toBeGreaterThan(0.7);
});

test("everyone is drawn while the warm-up has a camera of its own, and in reviews", () => {
  const camera = new pc.Entity(),
    behind = new pc.Entity(),
    before = new pc.Entity(),
    cameras = [{}];
  behind.setPosition(0, 0, 20);
  before.setPosition(0, 0, -20);
  const self = {
    app: { systems: { camera: { cameras } } },
    camera: Object.assign(camera, { camera: { projectionMatrix: new pc.Mat4().setPerspective(70, 16 / 9, 0.08, 1000) } }),
    patientInBattle: true,
    gathersShaders: false,
  };
  const sight = soldiersInSight(self as unknown as Renderer);
  expect(sight()!(before)).toBe(true);
  expect(sight()!(behind)).toBe(false);
  // Asked afresh each frame.
  camera.setEulerAngles(0, 180, 0);
  expect(sight()!(behind)).toBe(true);
  cameras.push({});
  expect(sight()).toBeUndefined();
  cameras.pop();
  self.patientInBattle = false;
  expect(sight()).toBeUndefined();
});
