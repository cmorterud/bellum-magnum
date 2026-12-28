import { expect, it } from "vitest";
import { concreteMesh } from "./poured-concrete";

it("pours a wall that stays inside its own box, closed all round, with grass only a finger proud", () => {
  for (const [w, h, d] of [
    [6, 2.4, 0.6],
    [0.5, 1.1, 3],
    [7, 0.5, 7],
  ]) {
    const m = concreteMesh(w, h, d, 9, { tint: "#64655c", raised: h < 1, turf: h < 1 ? "#565236" : undefined });
    expect(m.indices.length / 3).toBeLessThan(3500);
    const v = m.positions.length / 3;
    expect(m.normals.length).toBe(v * 3);
    expect(m.uvs.length).toBe(v * 2);
    expect(m.colors.length).toBe(v * 4);
    expect([...m.positions, ...m.colors, ...m.uvs].every(Number.isFinite)).toBe(true);
    for (let i = 0; i < v; i++) {
      expect(Math.abs(m.positions[i * 3])).toBeLessThanOrEqual(w / 2 + 0.02);
      expect(Math.abs(m.positions[i * 3 + 2])).toBeLessThanOrEqual(d / 2 + 0.02);
      expect(m.positions[i * 3 + 1]).toBeLessThanOrEqual(h + 1e-6);
      expect(m.positions[i * 3 + 1]).toBeGreaterThanOrEqual(-1e-6);
    }
    // Every triangle faces the way its normal says.
    let wrong = 0;
    for (let i = 0; i < m.indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => m.positions.slice(m.indices[i + k] * 3, m.indices[i + k] * 3 + 3)),
        n = m.normals.slice(m.indices[i] * 3, m.indices[i] * 3 + 3),
        p = b.map((q, k) => q - a[k]),
        q = c.map((r, k) => r - a[k]);
      if ((p[1] * q[2] - p[2] * q[1]) * n[0] + (p[2] * q[0] - p[0] * q[2]) * n[1] + (p[0] * q[1] - p[1] * q[0]) * n[2] < -1e-9) wrong++;
    }
    expect(wrong).toBe(0);
  }
});
