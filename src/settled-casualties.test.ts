import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { droppedKitBoxes, droppedKitFor, settledPieces, settledRules } from "./settled-casualties";

test("a settled body lies face down along its spine, legs trailing, so the held rifle is under it", () => {
  // The ragdoll's spine points along +x (its capsule +y turned to +x), lying on its back.
  const along = new pc.Quat().setFromEulerAngles(0, 0, -90);
  const pieces = settledPieces(
    { position: new pc.Vec3(0, 0.2, 0), rotation: along },
    { position: new pc.Vec3(0.3, 0.2, 0), rotation: along },
    0.05,
  );
  const spine = pieces.torso.transformVector(new pc.Vec3(0, 1, 0)),
    chest = pieces.torso.transformVector(new pc.Vec3(0, 0, -1));
  expect(spine.x).toBeCloseTo(1);
  expect(chest.y).toBeCloseTo(-1);
  expect(pieces.torso.getTranslation().y).toBeCloseTo(0.18);
  for (const leg of [pieces.left, pieces.right]) {
    // Each leg hangs down its -y: that now trails back along -x.
    expect(leg.transformVector(new pc.Vec3(0, -1, 0)).x).toBeLessThan(-0.9);
    expect([...leg.data].every(Number.isFinite)).toBe(true);
  }
  expect(Math.sign(pieces.left.getTranslation().z)).toBe(-Math.sign(pieces.right.getTranslation().z));
  // A body with its spine straight up still gets a sane orientation.
  const upright = settledPieces(
    { position: new pc.Vec3(), rotation: new pc.Quat() },
    { position: new pc.Vec3(), rotation: new pc.Quat() },
    0,
  );
  expect([...upright.torso.data].every(Number.isFinite)).toBe(true);
});

test("some bodies leave their helmet beside them; a body that can't settle always does", () => {
  let left = 0;
  for (let seed = 0; seed < 1000; seed++) {
    const kit = droppedKitFor(seed, { x: 0, y: 0, z: 0 }, "#4e5d53");
    if (!kit) continue;
    left++;
    const reach = Math.hypot(kit.x, kit.z);
    expect(reach).toBeGreaterThanOrEqual(0.5);
    expect(reach).toBeLessThanOrEqual(1);
  }
  expect(left / 1000).toBeCloseTo(settledRules.kitShare, 1);
  expect(droppedKitFor(3, { x: 0, y: 0, z: 0 }, "#4e5d53", true)).not.toBeNull();
  const boxes = droppedKitBoxes([{ kind: "helmet", x: 1, y: 0, z: 2, yaw: 0, tint: "#4e5d53" }], () => 0.5);
  expect(boxes).toHaveLength(2);
  expect(boxes.every((b) => b.y >= 0.5 && b.y < 0.6)).toBe(true);
});
