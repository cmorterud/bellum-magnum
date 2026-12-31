import { describe, expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { battleModes } from "./battle-modes";
import { WorldCollision } from "./collision-world";
import { blocked, dist, inWire } from "./map";
import { mapTraits } from "./map-traits";
import { Game } from "./simulation";
import { cutLine, lineCut, telephoneOf, telephoneRules } from "./telephones";
import { waterDepth } from "./weather";

const cases = battlefields.flatMap((field) => battleModes(field).map((mode) => [field.id, mode.id, mode.map] as const));
const battle = (map: (typeof cases)[number][2]) =>
  new Game(new WorldCollision(map), true, 9000, 5, { difficulty: "regular" }, { map, teamSize: 2 });

describe("telephones", () => {
  it.each(cases)("stand on clear ground for both sides wherever artillery is called: %s %s", (_, mode, map) => {
    const g = battle(map);
    if (!g.telephones.length) {
      expect(
        map.fort || map.hold || map.mission || map.sky || map.artillery === false || mapTraits(map).practice || !g.artillery.enabled,
      ).toBeTruthy();
      return;
    }
    for (const team of ["blue", "red"] as const) {
      const set = telephoneOf(g, team)!;
      expect(set, `${mode} ${team}`).toBeDefined();
    }
    for (const t of g.telephones) {
      expect(blocked(t.x, t.z, 0.4, g.map) || inWire(t.x, t.z, g.map), `${t.team} ${t.flag}`).toBe(false);
      expect(waterDepth(t, g.map, 1)).toBeLessThan(0.1);
      for (const post of g.aidPosts) expect(dist(post, t)).toBeGreaterThan(2);
    }
  });

  it("hold up that side's next strike when the line is cut, for one strike", () => {
    const g = battle(battlefields.find((m) => m.id === "verdun")!);
    g.tick = 500;
    g.artillery.readyAt.red = 200;
    const blue = g.artillery.readyAt.blue;
    cutLine(g, "red");
    expect(g.artillery.readyAt.red).toBe(500 + telephoneRules.late);
    expect(g.artillery.readyAt.blue).toBe(blue);
    expect(lineCut(g, "red")).toBe(true);
    expect(lineCut(g, "blue")).toBe(false);
    g.tick += telephoneRules.mended;
    expect(lineCut(g, "red")).toBe(false);
  });
});
