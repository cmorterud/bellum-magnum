import { describe, expect, it } from "vitest";
import { zeppelinMap } from "./zeppelin-map";
import { coplanarInsets, faceInset, hullFills, underZeppelinSkin } from "./zeppelin-light";

const extent = (id: string) => {
  const b = zeppelinMap.boxes.find((q) => q.id === id)!,
    y = b.baseY ?? 0;
  return [
    { x: b.x - b.w / 2, y, z: b.z - b.d / 2 },
    { x: b.x + b.w / 2, y: y + b.h, z: b.z + b.d / 2 },
  ] as const;
};

describe("Zeppelin interior light", () => {
  it("leaves the sun out under the skin and in the open air on the top walk and engine cars", () => {
    for (const id of [
      "zep-keel-aft-0",
      "zep-gallery-aft",
      "zep-hatch-1-bay-floor-0",
      "zep-hull-14",
      "zep-bay-tower-wall-2",
      "zep-bow-gallery-aft",
    ])
      expect(underZeppelinSkin(...extent(id)), id).toBe(true);
    for (const id of [
      "zep-deck-0",
      "zep-car-floor-0",
      "zep-car-0-roof",
      "zep-gangway-0",
      "zep-vent-0",
      "zep-gun-shield-0",
      "zep-bow-deck-0",
    ])
      expect(underZeppelinSkin(...extent(id)), id).toBe(false);
  });

  it("hangs every unseen fill inside the hull", () => {
    const fills = hullFills();
    expect(fills.length).toBeGreaterThan(8);
    for (const f of fills) expect(underZeppelinSkin(f, f)).toBe(true);
  });

  // Floors used to share their plane with the hull fill under them, and
  // shimmered between planking and linen as the view moved.
  it("draws no two boxes' faces in one plane where they overlap", () => {
    const insets = coplanarInsets(zeppelinMap.boxes);
    const drawn = zeppelinMap.boxes.map((b) => {
      const y = b.baseY ?? 0,
        i = insets.get(b.id!) ?? [0, 0, 0, 0, 0, 0];
      return {
        id: b.id!,
        lo: [b.x - b.w / 2 + i[1], y + i[3], b.z - b.d / 2 + i[5]],
        hi: [b.x + b.w / 2 - i[0], y + b.h - i[2], b.z + b.d / 2 - i[4]],
      };
    });
    const shared: string[] = [];
    for (let i = 0; i < drawn.length; i++)
      for (let j = i + 1; j < drawn.length; j++) {
        const a = drawn[i],
          b = drawn[j];
        for (let axis = 0; axis < 3; axis++) {
          const others = [0, 1, 2].filter((k) => k !== axis);
          if (others.some((k) => Math.min(a.hi[k], b.hi[k]) - Math.max(a.lo[k], b.lo[k]) <= 0.02)) continue;
          if (Math.abs(a.hi[axis] - b.hi[axis]) < 1e-4 || Math.abs(a.lo[axis] - b.lo[axis]) < 1e-4) shared.push(`${a.id} ${b.id} ${axis}`);
        }
      }
    expect(shared).toEqual([]);
    // The floor keeps its top; the linen fill under it gives way.
    expect(insets.get("zep-gallery-aft")?.[2] ?? 0).toBe(0);
    const [low, high] = extent("zep-gallery-aft");
    const under = zeppelinMap.boxes.filter(
      (b) =>
        b.id!.startsWith("zep-hull-") &&
        Math.abs(b.baseY! + b.h - high.y) < 1e-6 &&
        Math.min(b.x + b.w / 2, high.x) - Math.max(b.x - b.w / 2, low.x) > 0.1 &&
        Math.min(b.z + b.d / 2, high.z) - Math.max(b.z - b.d / 2, low.z) > 0.1,
    );
    expect(under.length).toBeGreaterThan(0);
    for (const b of under) expect(insets.get(b.id!)?.[2], b.id).toBeGreaterThanOrEqual(faceInset);
    for (const row of insets.values()) for (const v of row) expect(v).toBeLessThanOrEqual(4 * faceInset);
  });
});
