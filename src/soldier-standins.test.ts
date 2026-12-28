import { expect, it } from "vitest";
import * as pc from "playcanvas";
import { advanceGait, type BakePart, SoldierStandIns, standInDue, standInRules } from "./soldier-standins";

it("switches to a stand-in past 40 m and back inside 36 m, never through a scope", () => {
  expect(standInRules.enter).toBe(40);
  expect(standInDue(39, false, false)).toBe(false);
  expect(standInDue(41, false, false)).toBe(true);
  // Between the two distances a soldier keeps what it was drawn as.
  expect(standInDue(38, true, false)).toBe(true);
  expect(standInDue(38, false, false)).toBe(false);
  expect(standInDue(35, true, false)).toBe(false);
  expect(standInDue(120, false, true)).toBe(false);
  expect(standInDue(120, true, true)).toBe(false);
});
it("swings the legs a full cycle per stride, harder at a run, still when standing", () => {
  const gait = { phase: 0, x: 0, z: 0, crouch: 0, amplitude: 0 };
  let peak = 0;
  // Two seconds at 5 m/s: ten metres, about six strides.
  for (let i = 1; i <= 60; i++) peak = Math.max(peak, Math.abs(advanceGait(gait, (i * 5) / 30, 0, false, 1 / 30)));
  expect(gait.amplitude).toBeGreaterThan(0.95);
  expect(peak).toBeGreaterThan(standInRules.swing * 0.9);
  expect(peak).toBeLessThanOrEqual(standInRules.swing);
  for (let i = 0; i < 60; i++) advanceGait(gait, 10, 0, true, 1 / 30);
  expect(gait.amplitude).toBeLessThan(0.02);
  expect(gait.crouch).toBeGreaterThan(0.98);
  // A respawn across the map is not a stride.
  const phase = gait.phase;
  advanceGait(gait, 80, 40, true, 1 / 30);
  expect(gait.phase).toBe(phase);
});
it("moves the switch with the setting, keeping the margin, and Infinity keeps every soldier whole", () => {
  expect(standInDue(13, false, false, 12)).toBe(true);
  expect(standInDue(11, true, false, 12)).toBe(true);
  expect(standInDue(10.5, true, false, 12)).toBe(false);
  expect(standInDue(1e6, false, false, Infinity)).toBe(false);
});

it("draws only the men in view, the far ones with fewer triangles, and all of them for the warm-up", () => {
  const device = new pc.NullGraphicsDevice(),
    scene = new pc.Scene(device);
  scene.layers = new pc.LayerComposition();
  const layer = new pc.Layer({ id: pc.LAYERID_WORLD });
  scene.layers.pushOpaque(layer);
  const men = new SoldierStandIns({ graphicsDevice: device, scene } as unknown as pc.AppBase, new pc.StandardMaterial()),
    ball = (piece: BakePart["piece"]): BakePart => ({
      mesh: pc.Mesh.fromGeometry(device, new pc.SphereGeometry({ radius: 0.1, latitudeBands: 40, longitudeBands: 40 })),
      world: new pc.Mat4(),
      tint: new pc.Color(1, 1, 1),
      atlased: true,
      tile: (u, v) => [u, v],
      piece,
    }),
    here = new pc.Mat4();
  men.bake("kit", { root: here, body: here, left: here, right: here }, [ball("torso")], 0.9);
  // At the origin, looking down -z.
  const camera = {
    getPosition: () => new pc.Vec3(),
    camera: { fov: 70, projectionMatrix: new pc.Mat4().setPerspective(70, 1, 0.1, 500), viewMatrix: new pc.Mat4() },
  } as unknown as pc.Entity;
  const drawn = () =>
    layer.meshInstances
      .filter((mi) => mi.visible)
      .map((mi) => [mi.instancingCount, mi.mesh!.primitive[0].count])
      .sort((a, b) => a[1] - b[1]);
  men.begin();
  for (const z of [-10, -60, -70, 50]) men.add("kit", 0, 0, z, 0, 0, 0, 0);
  men.send(camera);
  expect(men.drawn()).toBe(4);
  const [far, near] = drawn();
  expect([far[0], near[0]]).toEqual([2, 1]);
  expect(far[1]).toBeLessThan(near[1] * 0.8);
  // Drawn again without a new list, as in a paused battle: the same men.
  men.send(camera, true);
  expect(drawn().map(([count]) => count)).toEqual([3, 1]);
  men.destroy();
  expect(layer.meshInstances).toHaveLength(0);
});
