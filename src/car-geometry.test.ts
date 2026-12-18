import { describe, expect, it } from "vitest";
import { carBodyGeometry, carGunGeometry, carSteeringWheelGeometry, carWheelGeometry, carWheelRadius, steeringGrips } from "./car-geometry";
import { sidecarRules } from "./sidecar";
import type { TankMeshData } from "./tank-geometry";

const parts: [string, TankMeshData][] = [
  ["blue body", carBodyGeometry("blue")],
  ["red body", carBodyGeometry("red")],
  ["left wheel", carWheelGeometry(-1)],
  ["right wheel", carWheelGeometry(1)],
  ["steering wheel", carSteeringWheelGeometry()],
  ["gun", carGunGeometry()],
];
const bounds = (data: TankMeshData) => {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < data.positions.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], data.positions[i]);
    hi[i % 3] = Math.max(hi[i % 3], data.positions[i]);
  }
  return { lo, hi };
};

describe("patrol car model", () => {
  it("builds every part as a clean merged mesh within 16-bit indices", () => {
    for (const [name, data] of parts) {
      const vertices = data.positions.length / 3;
      expect(vertices, name).toBeGreaterThan(100);
      expect(vertices, name).toBeLessThan(65536);
      expect(data.normals.length).toBe(data.positions.length);
      expect(data.colors.length).toBe(vertices * 4);
      expect(data.uvs.length).toBe(vertices * 2);
      expect(Math.max(...data.indices)).toBeLessThan(vertices);
      for (let i = 0; i < data.normals.length; i += 3)
        expect(Math.abs(Math.hypot(data.normals[i], data.normals[i + 1], data.normals[i + 2]) - 1), `${name} normal ${i / 3}`).toBeLessThan(
          1e-4,
        );
      expect(
        data.colors.every((c) => c >= 0 && c <= 1),
        name,
      ).toBe(true);
    }
  });

  it("winds each triangle to face the way its normals point", () => {
    for (const [name, data] of parts) {
      const p = data.positions,
        n = data.normals;
      let against = 0,
        total = 0;
      for (let t = 0; t < data.indices.length; t += 3) {
        const [a, b, c] = [data.indices[t], data.indices[t + 1], data.indices[t + 2]];
        const u = [0, 1, 2].map((k) => p[b * 3 + k] - p[a * 3 + k]),
          v = [0, 1, 2].map((k) => p[c * 3 + k] - p[a * 3 + k]);
        const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        if (Math.hypot(...f) < 1e-9) continue;
        const nn = [0, 1, 2].map((k) => n[a * 3 + k] + n[b * 3 + k] + n[c * 3 + k]);
        total++;
        if (f[0] * nn[0] + f[1] * nn[1] + f[2] * nn[2] < 0) against++;
      }
      expect(against / total, name).toBeLessThan(0.01);
    }
  });

  it("stands on its wheels inside the simulated outline", () => {
    const r = sidecarRules,
      body = bounds(carBodyGeometry("blue")),
      wheel = bounds(carWheelGeometry(1));
    // The tread blocks stand a few millimetres proud of the tyre.
    expect(Math.abs(wheel.lo[1] + carWheelRadius)).toBeLessThan(0.01);
    expect(Math.abs(wheel.hi[1] - carWheelRadius)).toBeLessThan(0.01);
    expect(body.lo[1]).toBeGreaterThan(0.2);
    // Forward is -z: radiator and crank inside the front, the spare just past the tail.
    expect(-body.lo[2]).toBeLessThan(r.front + 0.05);
    expect(body.hi[2]).toBeLessThan(r.back + 0.2);
    expect(Math.max(-body.lo[0], body.hi[0])).toBeLessThan(r.left + 0.1);
  });

  it("puts the driver's grips on the steering wheel's rim", () => {
    for (const g of steeringGrips) expect(Math.hypot(g[0], g[2])).toBeCloseTo(0.19, 1);
    expect(steeringGrips[0][0]).toBeLessThan(steeringGrips[1][0]);
  });
});
