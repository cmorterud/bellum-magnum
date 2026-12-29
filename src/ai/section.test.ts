import { expect, test } from "vitest";
import { battlefields } from "../battlefields";
import { battleModes } from "../battle-modes";
import { commandHive, type Mission } from "./commander";
import { coveredRules, flankPoint, flankUnderWay, flankWaits, goingRound, leadSection, sectionRules, squadDrill } from "./section";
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
    expect(Math.abs(drill.way[0].z - flag.z)).toBeGreaterThan(sectionRules.offset * 0.8);
    expect(Math.abs(drill.way[0].x - flag.x)).toBeLessThan(sectionRules.offset * 0.5);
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
    p.x = drill.way[0].x + 2;
    p.z = drill.way[0].z;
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

test("the share of attacking squads the plan names goes round by the covered way, past the flag and back to it, together", () => {
  const spring = battlefields.find((m) => m.id === "spring-offensive")!;
  const g = new Game(new WorldCollision(spring), true, 9000, 7, undefined, {
    map: spring,
    teamSize: 40,
    humanPlayerIds: [],
    ambientArtillery: false,
  });
  const squads = squadsOf(g, "red"),
    index = g.sectors.findIndex((s) => s.id === "D"),
    flag = g.sectors[index],
    centre = { x: 60, z: -55 };
  const sent = squads.filter((s) => {
    leadSection(g, s, { kind: "assault", flag: index } as Mission, centre);
    return squadDrill(s)?.kind === "coveredWay";
  });
  expect(sent).toEqual(squads.filter((s) => s.id % spring.offensive!.goRound! === 0));
  const way = squadDrill(sent[0])!.way;
  // In at the near end, out beyond the flag.
  expect(way[0].x).toBeCloseTo(centre.x, 0);
  expect(way.at(-1)!.x).toBeLessThan(flag.x - 10);
  // He takes the points in turn, then turns on the flag.
  const p = g.players[sent[0].members[0]];
  p.objective = index;
  for (const at of way) {
    expect(flankPoint(g, p, sent[0])).toEqual(at);
    Object.assign(p, at);
  }
  // Alone at the end of it, he waits for the others, though not for ever.
  expect(flankPoint(g, p, sent[0])).toEqual(way.at(-1));
  expect(flankWaits(p, sent[0])).toBe(true);
  g.tick += coveredRules.gatherTicks - 1;
  expect(flankPoint(g, p, sent[0])).toEqual(way.at(-1));
  g.tick++;
  expect(flankPoint(g, p, sent[0])).toBeNull();
  expect(flankWaits(p, sent[0])).toBe(false);
  // Then he runs for the flag, past men farther off, until he is on it or the rush is spent.
  expect(goingRound(g, p, sent[0])).toBe(true);
  Object.assign(p, { x: flag.x, z: flag.z });
  expect(goingRound(g, p, sent[0])).toBe(false);
  Object.assign(p, way.at(-1));
  g.tick += coveredRules.rushTicks;
  expect(goingRound(g, p, sent[0])).toBe(false);
  // With the squad up beside him, they go at once.
  for (const id of sent[1].members) Object.assign(g.players[id], way.at(-1), { objective: index });
  expect(flankPoint(g, g.players[sent[1].members[0]], sent[1])).toBeNull();
  // One who fell sets out along the way again.
  p.hp = 0;
  leadSection(g, sent[0], { kind: "assault", flag: index } as Mission, centre);
  Object.assign(p, centre, { hp: 100 });
  expect(flankPoint(g, p, sent[0])).not.toBeNull();
  // The defence never does.
  const home = squadsOf(g, "blue")[0];
  leadSection(g, home, { kind: "assault", flag: index } as Mission, centre);
  expect(squadDrill(home)?.kind).not.toBe("coveredWay");
});
