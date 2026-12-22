import { describe, expect, it } from "vitest";
import { dressingShare, fieldDressing } from "./field-dressing";
import { groundHeight } from "./map";
import { runtimeMap } from "./destruction";
import { villageRoad } from "./ground-surface";
import { springOffensiveMap } from "./spring-offensive-map";
import { trenchMap } from "./trench-map";
import { verdunMap } from "./verdun-map";
import { villageMap } from "./village-map";

describe("field dressing", () => {
  for (const source of [villageMap, springOffensiveMap, verdunMap])
    it(`stands on ${source.id}'s ground, off its roads, and changes nothing it touches`, () => {
      const map = runtimeMap(source),
        before = JSON.stringify([map.boxes, map.destruction]),
        plan = fieldDressing(map, 1);
      expect(plan.pieces.length + plan.plants.length).toBeGreaterThan(40);
      for (const p of plan.pieces) {
        if (p.kit !== "lamp") expect(villageRoad(map, p.x, p.z)).toBeLessThan(0.35);
        if (Math.abs(p.x) < map.width / 2 - 8 && Math.abs(p.z) < map.depth / 2 - 8)
          expect(Math.abs(p.y - groundHeight(p.x, p.z, map))).toBeLessThan(0.6);
      }
      expect(fieldDressing(map, 1)).toEqual(plan);
      expect(JSON.stringify([map.boxes, map.destruction])).toBe(before);
    }, 30000);

  it("thins loose pieces on lower graphics levels but keeps the poles", () => {
    const map = runtimeMap(villageMap),
      at = (q: keyof typeof dressingShare) => fieldDressing(map, dressingShare[q]),
      low = at("low"),
      medium = at("medium"),
      high = at("high");
    expect(low.plants.length).toBeLessThan(medium.plants.length);
    expect(medium.plants.length).toBeLessThan(high.plants.length);
    const poles = (plan: typeof low) => plan.pieces.filter((p) => p.kit === "pole").length;
    expect(poles(low)).toBe(poles(high));
    expect(poles(low)).toBeGreaterThan(0);
  }, 30000);

  it("leaves maps without a countryside alone", () => {
    expect(fieldDressing(runtimeMap(trenchMap), 1).pieces).toEqual([]);
  });
});
