import * as pc from "playcanvas";
import { expect, it } from "vitest";
import { aidPostShape } from "../aid-post-shape";
import { aidPostsShape } from "./aid-posts";

it("draws every post where the engine would turn and stand it", () => {
  const one = aidPostShape(),
    places = [
      { x: 12, y: 1.5, z: -40 },
      { x: -31, y: -0.5, z: 7 },
    ],
    all = aidPostsShape(places, one),
    each = one.positions.length / 3;
  expect(all.colors).toHaveLength(each * 8);
  expect(Math.max(...all.indices)).toBe(each * 2 - 1);
  for (const [n, p] of places.entries()) {
    const node = new pc.GraphNode();
    node.setPosition(p.x, p.y, p.z);
    node.setEulerAngles(0, ((p.x * 37 + p.z * 17) % 60) - 30, 0);
    for (let v = 0; v < each; v += 7) {
      const read = (from: ArrayLike<number>, i: number) => new pc.Vec3(from[i * 3], from[i * 3 + 1], from[i * 3 + 2]);
      const at = node.getWorldTransform().transformPoint(read(one.positions, v)),
        facing = node.getWorldTransform().transformVector(read(one.normals, v));
      expect(read(all.positions, n * each + v).distance(at)).toBeLessThan(1e-4);
      expect(read(all.normals, n * each + v).distance(facing)).toBeLessThan(1e-4);
    }
  }
});
