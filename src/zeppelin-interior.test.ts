import { describe, expect, it } from "vitest";
import { backdropBoxMesh } from "./backdrop";
import { zeppelinInterior, cellWalls } from "./zeppelin-interior";
import { zeppelinMap } from "./zeppelin-map";

describe("inside the Zeppelin's hull", () => {
  const { boxes, curved } = zeppelinInterior();
  it("is the stern half turned about the bomb bay, like the decks", () => {
    expect(boxes.length % 2).toBe(0);
    const half = boxes.length / 2;
    for (let i = 0; i < half; i++) {
      expect(boxes[i + half].x).toBeCloseTo(-boxes[i].x, 6);
      expect(boxes[i + half].z).toBeCloseTo(-boxes[i].z, 6);
    }
    expect(cellWalls().length).toBeGreaterThan(30);
  });
  it("is made of valid triangles", () => {
    const struts = backdropBoxMesh(boxes);
    for (const m of [struts, curved]) {
      expect(m.indices.length % 3).toBe(0);
      expect(Array.from(m.indices).reduce((most, i) => Math.max(most, i), 0)).toBeLessThan(m.positions.length / 3);
      expect(Array.from(m.positions).every(Number.isFinite)).toBe(true);
    }
    expect(curved.colors.length / 4).toBe(curved.positions.length / 3);
  });
  it("keeps clear of where a soldier stands on every walkway", () => {
    const struts = backdropBoxMesh(boxes),
      // By the half metre along her, so that each point is held against its neighbours only.
      near = new Map<number, number[][]>();
    for (const m of [struts.positions, curved.positions])
      for (let i = 0; i < m.length; i += 3) {
        const slice = Math.floor(m[i] * 2);
        if (!near.has(slice)) near.set(slice, []);
        near.get(slice)!.push([m[i], m[i + 1], m[i + 2]]);
      }
    for (const n of zeppelinMap.navigationPoints!) {
      const y = n.y ?? 0;
      for (const [x, py, z] of [-1, 0, 1].flatMap((k) => near.get(Math.floor(n.x * 2) + k) ?? []))
        if (Math.abs(x - n.x) < 0.3 && Math.abs(z - n.z) < 0.3 && py > y + 0.1 && py < y + 1.9)
          throw Error(`interior point (${x.toFixed(2)}, ${py.toFixed(2)}, ${z.toFixed(2)}) in the way at nav point (${n.x}, ${y}, ${n.z})`);
    }
  });
});
