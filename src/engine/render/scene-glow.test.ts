import * as pc from "playcanvas";
import { expect, it } from "vitest";
import { type GlowLight, SceneGlow, sceneGlow, sceneGlowGLSL } from "./scene-glow";
import { temporalAaSource } from "./temporal-aa";

const light = (x: number, r = 2): GlowLight => ({ x, y: 1, z: -20, reach: 30, r, g: 1, b: 0.5, air: 0.05 });
function scene() {
  const values = new Map<string, number | Float32Array>(),
    device = { scope: { resolve: (name: string) => ({ setValue: (v: number | Float32Array) => values.set(name, v) }) } },
    glow = new SceneGlow(device as unknown as pc.GraphicsDevice),
    camera = {
      viewMatrix: new pc.Mat4().setTRS(new pc.Vec3(4, 2, 6), new pc.Quat().setFromEulerAngles(10, 35, 0), pc.Vec3.ONE).invert(),
      projectionMatrix: new pc.Mat4().setPerspective(60, 16 / 9, 0.1, 500),
    };
  return { values, glow, camera };
}

it("tells the shader where the lights stand as the camera sees them", () => {
  const { values, glow, camera } = scene();
  glow.set([light(3)]);
  glow.aim(camera);
  const at = values.get("bmGlowAt[0]") as Float32Array,
    view = values.get("bmGlowView") as Float32Array,
    seen = camera.viewMatrix.transformPoint(new pc.Vec3(3, 1, -20));
  expect(values.get("bmGlowCount")).toBe(1);
  expect(at[0]).toBeCloseTo(seen.x, 4);
  expect(at[1]).toBeCloseTo(seen.y, 4);
  expect(at[2]).toBeCloseTo(seen.z, 4);
  expect(at[3]).toBe(30);
  expect(view[1]).toBeCloseTo(Math.tan(Math.PI / 6), 4);
  expect(view[0]).toBeCloseTo((Math.tan(Math.PI / 6) * 16) / 9, 4);
});

it("starts the picture afresh only when a light goes up, and costs nothing with none", () => {
  const { values, glow, camera } = scene(),
    rise = (lights: GlowLight[]) => {
      glow.set(lights);
      glow.aim(camera);
      return [values.get("bmGlowCount"), values.get("bmGlowRise")];
    };
  expect(rise([])).toEqual([0, 0]);
  expect(rise([light(0)])).toEqual([1, 1]);
  expect(rise([light(0, 1.5)])).toEqual([1, 0]);
  expect(rise([light(0, 1.4), light(5)])).toEqual([2, 1]);
  expect(rise([])).toEqual([0, 0]);
  expect(rise([light(0)])).toEqual([1, 1]);
  expect(rise(Array.from({ length: 9 }, (_, i) => light(i)))[0]).toBe(sceneGlow.most);
  expect(sceneGlowGLSL).toContain("if (bmGlowCount < 0.5) return;");
  // The pass that smooths edges lays it on, and that pass runs on Medium and High.
  expect(temporalAaSource()).toContain(sceneGlowGLSL);
});
