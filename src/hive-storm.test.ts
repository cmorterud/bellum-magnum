import { expect, test } from "vitest";
import { battlefields, battleModes } from "./battlefields";
import { commandHive } from "./hive-command";
import { reportSighting } from "./hive-picture";
import { stormPoint, stormRules, storming } from "./hive-storm";
import { dist } from "./map";
import { Game, TestCollision, type Team } from "./simulation";

// Nimy (Village) attack and defend: the attacker holds every flag of the
// first phase but one, which the defence keeps with six men believed on it.
function keepFight() {
  const field = battleModes(battlefields.find((m) => m.id === "village")!).find((m) => m.id === "default")!.map;
  const g = new Game(new TestCollision(field), true, 9000, 7, { brain: "hive", linkDelayTicks: 0 }, { map: field, teamSize: 50, humanPlayerIds: [], ambientArtillery: false });
  const team: Team = g.offensive!.attacker;
  const open = g.offensive!.phases[g.offensive!.phase];
  const keep = open[open.length - 1];
  for (const i of open) Object.assign(g.sectors[i], i === keep ? { owner: team === "blue" ? "red" : "blue", control: team === "blue" ? -1 : 1 } : { owner: team, control: team === "blue" ? 1 : -1 }, { contested: false });
  const own = g.players.find((p) => p.team === team)!;
  g.players.filter((p) => p.team !== team).slice(0, 6).forEach((q, k) => {
    q.x = g.sectors[keep].x + (k % 3) * 2; q.z = g.sectors[keep].z + Math.floor(k / 3) * 2;
    reportSighting(g, own, q);
  });
  const squads = () => g.tactics!.squads.filter((s) => s.team === team && s.commanded);
  const plan = () => { expect(commandHive(g, team, squads())).toBe(true); return g.picture!.sides[team]!.board!; };
  return { g, team, keep, squads, plan };
}

test("an attack down to a phase's last flag gathers on three sides of it, then prepares, then goes in together", () => {
  const { g, keep, squads, plan } = keepFight();
  const board = plan();
  const storm = board.storm!;
  expect(storm.flag).toBe(keep);
  expect(storm.stage).toBe("gather");
  const flag = g.sectors[keep];
  // Three forming-up points beyond the shells' reach, well apart round the keep.
  expect(storm.points).toHaveLength(3);
  for (const pt of storm.points) expect(dist(pt, flag)).toBeGreaterThan(stormRules.gatherAt - 6);
  expect(dist(storm.points[0], storm.points[2])).toBeGreaterThan(stormRules.gatherAt);
  // Every storming squad has a group, and every group has a squad.
  const groups = Object.values(storm.groups);
  expect(new Set(groups).size).toBe(3);
  // A soldier of a storming squad walks to his group's point; once there he waits.
  const s = squads().find((x) => storm.groups[x.id] !== undefined)!;
  const p = g.players[s.members[0]];
  p.objective = keep;
  const point = storm.points[storm.groups[s.id]];
  expect(stormPoint(g, p, s)).toEqual({ at: point, there: false });
  // Everyone arrives: after the shortest gathering the storm prepares, and
  // with no fire mission it goes once the smoke has had its time.
  for (const x of squads()) if (storm.groups[x.id] !== undefined)
    for (const id of x.members) { const q = g.players[id]; const at = storm.points[storm.groups[x.id]]; q.x = at.x; q.z = at.z; q.objective = keep; }
  expect(stormPoint(g, p, s)!.there).toBe(true);
  g.tick += stormRules.minGatherTicks;
  expect(plan().storm!.stage).toBe("prepare");
  expect(storming(g, p, s)).toBe(false);
  g.tick += stormRules.prepTicks;
  expect(plan().storm!.stage).toBe("go");
  expect(storming(g, p, s)).toBe(true);
  expect(stormPoint(g, p, s)).toBeNull();
  // Fresh while it goes: not gathered again before goTicks.
  g.tick += stormRules.goTicks / 2;
  expect(plan().storm!.attempt).toBe(1);
});

test("no storm while more than one flag of the phase stands, nor against an empty keep", () => {
  const { g, team, keep, plan } = keepFight();
  const open = g.offensive!.phases[g.offensive!.phase];
  const other = open.find((i) => i !== keep)!;
  Object.assign(g.sectors[other], { owner: team === "blue" ? "red" : "blue" });
  expect(plan().storm).toBeUndefined();
  Object.assign(g.sectors[other], { owner: team });
  g.picture!.sides[team]!.beliefs.clear();
  expect(plan().storm).toBeUndefined();
});

test("with only the keep left, a threatened flag already taken keeps one squad and the rest storm", () => {
  const { g, team, keep, plan } = keepFight();
  const open = g.offensive!.phases[g.offensive!.phase];
  const held = open.find((i) => i !== keep)!;
  // Eight more defenders believed round a flag the attack holds.
  const own = g.players.find((p) => p.team === team)!;
  g.players.filter((p) => p.team !== team).slice(6, 14).forEach((q, k) => {
    q.x = g.sectors[held].x + (k % 3) * 2; q.z = g.sectors[held].z + Math.floor(k / 3) * 2;
    reportSighting(g, own, q);
  });
  const missions = Object.values(plan().missions);
  expect(missions.filter((m) => m.kind === "hold" && m.flag === held)).toHaveLength(1);
  expect(missions.filter((m) => m.kind === "assault" && m.flag === keep).length).toBeGreaterThan(missions.length / 2);
});
