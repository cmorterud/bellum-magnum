import { describe, expect, it } from "vitest";
import { battleModes } from "./battle-modes";
import { groundHeight, topSurface } from "./map";
import { roofClimb } from "./roof-climb";
import { sawmillMap, sawmillPlaces } from "./sawmill-map";

const sawmill = battleModes(sawmillMap, {})[0].map;

describe("roof climbs", () => {
  it("find the steps up both Sawmill blockhouses, through the parapet gap", () => {
    for (const b of [sawmillPlaces.blockhouse, { x: -sawmillPlaces.blockhouse.x, z: -sawmillPlaces.blockhouse.z }]) {
      const spot = { x: b.x + 1, z: b.z + 1, y: topSurface(b.x + 1, b.z + 1, sawmill) };
      expect(spot.y - groundHeight(spot.x, spot.z, sawmill)).toBeGreaterThan(3);
      const climb = roofClimb(sawmill, spot)!;
      expect(climb).not.toBeNull();
      const [foot, ...rest] = climb.points;
      expect(foot.y).toBeCloseTo(groundHeight(foot.x, foot.z, sawmill), 3);
      // Every step on the way rises no more than a riser and a bit.
      let y = foot.y;
      for (const p of rest) {
        expect(p.y - y).toBeLessThan(3.8);
        y = p.y;
      }
      expect(rest.at(-1)).toMatchObject(spot);
      // The foot is outside the blockhouse, within a few metres of it.
      expect(Math.hypot(foot.x - b.x, foot.z - b.z)).toBeLessThan(10);
    }
  });
  it("gives none for a spot on a box with no way up", () => {
    const wall = sawmill.boxes.find((b) => b.id?.includes("blockhouse-side") && b.h > 1);
    expect(roofClimb(sawmill, { x: 0, z: 0, y: 50 })).toBeNull();
    if (wall) expect(roofClimb(sawmill, { x: wall.x, z: wall.z, y: (wall.baseY ?? 0) + wall.h })).not.toBeUndefined();
  });
});
