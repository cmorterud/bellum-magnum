import * as pc from "playcanvas";
import { afterEach, expect, it } from "vitest";
import { leaveOutPartUnder, installTooSmall, pixelsAcross, smallest } from "./too-small";

type Seen = pc.MeshInstance & { _isVisible(camera: pc.Camera): boolean };

const camera = (setup: Partial<pc.Camera>) =>
  ({
    projection: pc.PROJECTION_PERSPECTIVE,
    aspectRatio: 1,
    horizontalFov: false,
    rect: { x: 0, y: 0, z: 1, w: 1 },
    ...setup,
    _node: new pc.GraphNode(),
  }) as unknown as pc.Camera;
// Everything is in view here; only the size decides.
const proto = { _isVisible: () => true } as unknown as Seen;
const thing = (radius: number, away: number, more: object = {}) =>
  Object.assign(Object.create(proto), {
    aabb: new pc.BoundingBox(new pc.Vec3(0, 0, -away), new pc.Vec3(radius, 0, 0)),
    ...more,
  }) as Seen;
let undo = () => {};
afterEach(() => undo());

it("measures a ball in pixels, near and far, and in a shadow map", () => {
  const eye = camera({ fov: 90, aspectRatio: 2 });
  // At 101 m the middle of a 1 m ball's near side is 100 m off, where 200 m fill the picture.
  expect(pixelsAcross(eye, 0, 0, -101, 1, 1000)).toBeCloseTo(5);
  expect(pixelsAcross(eye, 0, 0, -0.5, 1, 1000)).toBe(Number.POSITIVE_INFINITY);
  const across = camera({ fov: 90, aspectRatio: 2, horizontalFov: true });
  expect(pixelsAcross(across, 0, 0, -101, 1, 1000)).toBeCloseTo(10);
  const sun = camera({ projection: pc.PROJECTION_ORTHOGRAPHIC, orthoHeight: 50 });
  expect(pixelsAcross(sun, 0, 0, -9999, 1, 1000)).toBeCloseTo(10);
});

it("leaves out what is too small to see, and nothing else", () => {
  undo = installTooSmall(() => 1000, proto);
  const eye = camera({ fov: 90, aspectRatio: 2 }),
    far = 500 / smallest;
  expect(thing(1, far * 0.9)._isVisible(eye)).toBe(true);
  expect(thing(1, far * 1.1)._isVisible(eye)).toBe(false);
  // Scaled away to nothing, right in front of him.
  expect(thing(0, 2)._isVisible(eye)).toBe(false);
  // A scope brings it back.
  expect(thing(1, far * 1.1)._isVisible(camera({ fov: 10, aspectRatio: 2 }))).toBe(true);
  // Lights, batches and skins are left to answer for themselves.
  for (const own of [{ transparent: true }, { isVisibleFunc: () => true }, { skinInstance: {} }])
    expect(thing(1, far * 1.1, own)._isVisible(eye)).toBe(true);
});

it("leaves out the small parts of a thing across the field, and draws them close by or through a scope", () => {
  const undo = installTooSmall(() => 1000),
    root = new pc.GraphNode(),
    part = { aabb: new pc.BoundingBox() } as unknown as pc.MeshInstance,
    at = (z: number, fov = 90) => {
      root.setPosition(0, 0, -z);
      const eye = {
        fov,
        projection: pc.PROJECTION_PERSPECTIVE,
        rect: { w: 1 },
        _node: new pc.GraphNode(),
        frustum: { containsAabb: () => true },
      };
      return part.isVisibleFunc!(eye as unknown as pc.Camera);
    };
  leaveOutPartUnder(part, root, 0.1, 3);
  expect([at(10), at(30), at(30, 20)]).toEqual([true, false, true]);
  undo();
});
