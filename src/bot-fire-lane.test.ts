import { describe, expect, it } from "vitest";
import { clearLane, comradeInLine } from "./bot-fire-lane";
import { idle } from "./command";
import { testYard } from "./map";
import { Game } from "./simulation";

const open = () => {
  const g = new Game({ ray: () => 1, move: (p) => ({ x: p.x, z: p.z }) }, true, 1800, 12345, undefined, {
    map: { ...testYard, boxes: [] },
    teamSize: 2,
    assaults: false,
    humanPlayerIds: [],
    ambientArtillery: false,
  });
  const [p, mate] = g.players.filter((q) => q.team === "blue"),
    [foe, other] = g.players.filter((q) => q.team === "red");
  Object.assign(p, { x: 0, y: 0, z: 0 });
  Object.assign(mate, { x: 0, y: 0, z: -5 });
  Object.assign(foe, { x: 0, y: 0, z: -20 });
  Object.assign(other, { x: 30, y: 0, z: 30 });
  return { g, p, mate, at: { x: foe.x, y: 1.2, z: foe.z } };
};

describe("a comrade in the line of fire", () => {
  it("is seen when he stands between, and not beside the line, behind the bot or past the enemy", () => {
    const { g, p, mate, at } = open();
    expect(comradeInLine(g, p, at)).toBe(mate);
    for (const place of [
      { x: 1.5, z: -5 },
      { x: 0, z: 4 },
      { x: 0, z: -26 },
    ]) {
      Object.assign(mate, place);
      expect(comradeInLine(g, p, at)).toBeUndefined();
    }
  });

  it("does not count when he has fallen", () => {
    const { g, p, mate, at } = open();
    mate.hp = 0;
    expect(comradeInLine(g, p, at)).toBeUndefined();
  });

  it("makes the bot hold his fire and step across the line, or only hold it at a post he keeps", () => {
    const { g, p, mate, at } = open();
    const c = { ...idle(), fire: true };
    clearLane(g, p, c, at, mate, false);
    expect(c.fire).toBe(false);
    expect(Math.abs(c.x)).toBeGreaterThan(0.5);
    expect(Math.abs(c.z)).toBeLessThan(0.01);
    const kept = { ...idle(), fire: true };
    clearLane(g, p, kept, at, mate, true);
    expect(kept).toMatchObject({ fire: false, x: 0, z: 0 });
  });
});
