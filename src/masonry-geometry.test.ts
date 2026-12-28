import { expect, it } from "vitest";
import * as masonry from "./masonry-geometry";

const box = { id: "w", x: 3, z: -2, w: 4, h: 1.2, d: 0.4, kind: "masonry" as const };
it("keeps drawn walls, sandbags and rocks within reach of their collision boxes", () => {
  const meshes = [
    ...masonry.wallMeshes(box, 1.2, { surface: "brick", tint: "#a5796a" }),
    masonry.sandbagMesh(box, 1.2),
    masonry.rockMesh(box, 1.2, "#a2967f", false),
  ];
  for (const m of meshes) {
    expect(m.positions.length).toBeGreaterThan(0);
    expect(Math.max(...m.indices)).toBeLessThan(m.positions.length / 3);
    for (let i = 0; i < m.positions.length; i += 3) {
      // Fallen brick lies further out, but only underfoot.
      const out = m.positions[i + 1] < 0.45 ? 1.4 : 0.35;
      expect(Math.abs(m.positions[i])).toBeLessThan(box.w / 2 + 0.35);
      expect(Math.abs(m.positions[i + 2])).toBeLessThan(box.d / 2 + out);
      expect(m.positions[i + 1]).toBeLessThan(box.h + 0.35);
    }
  }
});
it("leaves no fallen brick at the foot of a piece carried on others, where it would hang in the air", () => {
  const spread = (b: Parameters<typeof masonry.wallMeshes>[0]) => {
    const [m] = masonry.wallMeshes(b, 1.2, { surface: "stone", tint: "#ddd6c4" });
    return Math.max(...m.positions.filter((_, i) => i % 3 === 2).map(Math.abs));
  };
  expect(spread(box)).toBeGreaterThan(box.d / 2 + 0.4);
  expect(spread({ ...box, baseY: 8.6, supports: ["below"] })).toBeLessThan(box.d / 2 + 0.35);
});
