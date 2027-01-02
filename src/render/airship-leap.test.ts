import { describe, expect, it } from "vitest";
import { bombHatches, loadingStair } from "../zeppelin-hatch";
import { undersideLevel } from "../zeppelin-underside";
import { bombAt, hungBombs, leap, leapLook } from "./airship-leap";

describe("the Zeppelin's bombs, drawn", () => {
  it("hang clear of a man's head until the lever is through, and are all gone a while after", () => {
    for (const b of hungBombs) {
      expect(bombAt(b, 0)).toMatchObject({ x: b.x, y: b.y, z: b.z });
      expect(b.y).toBeGreaterThan(2.6);
      expect(bombAt(b, leapLook.gone + 3)).toBeUndefined();
    }
  });
  it("go through a hatch or the open doors, never the floor, and not before the hatch is open", () => {
    for (const b of hungBombs)
      for (let t = 0; t < 4; t += 0.02) {
        const at = bombAt(b, t);
        if (!at || at.y > 0.3) continue;
        expect(t).toBeGreaterThan(leapLook.hatch);
        if (at.y < -0.3) break;
        const hole = bombHatches.some((h) => at.x > h.x0 && at.x < h.x1 && at.z > h.z0 && at.z < h.z1),
          doors = Math.abs(at.x) < 1.4 && Math.abs(at.z) > 1.7 && Math.abs(at.z) < 3.4;
        expect(hole || doors, `${at.x} ${at.z}`).toBe(true);
      }
  });
  it("are past the catwalk before anybody can come down the stairs", () => {
    const [, down] = leapLook.stair;
    // A man needs longer than this from the head of the stair to its foot.
    for (const b of hungBombs) expect(bombAt(b, down + 1)?.y ?? -Infinity).toBeLessThan(undersideLevel);
    expect(loadingStair.head - loadingStair.foot).toBeGreaterThan(7);
  });
  it("leave her higher for good, with her nose level again", () => {
    expect(leap(undefined)).toEqual({ pitch: 0, lift: 0 });
    let last = 0;
    for (let t = 0; t < 12; t += 0.1) {
      const { lift } = leap(t);
      expect(lift).toBeGreaterThanOrEqual(last);
      last = lift;
    }
    expect(last).toBe(leapLook.rises);
    expect(leap(60).pitch).toBeCloseTo(0);
    expect(leap(leapLook.seconds / 2).pitch).toBeLessThan(-5);
  });
});
