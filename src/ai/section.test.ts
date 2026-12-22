import { expect, test } from "vitest";
import { battlefields } from "../battlefields";
import { battleModes } from "../battle-modes";
import { commandHive } from "./commander";
import { flankPoint, flankUnderWay, sectionRules, squadDrill } from "./section";
import { reportSighting } from "./picture";
import { Game } from "../simulation";
import { WorldCollision } from "../collision-world";
import type { Team } from "../sim-types";

// Verdun domination, 24 a side (five squads): blue holds A-C, red E-G, and
// blue believes red soldiers stand on the middle flag D.
const map = battleModes(battlefields.find((m) => m.id === "verdun")!).find((m) => m.id === "domination")!.map;
function battle() {
  const g = new Game(
    new WorldCollision(map),
    true,
    9000,
    7,
    { linkDelayTicks: 0 },
    { map, teamSize: 24, humanPlayerIds: [], ambientArtillery: false },
  );
  g.sectors.forEach((s, i) =>
    Object.assign(s, i < 3 ? { owner: "blue", control: 1 } : { owner: "red", control: -1 }, { contested: false }),
  );
  const blue = g.players.find((p) => p.team === "blue")!;
  g.players
    .filter((p) => p.team === "red")
    .slice(0, 6)
    .forEach((q, k) => {
      q.x = g.sectors[3].x + (k % 3) * 2;
      q.z = g.sectors[3].z + Math.floor(k / 3) * 2;
      reportSighting(g, blue, q);
    });
  return g;
}
const squadsOf = (g: Game, team: Team) => g.tactics!.squads.filter((s) => s.team === team && s.commanded);
// Stands a squad 50 m short of flag D on blue's side of it.
function stand(g: Game, squad: number) {
  const s = squadsOf(g, "blue")[squad],
    d = g.sectors[3];
  s.members.forEach((id, k) => {
    g.players[id].x = d.x - 50;
    g.players[id].z = d.z + k;
  });
  return s;
}

test("a squad sent against a defended flag names a flank party and a point to the side of the flag", () => {
  const g = battle();
  for (let k = 0; k < squadsOf(g, "blue").length; k++) stand(g, k);
  expect(commandHive(g, "blue", squadsOf(g, "blue"))).toBe(true);
  const drilled = squadsOf(g, "blue").filter((s) => squadDrill(s));
  expect(drilled.length).toBeGreaterThan(0);
  for (const s of drilled) {
    const drill = squadDrill(s)!,
      flag = g.sectors[drill.flag];
    // About two in five go round, never the whole squad.
    expect(drill.party.size).toBeGreaterThan(0);
    expect(drill.party.size).toBeLessThan(s.members.length / 2 + 1);
    // The squads came from the west, so the point lies north or south of the flag.
    expect(Math.abs(drill.side.z - flag.z)).toBeGreaterThan(sectionRules.offset * 0.8);
    expect(Math.abs(drill.side.x - flag.x)).toBeLessThan(sectionRules.offset * 0.5);
    for (const id of s.members) {
      const p = g.players[id];
      p.objective = drill.flag;
      expect(!!flankPoint(g, p, s)).toBe(drill.party.has(id));
    }
  }
});

test("the order outlasts new plans, and a flanker that reaches the point turns on the flag", () => {
  const g = battle();
  for (let k = 0; k < squadsOf(g, "blue").length; k++) stand(g, k);
  commandHive(g, "blue", squadsOf(g, "blue"));
  const s = squadsOf(g, "blue").find((q) => squadDrill(q))!;
  const drill = squadDrill(s)!;
  // The squad moves on and the side plans again: same order, same point.
  for (const id of s.members) g.players[id].x += 15;
  g.tick += 300;
  commandHive(g, "blue", squadsOf(g, "blue"));
  expect(squadDrill(s)).toBe(drill);
  expect(flankUnderWay(g, s, drill.flag)).toBe(true);
  for (const id of drill.party) {
    const p = g.players[id];
    p.objective = drill.flag;
    p.x = drill.side.x + 2;
    p.z = drill.side.z;
    expect(flankPoint(g, p, s)).toBeNull();
  }
  expect(flankUnderWay(g, s, drill.flag)).toBe(false);
  // The flag falls: the drill is over.
  Object.assign(g.sectors[drill.flag], { owner: "blue", control: 1 });
  commandHive(g, "blue", squadsOf(g, "blue"));
  expect(squadDrill(s)).toBeUndefined();
});

test("a flag nobody is believed to hold is simply walked onto", () => {
  const g = new Game(
    new WorldCollision(map),
    true,
    9000,
    7,
    { linkDelayTicks: 0 },
    { map, teamSize: 24, humanPlayerIds: [], ambientArtillery: false },
  );
  g.sectors.forEach((s, i) =>
    Object.assign(s, i < 3 ? { owner: "blue", control: 1 } : { owner: "red", control: -1 }, { contested: false }),
  );
  commandHive(g, "blue", squadsOf(g, "blue"));
  expect(squadsOf(g, "blue").some((s) => squadDrill(s))).toBe(false);
});
