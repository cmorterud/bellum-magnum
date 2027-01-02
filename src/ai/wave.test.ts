import { expect, test } from "vitest";
import { botCommand } from "../bot-brain";
import { WorldCollision } from "../collision-world";
import { dist } from "../map";
import { Game } from "../simulation";
import { verdunOffensiveMap } from "../verdun-map";
import { requestArtillery } from "../artillery";
import { commandHive } from "./commander";
import { followTicks, gunRules } from "./guns";
import { goingOver, planWave, waveFireMission, waveFlag, wavePlace, waveRules } from "./wave";

// Verdun's attack, 40 a side, with the whistle already gone.
function attack() {
  const g = new Game(
    new WorldCollision(verdunOffensiveMap),
    true,
    9000,
    7,
    { linkDelayTicks: 0 },
    { map: verdunOffensiveMap, humanPlayerIds: [], ambientArtillery: false, zeroHour: false },
  );
  const team = g.offensive!.attacker;
  const squads = g.tactics!.squads.filter((s) => s.team === team && s.commanded);
  const plan = () => {
    expect(commandHive(g, team, squads)).toBe(true);
    return g.picture!.sides[team]!.board!;
  };
  const men = g.players.filter((p) => p.team === team);
  return { g, team, squads, plan, men };
}
// Everyone who has a place in the line stands on it.
function lineUp(g: Game, ids: Iterable<number>) {
  for (const id of ids) Object.assign(g.players[id], wavePlace(g, g.players[id])!.at);
}

test("the men of an attack form one line short of the main effort's flag, each on his own place", () => {
  const { g, plan, men } = attack();
  const board = plan(),
    wave = board.waves!.forming!;
  expect(wave.flag).toBe(board.main);
  expect(wave.held.size).toBeGreaterThan(20);
  expect(new Set(wave.held.values()).size).toBe(wave.held.size);
  for (const k of wave.held.values()) expect(dist(wave.places[k], g.sectors[wave.flag])).toBeGreaterThan(waveRules.close * 2);
  // Machine gunners are left to cover the rest.
  for (const p of men) if (p.weapon === "machineGun") expect(wavePlace(g, p)).toBeNull();
  // Whatever flag his squad was given, a man in the line goes for the wave's.
  for (const id of wave.held.keys()) expect(waveFlag(g, g.players[id])).toBe(wave.flag);
});

test("nobody goes until enough stand on the line, then all go on one whistle", () => {
  const { g, team, plan } = attack();
  // The guns are busy: with them ready a line waits for its shells.
  g.artillery.readyAt[team] = Infinity;
  const ids = [...plan().waves!.forming!.held.keys()];
  lineUp(g, ids.slice(0, waveRules.few - 1));
  g.tick += waveRules.waitTicks * 2;
  expect(plan().waves!.sent).toBe(0);
  const p = g.players[ids[0]];
  expect(goingOver(g, p)).toBe(false);
  // On his place he keeps still and low.
  p.objective = plan().main;
  p.target = -1;
  p.nextThink = g.tick;
  expect(botCommand(g, p)).toMatchObject({ x: 0, z: 0, crouch: true });
  lineUp(g, ids);
  g.events.length = 0;
  expect(plan().waves!.sent).toBe(1);
  const whistle = g.events.find((e) => e.type === "wave")!;
  expect(whistle).toMatchObject({ team: p.team, men: expect.arrayContaining(ids) });
  expect(ids.every((id) => goingOver(g, g.players[id]))).toBe(true);
});

test("a few men go after a while rather than wait for a full line, and the run ends near the flag", () => {
  const { g, team, plan } = attack();
  // The guns are busy: with them ready a line waits for its shells.
  g.artillery.readyAt[team] = Infinity;
  const ids = [...plan().waves!.forming!.held.keys()];
  lineUp(g, ids.slice(0, waveRules.few));
  expect(plan().waves!.sent).toBe(0);
  g.tick += waveRules.waitTicks;
  const board = plan();
  expect(board.waves!.sent).toBe(1);
  const p = g.players[ids[0]],
    flag = g.sectors[waveFlag(g, p)!];
  expect(goingOver(g, p)).toBe(true);
  Object.assign(p, { x: flag.x + waveRules.close - 1, z: flag.z });
  expect(goingOver(g, p)).toBe(false);
  // Fallen, he is out of it and forms up with the next.
  p.hp = 0;
  plan();
  expect(board.waves!.gone.has(p.id)).toBe(false);
});

test("a line whose other men never come goes with those who did", () => {
  const { g, team, plan } = attack();
  g.artillery.readyAt[team] = Infinity;
  const wave = plan().waves!.forming!;
  wave.big = { smoked: new Set() };
  // One short of what a big push wants. The rest hold their places and never reach them.
  lineUp(g, [...wave.held.keys()].slice(0, waveRules.big.few - 1));
  plan();
  g.tick += waveRules.big.waitTicks + 1;
  expect(plan().waves!.sent).toBe(0);
  g.tick += waveRules.big.waitTicks;
  plan();
  g.tick += waveRules.prepTicks;
  expect(plan().waves!.sent).toBe(1);
});

test("only an attack whose plan asks for waves goes in them", () => {
  const { g, team, squads, plan } = attack();
  const board = plan();
  board.waves = undefined;
  planWave({ ...g, map: { ...g.map, offensive: undefined } } as never, team, board, board.main, squads);
  expect(board.waves).toBeUndefined();
});

test("every third wave is a big push: it waits for more men, and goes behind shells or smoke", () => {
  const { g, team, plan } = attack();
  plan();
  const side = g.picture!.sides[team]!.board!;
  side.waves!.forming = undefined;
  side.waves!.sent = waveRules.big.every - 1;
  const wave = plan().waves!.forming!;
  expect(wave.big).toBeDefined();
  const ids = [...wave.held.keys()];
  // Enough for an ordinary wave is not enough for this one.
  lineUp(g, ids.slice(0, Math.ceil(40 * waveRules.share) + 1));
  expect(plan().waves!.sent).toBe(waveRules.big.every - 1);
  lineUp(g, ids);
  g.artillery.readyAt[team] = g.tick + 60 * 30;
  plan();
  // The line is full: first the smoke has to spread.
  expect(wave.full).toBe(g.tick);
  expect(side.waves!.sent).toBe(waveRules.big.every - 1);
  g.tick += waveRules.big.smokeTicks;
  g.events.length = 0;
  plan();
  expect(side.waves!.sent).toBe(waveRules.big.every);
  const whistle = g.events.find((e) => e.type === "wave")!;
  expect(whistle).toMatchObject({ big: true });
  // One squad in three is on its way round by a ravine, and never in the line.
  expect((whistle as { men: number[] }).men.length).toBeGreaterThanOrEqual(20);
});

test("a full line has the guns called on the defenders in front of the flag, and goes in under the last shells", () => {
  const { g, team, plan } = attack();
  plan();
  const side = g.picture!.sides[team]!.board!,
    wave = side.waves!.forming!,
    flag = g.sectors[wave.flag];
  lineUp(g, [...wave.held.keys()]);
  g.tick = g.artillery.readyAt[team] + 10;
  plan();
  expect(side.waves!.sent).toBe(0);
  // Nobody on the line sees the flag, so after a moment the call is made off the map.
  g.tick += gunRules.sightedTicks;
  const caller = [...wave.held.keys()].map((id) => g.players[id]).find((p) => p.id % 10 === g.tick % 10)!;
  const call = waveFireMission(g, caller)!;
  expect(dist(call, flag)).toBeLessThan(gunRules.lineShort + gunRules.line);
  expect(wave.called).toBe(true);
  expect(requestArtillery(g, caller, call)).toBe(true);
  const shells = g.artillery.missions.at(-1)!;
  g.tick = shells.firstImpactAt - 30;
  plan();
  expect(side.waves!.sent).toBe(0);
  g.tick = shells.endsAt - followTicks(dist(wave.line, flag));
  plan();
  expect(side.waves!.sent).toBe(1);
});

test("in the quiet after a flag falls every open flag gets a line, and all go when it is over", () => {
  const { g, team, plan } = attack();
  g.artillery.readyAt[team] = Infinity;
  // Two flags of Verdun's second line stand open together.
  const o = g.offensive!;
  for (const i of o.phases[0]) g.sectors[i].owner = team;
  o.phase = o.phases.findIndex((p) => p.length > 1 && p.every((i) => g.sectors[i].owner !== team));
  if (o.phase < 0) throw Error("Verdun has no phase with two flags");
  const until = g.tick + 540;
  o.lull = { at: g.tick, until };
  const waves = plan().waves!;
  const lines = [waves.forming!, ...(waves.beside ?? [])];
  expect(new Set(lines.map((w) => w.flag))).toEqual(new Set(o.phases[o.phase]));
  // Each man stands in one of them.
  const all = lines.flatMap((w) => [...w.held.keys()]);
  expect(new Set(all).size).toBe(all.length);
  for (const w of lines) for (const id of w.held.keys()) expect(waveFlag(g, g.players[id])).toBe(w.flag);
  lineUp(g, all);
  // Full lines, and still nobody goes.
  g.tick = until - 30;
  expect(plan().waves!.sent).toBe(0);
  g.tick = until;
  expect(plan().waves!.sent).toBe(lines.length);
  expect(all.every((id) => goingOver(g, g.players[id]))).toBe(true);
});
