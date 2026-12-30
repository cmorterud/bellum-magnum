import * as pc from "playcanvas";
import { expect, it } from "vitest";
import { lookFor } from "../map-look";
import { mapCards } from "../maps/cards";
import { skyColor } from "../sky";
import { skyTurn } from "./sky-turn";

it("turns the painted sky with the sun", () => {
  const world = new pc.Quat().setFromEulerAngles(-3, 40, -9),
    painted = new pc.Vec3(0.2, 0.3, -0.9).normalize(),
    seen = world.transformVector(painted, new pc.Vec3());
  // As the engine's sky shader does: the eye's line times the inverse of the turn it was given.
  const m = new pc.Mat3().invertMat4(new pc.Mat4().setTRS(pc.Vec3.ZERO, skyTurn(world, new pc.Quat()), pc.Vec3.ONE)).data,
    v = [seen.x, seen.y, seen.z],
    looked = [0, 1, 2].map((c) => v[0] * m[c * 3] + v[1] * m[c * 3 + 1] + v[2] * m[c * 3 + 2]);
  expect(looked[0]).toBeCloseTo(painted.x, 4);
  expect(looked[1]).toBeCloseTo(painted.y, 4);
  expect(looked[2]).toBeCloseTo(painted.z, 4);
});

it("paints no sun where the print draws one, and the same sky elsewhere", () => {
  const look = lookFor(mapCards.find((m) => m.id === "zeppelin")!),
    sun = [0.5, 0.2, -0.84] as [number, number, number],
    away = [-0.5, 0.2, 0.84] as [number, number, number];
  // Six degrees over the sun, just outside the disc: it stands out against that only where it is painted.
  const over = [0.5, 0.3, -0.81] as [number, number, number],
    step = (core: number) => Math.abs(skyColor(look, sun, sun, core)[1] - skyColor(look, over, sun, core)[1]);
  expect(step(1)).toBeGreaterThan(0.12);
  expect(step(0)).toBeLessThan(step(1) * 0.7);
  expect(skyColor(look, away, sun, 0)).toEqual(skyColor(look, away, sun));
});
