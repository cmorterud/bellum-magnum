import { expect, test } from "vitest";
import { battlefields, battleModes } from "./battlefields";
import { commandHive, commandRules, type Mission } from "./hive-command";
import { reportSighting } from "./hive-picture";
import { Game, TestCollision, botCommand, idle, type Team } from "./simulation";

// Verdun domination: seven flags along the battle's length, A-C nearest blue,
// D in the middle, E-G nearest red; 24 a side makes five squads.
const map = battleModes(battlefields.find((m) => m.id === "verdun")!).find((m) => m.id === "domination")!.map;
const battle = (options: object = {}) =>
  new Game(new TestCollision(map), true, 9000, 7, { brain: "hive", linkDelayTicks: 0 }, { map, teamSize: 24, humanPlayerIds: [], ambientArtillery: false, ...options });
const squadsOf = (g: Game, team: Team) => g.tactics!.squads.filter((s) => s.team === team && s.commanded);
// Blue holds its three, red its three, the middle is nobody's.
function front(g: Game) {
  g.sectors.forEach((s, i) => Object.assign(s, i < 3 ? { owner: "blue", control: 1 } : i > 3 ? { owner: "red", control: -1 } : { owner: null, control: 0 }, { contested: false }));
}
const plan = (g: Game, team: Team = "blue") => {
  expect(commandHive(g, team, squadsOf(g, team))).toBe(true);
  const board = g.picture!.sides[team]!.board!;
  const missions = Object.values(board.missions) as Mission[];
  const strength = (m: Mission) => squadsOf(g, team).find((s) => s.id === m.squad)!.members.length;
  const on = (kind: Mission["kind"], flag?: number) => missions.filter((m) => m.kind === kind && (flag === undefined || m.flag === flag));
  return { board, missions, strength, on, soldiers: (ms: Mission[]) => ms.reduce((n, m) => n + strength(m), 0) };
};
// Blue learns of `count` red soldiers standing at a flag.
function sighted(g: Game, flag: number, count: number, from = 0) {
  const blue = g.players.find((p) => p.team === "blue")!;
  g.players.filter((p) => p.team === "red").slice(from, from + count).forEach((q, k) => {
    q.x = g.sectors[flag].x + (k % 3) * 2; q.z = g.sectors[flag].z + Math.floor(k / 3) * 2;
    reportSighting(g, blue, q);
  });
}

test("one flag is the main effort and most of the side goes there together", () => {
  const g = battle();
  front(g);
  const { board, missions, on, soldiers } = plan(g);
  expect(missions).toHaveLength(squadsOf(g, "blue").length);
  // The empty middle flag is the cheapest thing to take.
  expect(board.main).toBe(3);
  const assault = on("assault");
  expect(new Set(assault.map((m) => m.flag))).toEqual(new Set([3]));
  expect(soldiers(assault)).toBeGreaterThanOrEqual(commandRules.minMass);
  // Nothing else gets more than a squad: enough to pin it, no more.
  for (const flag of [4, 5, 6]) expect(on("fix", flag).length).toBeLessThanOrEqual(1);
  // With five squads one is kept back, on a flag of its own.
  const reserve = on("reserve");
  expect(reserve).toHaveLength(1);
  expect(g.sectors[reserve[0].flag].owner).toBe("blue");
  expect(squadsOf(g, "blue").find((s) => s.id === reserve[0].squad)!.reserve).toBe(true);
  // Every squad's flag is its mission's.
  for (const s of squadsOf(g, "blue")) expect(s.objective).toBe(board.missions[s.id].flag);
});

test("a flag of its own with enemies believed near is held, with more for a bigger threat", () => {
  const few = battle();
  front(few);
  sighted(few, 1, 2);
  const a = plan(few);
  expect(a.on("hold", 1).length).toBeGreaterThanOrEqual(1);
  const many = battle();
  front(many);
  sighted(many, 1, 12);
  const b = plan(many);
  expect(b.soldiers(b.on("hold", 1))).toBeGreaterThan(a.soldiers(a.on("hold", 1)));
  // No threat, nobody tied down holding.
  const quiet = battle();
  front(quiet);
  expect(plan(quiet).on("hold")).toHaveLength(0);
});

test("the main effort is kept while it is fresh, changed when plainly worse, and replaced when it falls", () => {
  const g = battle();
  front(g);
  expect(plan(g).board.main).toBe(3);
  // The middle turns out to be full of enemies: for a while the side stays on it.
  sighted(g, 3, 12);
  g.tick += 60;
  expect(plan(g).board.main).toBe(3);
  // Past the commitment, with the sightings renewed, it looks elsewhere.
  g.tick += commandRules.commitTicks;
  sighted(g, 3, 12);
  const moved = plan(g).board;
  expect(moved.main).not.toBe(3);
  expect(moved.mainSince).toBe(g.tick);
  // That flag falls to blue: a new main effort at once.
  const was = moved.main;
  Object.assign(g.sectors[was], { owner: "blue", control: 1 });
  g.tick += 60;
  const next = plan(g).board;
  expect(next.main).not.toBe(was);
  expect(g.sectors[next.main].owner).not.toBe("blue");
});

test("a mission keeps the tick it was first given while it does not change", () => {
  const g = battle();
  front(g);
  const first = { ...plan(g).board.missions };
  g.tick += 60;
  const second = plan(g).board.missions;
  for (const id of Object.keys(first)) {
    expect(second[+id].flag).toBe(first[+id].flag);
    expect(second[+id].since).toBe(first[+id].since);
  }
});

test("in a battle the hive side plans on its board and the legacy side has none", () => {
  const g = battle({ sideBrain: { blue: "hive", red: "legacy" } });
  for (let i = 0; i < 300; i++) g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
  const board = g.picture!.sides.blue!.board!;
  expect(board.plannedAt).toBeGreaterThan(0);
  expect(Object.keys(board.missions)).toHaveLength(squadsOf(g, "blue").length);
  expect(g.picture!.sides.red).toBeUndefined();
  // The same battle twice plans the same.
  const again = battle({ sideBrain: { blue: "hive", red: "legacy" } });
  for (let i = 0; i < 300; i++) again.step(again.players[0].hp > 0 ? botCommand(again, again.players[0]) : idle());
  expect(again.picture!.sides.blue!.board).toEqual(board);
});

test("a side with nothing left to take leaves its garrison to the squads' own rule", () => {
  const g = battle();
  front(g);
  plan(g);
  // Every flag is blue's: nothing to attack, so no missions and no main effort.
  g.sectors.forEach((s) => Object.assign(s, { owner: "blue", control: 1, contested: false }));
  sighted(g, 2, 4);
  expect(commandHive(g, "blue", squadsOf(g, "blue"))).toBe(false);
  const board = g.picture!.sides.blue!.board!;
  expect(board.missions).toEqual({});
  expect(board.main).toBe(-1);
});

test("an attacker that must take every flag presses the far ones with what the main effort does not need", () => {
  const field = battleModes(battlefields.find((m) => m.id === "spring-offensive")!).find((m) => m.id === "default")!.map;
  const g = new Game(new TestCollision(field), true, 9000, 7, { brain: "hive", linkDelayTicks: 0 }, { map: field, teamSize: 64, humanPlayerIds: [], ambientArtillery: false });
  const team = g.offensive!.attacker;
  expect(commandHive(g, team, squadsOf(g, team))).toBe(true);
  const board = g.picture!.sides[team]!.board!;
  const missions = Object.values(board.missions) as Mission[];
  const open = g.offensive!.phases[g.offensive!.phase];
  expect(open.length).toBe(3);
  const on = (flag: number) => missions.filter((m) => m.flag === flag).length;
  // The main effort has the most, and no open flag is left to a single squad.
  for (const flag of open) {
    expect(on(flag)).toBeGreaterThanOrEqual(2);
    expect(on(board.main)).toBeGreaterThanOrEqual(on(flag));
  }
  expect(on(board.main)).toBeLessThan(missions.length * 0.7);
});

const attackOn = (id: string, size: number) => {
  const field = battleModes(battlefields.find((m) => m.id === id)!).find((m) => m.id === "default")!.map;
  const g = new Game(new TestCollision(field), true, 9000, 7, { brain: "hive", linkDelayTicks: 0 }, { map: field, teamSize: size, humanPlayerIds: [], ambientArtillery: false });
  const team: Team = g.offensive!.attacker === "blue" ? "red" : "blue";
  const held = g.offensive!.phases[g.offensive!.phase].filter((i) => g.sectors[i].owner === team);
  const look = () => {
    expect(commandHive(g, team, squadsOf(g, team))).toBe(true);
    const board = g.picture!.sides[team]!.board!;
    const missions = Object.values(board.missions) as Mission[];
    return { board, missions, on: (flag: number, kind?: Mission["kind"]) => missions.filter((m) => m.flag === flag && (!kind || m.kind === kind)).length };
  };
  // The defender learns of `count` attackers standing at a flag.
  const seen = (flag: number, count: number) => {
    const own = g.players.find((p) => p.team === team)!;
    g.players.filter((p) => p.team !== team).slice(0, count).forEach((q, k) => {
      q.x = g.sectors[flag].x + (k % 3) * 2; q.z = g.sectors[flag].z + Math.floor(k / 3) * 2;
      reportSighting(g, own, q);
    });
  };
  return { g, team, held, look, seen };
};

test("against an attack that must take every flag the defender masses on one keep and leaves outposts", () => {
  const { g, team, held, look, seen } = attackOn("spring-offensive", 64);
  expect(g.map.offensive!.breakIn).toBeFalsy();
  expect(held.length).toBeGreaterThan(1);
  const first = look();
  const from = g.map.spawn[g.offensive!.attacker];
  const far = (i: number) => Math.hypot(g.sectors[i].x - from.x, g.sectors[i].z - from.z);
  // The keep is the held flag farthest from where the attack starts.
  expect(first.board.main).toBe(held.reduce((a, b) => (far(b) > far(a) ? b : a)));
  expect(first.missions.every((m) => m.kind === "hold")).toBe(true);
  for (const flag of held) expect(first.on(flag)).toBe(flag === first.board.main ? first.missions.length - (held.length - 1) : 1);
  expect(first.on(first.board.main)).toBeGreaterThanOrEqual(commandRules.keepSquads);
  // Enemy seen at an outpost does not pull the keep away.
  const outpost = held.find((i) => i !== first.board.main)!;
  seen(outpost, 12);
  g.tick += commandRules.reserveCommitTicks + 1;
  const later = look();
  expect(later.board.main).toBe(first.board.main);
  expect(later.missions.map((m) => [m.squad, m.flag])).toEqual(first.missions.map((m) => [m.squad, m.flag]));
});

test("against a break-in the defender garrisons every flag and its reserve goes where the enemy is believed", () => {
  const { g, held, look, seen } = attackOn("verdun", 50);
  expect(g.map.offensive!.breakIn).toBe(true);
  expect(held.length).toBeGreaterThan(1);
  const first = look();
  const each = first.on(held[0], "hold");
  expect(each).toBeGreaterThanOrEqual(1);
  for (const flag of held) expect(first.on(flag, "hold")).toBe(each);
  const reserve = first.missions.filter((m) => m.kind === "reserve");
  expect(reserve.length).toBeGreaterThanOrEqual(1);
  expect(reserve.length).toBeLessThanOrEqual(Math.ceil(first.missions.length * (1 - commandRules.garrisonShare)) + held.length - 1);
  expect(reserve.every((m) => m.flag === first.board.main)).toBe(true);
  // The attack shows at another flag: the reserve stays put while its last
  // move is fresh, then goes there. The garrisons do not move.
  const other = held.find((i) => i !== first.board.main)!;
  seen(other, 12);
  g.tick += 30;
  expect(look().board.main).toBe(first.board.main);
  g.tick += commandRules.reserveCommitTicks;
  const moved = look();
  expect(moved.board.main).toBe(other);
  expect(moved.missions.filter((m) => m.kind === "reserve").map((m) => m.flag)).toEqual(reserve.map(() => other));
  for (const flag of held) expect(moved.on(flag, "hold")).toBe(each);
});

test("a flag stripped but not yet taken is still fought for, and the reserve goes to it at once", () => {
  const { g, held, look } = attackOn("verdun", 50);
  const first = look();
  const other = held.find((i) => i !== first.board.main)!;
  const each = first.on(other, "hold");
  Object.assign(g.sectors[other], { owner: null, control: 0 });
  g.tick += 30;
  const next = look();
  // Its garrison stays and the reserve comes, though its last move is fresh.
  expect(next.on(other, "hold")).toBe(each);
  expect(next.board.main).toBe(other);
  expect(next.missions.filter((m) => m.kind === "reserve").every((m) => m.flag === other)).toBe(true);
});

// The commander used to deal its attacking squads afresh every plan: the
// median mission lasted 20 s, less than the walk to the flag.
test("a squad sent against a flag stays on it while the order is fresh, however the squads have moved", () => {
  const g = battle();
  front(g);
  const first = plan(g).missions.filter((m) => m.kind === "assault" || m.kind === "fix");
  expect(new Set(first.map((m) => m.flag)).size).toBeGreaterThan(1);
  // Every squad is carried to the far end of the line: a fresh deal by
  // distance would hand the flags out differently.
  const squads = squadsOf(g, "blue");
  squads.forEach((s, k) => {
    const to = g.sectors[first[(k + 1) % first.length].flag];
    for (const id of s.members) { g.players[id].x = to.x; g.players[id].z = to.z; }
  });
  g.tick += 300;
  const again = plan(g).missions;
  for (const m of first) {
    const now = again.find((n) => n.squad === m.squad)!;
    expect(now.flag).toBe(m.flag);
    expect(now.on).toBe(m.on);
  }
  // Past stickTicks the squads are the commander's to deal again.
  g.tick += commandRules.stickTicks;
  const later = plan(g).missions;
  expect(later.some((m) => first.find((f) => f.squad === m.squad && f.flag !== m.flag))).toBe(true);
});
