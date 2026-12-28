import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { PuffSheet } from "./puff-sheet";

test("puffs face the camera as planes of their own did, the far one laid first", () => {
  const device = new pc.NullGraphicsDevice(),
    add = pc.Entity.prototype.addComponent,
    given: pc.MeshInstance[] = [];
  pc.Entity.prototype.addComponent = ((_: string, data: { meshInstances: pc.MeshInstance[] }) => {
    given.push(...data.meshInstances);
    return null as never;
  }) as unknown as typeof add;
  try {
    const camera = new pc.Entity(),
      sheet = new PuffSheet(device, new pc.Entity(), "smoke", new pc.StandardMaterial(), 3);
    camera.setPosition(4, 2, 9);
    camera.setEulerAngles(-12, 35, 3);
    const placed = [
      { x: 1, y: 0.5, z: 2, roll: 7, wide: 3, high: 2 },
      { x: -2, y: 1, z: -3, roll: -20, wide: 1, high: 4 },
      { x: 0, y: 0, z: 0, roll: 0, wide: 2, high: 2 },
    ];
    placed.forEach((p, i) => {
      Object.assign(sheet.puffs[i], p);
    });
    sheet.face(camera);
    const corners: number[] = [],
      { positions, indices } = new pc.PlaneGeometry({ widthSegments: 1, lengthSegments: 1 }),
      flat = positions!,
      triangles: number[] = [];
    // Four corners each, so that every puff is whole.
    expect(flat).toHaveLength(12);
    given[0].mesh!.getIndices(triangles);
    expect(triangles).toEqual([0, 4, 8].flatMap((first) => Array.from(indices!, (i) => i + first)));
    given[0].mesh!.getPositions(corners);
    // Seen from the camera: farthest, middle, nearest.
    for (const [at, p] of [placed[1], placed[2], placed[0]].entries()) {
      const one = new pc.Entity();
      one.setPosition(p.x, p.y, p.z);
      one.setRotation(camera.getRotation());
      one.rotateLocal(90, 0, 0);
      one.rotateLocal(0, p.roll, 0);
      one.setLocalScale(p.wide, 1, p.high);
      for (let v = 0; v < 4; v++) {
        const corner = one.getWorldTransform().transformPoint(new pc.Vec3(flat[v * 3], flat[v * 3 + 1], flat[v * 3 + 2]));
        for (const [k, n] of [corner.x, corner.y, corner.z].entries()) expect(corners[(at * 4 + v) * 3 + k]).toBeCloseTo(n, 4);
      }
    }
    // Its bounds hold every corner, so it is not left out of view too soon.
    for (let i = 0; i < corners.length; i += 3)
      expect(given[0].aabb.containsPoint(new pc.Vec3(corners[i], corners[i + 1], corners[i + 2]))).toBe(true);
  } finally {
    pc.Entity.prototype.addComponent = add;
  }
});
