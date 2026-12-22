import { describe, expect, test } from "vitest";
import { WorldCollision } from "./collision-world";
import { idle, type Command } from "./command";
import { testYard, type MapDefinition } from "./map";
import { sectionRules } from "./section";
import { readVeterans, survivors } from "./section-veterans";
import { Game } from "./simulation";
import { isRollName, soldierName } from "./soldier-names";

function field(teamSize = 10) {
  const map: MapDefinition = { ...testYard, id: "railhead", boxes: [] };
  const g = new Game(new WorldCollision(map), true, 100000, 5, undefined, { map, teamSize, ambientArtillery: false, zeroHour: false });
  const p = g.players[0];
  g.players.forEach((q, i) =>
    Object.assign(q, { x: q.team === p.team ? -24 + (i % 4) * 1.6 : 34, z: q.team === p.team ? (i % 5) * 1.6 : 40, y: 0 }),
  );
  for (const q of g.players) if (q.team !== p.team) Object.assign(q, { hp: 0, respawnAt: Infinity });
  return { g, p };
}
const run = (g: Game, ticks: number, c: Partial<Command> = {}) => {
  for (let i = 0; i < ticks; i++) g.step({ ...idle(), yaw: Math.PI / 2, ...c });
};
const names = (g: Game) => g.sections[0].men.map((m) => soldierName(g.players[m.id], g.map));
const old = [
  { name: "W. Müller", stripes: 3, battles: 4 },
  { name: "T. Wilson", stripes: 1, battles: 1 },
];

describe("men who carry over", () => {
  test("fall in with their names, stripes and battles, and go on again if they live", () => {
    const { g } = field();
    run(g, 40, { x: 1, veterans: old });
    expect(names(g).slice(0, 2)).toEqual(["W. Müller", "T. Wilson"]);
    expect(g.sections[0].men.slice(0, 2)).toMatchObject([
      { stripes: 3, battles: 4 },
      { stripes: 1, battles: 1 },
    ]);
    expect(g.sections[0].reserve).toBeUndefined();
    // Nobody else on his side goes by the same name.
    const side = g.players.filter((q) => q.team === "blue").map((q) => soldierName(q, g.map));
    expect(new Set(side).size).toBe(side.length);
    // His next stripe comes in its own time, not all over again.
    run(g, sectionRules.stripeTicks, { x: 0 });
    expect(g.sections[0].men[1].stripes).toBe(2);
    const next = survivors(g, 0)!;
    expect(next).toHaveLength(5);
    expect(next[0]).toEqual({ name: "W. Müller", stripes: 3, battles: 5 });
    expect(readVeterans(JSON.parse(JSON.stringify(next)))).toEqual(next);
  });
  test("a dead man's name goes with him, and one there was no room for takes his place", () => {
    const { g } = field(6);
    const four = [...old, { name: "J. Taylor", stripes: 0, battles: 2 }, { name: "H. Evans", stripes: 2, battles: 2 }];
    run(g, 40, { x: 1, veterans: four });
    expect(names(g)).toEqual(["W. Müller", "T. Wilson", "J. Taylor"]);
    expect(survivors(g, 0)!.map((v) => v.name)).toEqual(["W. Müller", "T. Wilson", "J. Taylor", "H. Evans"]);
    const dead = g.players[g.sections[0].men[0].id];
    g.damage(dead, 1000, 1, "red", { kind: "bullet", weapon: "test" });
    expect(soldierName(dead, g.map)).toBe("W. Müller");
    run(g, sectionRules.replaceTicks + 60);
    expect(names(g)).toContain("H. Evans");
    expect(survivors(g, 0)!.map((v) => v.name)).not.toContain("W. Müller");
    expect(dead.hp).toBeGreaterThan(0);
    expect(soldierName(dead, g.map)).not.toBe("W. Müller");
  });
  test("sent again, or after the section has formed, they are heard once", () => {
    const { g } = field();
    run(g, 40, { x: 1 });
    run(g, 2, { veterans: old });
    expect(names(g)).toEqual(expect.arrayContaining(["W. Müller", "T. Wilson"]));
    const before = names(g);
    run(g, 5, { veterans: [{ name: "J. Taylor", stripes: 3, battles: 9 }] });
    expect(names(g)).toEqual(before);
  });
  test("only names on the armies' rolls are taken", () => {
    expect(isRollName("Mehmed oğlu Ali")).toBe(true);
    expect(readVeterans(old)).toEqual(old);
    for (const bad of [
      "x",
      [{ ...old[0], name: "<b>rude</b>" }],
      [{ ...old[0], stripes: 9 }],
      [{ ...old[0], battles: -1 }],
      [old[0], old[0]],
      Array(6).fill(old[0]),
    ])
      expect(readVeterans(bad)).toBeUndefined();
  });
});
