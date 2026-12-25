import { describe, expect, it } from "vitest";
import { emplacementRules } from "./emplacements";
import { moveLay, windTo } from "./mortar-lay";
import { mortarRules } from "./mortar-stats";

describe("laying the mortar on its map", () => {
  const gun = { baseYaw: 1.2 };

  it("moves the mark over the ground, with the tube's own way up", () => {
    expect(moveLay(gun, { yaw: 1.2, range: 60 }, 0, 20)).toEqual({ yaw: 1.2, range: 80 });
    const right = moveLay(gun, { yaw: 1.2, range: 60 }, 60, 0);
    expect(right.yaw).toBeCloseTo(1.2 + Math.PI / 4, 5);
    expect(right.range).toBeCloseTo(60 * Math.SQRT2, 5);
  });

  it("keeps within the tube's arc and reach", () => {
    const from = { yaw: 1.2, range: 60 };
    expect(moveLay(gun, from, 0, 500).range).toBe(mortarRules.maxRange);
    expect(moveLay(gun, from, 0, -500)).toMatchObject({ range: mortarRules.minRange });
    expect(moveLay(gun, from, -500, 0).yaw).toBeCloseTo(1.2 - emplacementRules.traverse, 5);
  });

  it("winds the card to the mark and stops there, even with orders a fifth of a second late", () => {
    for (const late of [0, 6]) {
      let range = 40,
        most = 0;
      const orders = Array(late).fill(0);
      for (let i = 0; i < 240; i++) {
        orders.push(windTo(range, 100));
        range += (orders.shift()! * mortarRules.rangeRate) / 30;
        most = Math.max(most, range);
      }
      expect(Math.abs(range - 100)).toBeLessThan(0.6);
      expect(most).toBeLessThan(101.5);
    }
  });
});
