import { expect, it } from "vitest";
import { assaultScreen, advanceAssaults } from "./assault";
import { WorldCollision } from "./collision-world";
import { firingPosition } from "./combat-rules";
import { Game } from "./simulation";
import { advanceTactics, squadRules } from "./squads";
import { tankChoice } from "./tank-hud";
import { advanceTanks, fieldsTanks } from "./tanks";
import { trenchMap, ypresMap } from "./ypres-map";
import { springOffensiveMap } from "./spring-offensive-map";

const battle = () =>
  new Game(new WorldCollision(ypresMap), false, 9000, 1, undefined, { map: ypresMap, tanks: true, ambientArtillery: false });

it("lays an attack wave's smoke across the front of its flag, without spending the side's strike", () => {
  const g = battle();
  const flag = g.sectors.find((s) => s.id === "C")!;
  const ready = g.artillery.readyAt.blue;
  g.assaults.screen = { team: "blue", objective: "C", target: { x: flag.x - assaultScreen.short, z: flag.z }, startedAt: 1, fired: 0 };
  const seen = new Set<number>();
  for (g.tick = 1; g.tick <= assaultScreen.spreadTicks; g.tick++) {
    advanceAssaults(g);
    for (const s of g.artillery.shells) seen.add(s.id);
  }
  expect(seen.size).toBe(assaultScreen.shells);
  expect(g.artillery.shells.every((s) => s.kind === "smoke" && s.team === "blue")).toBe(true);
  const z = g.artillery.shells.map((s) => s.z);
  expect(Math.max(...z) - Math.min(...z)).toBeGreaterThan(assaultScreen.width * 0.8);
  expect(g.artillery.missions).toHaveLength(0);
  expect(g.artillery.readyAt.blue).toBe(ready);
});

it("gives only the British attack at Ypres a tank, and both sides one in domination and on the Spring Offensive", () => {
  expect((["blue", "red"] as const).map((t) => fieldsTanks(ypresMap, t))).toEqual([true, false]);
  for (const map of [trenchMap, springOffensiveMap]) expect((["blue", "red"] as const).every((t) => fieldsTanks(map, t))).toBe(true);
  expect(tankChoice(ypresMap, true)).toContain("Mark IV");
  expect(tankChoice(ypresMap, true)).not.toContain("A7V");
  const g = battle();
  for (let i = 0; i < 5; i++) advanceTanks(g);
  expect(g.tanks.list.map((t) => t.team)).toEqual(["blue"]);
});

// Every soldier a bot, and no opening bombardment.
const fullBattle = () =>
  new Game(new WorldCollision(ypresMap), true, 9000, 1, undefined, {
    map: ypresMap,
    humanPlayerIds: [],
    ambientArtillery: false,
    zeroHour: false,
  });

// Past the front trench, with these flags open at once.
function openTogether(g: Game, ids: string[]) {
  const o = g.offensive!;
  o.phase = 2;
  o.phases[2] = ids.map((id) => g.sectors.findIndex((s) => s.id === id));
}

it("brings the German garrison back to the second line once the front trench is lost", () => {
  const g = fullBattle();
  // They fight for the crater first, out in front, and man the trench when Vampir is next.
  g.offensive!.phase = 1;
  const garrison = g.players.filter((p) => p.team === "red" && firingPosition(g, p));
  expect(garrison.length).toBeGreaterThan(20);
  // Potsdam is in the front trench too: they hold it until that has gone as well.
  g.offensive!.phase = 2;
  expect(garrison.some((p) => firingPosition(g, p))).toBe(true);
  g.offensive!.phase = 3;
  for (const p of garrison) expect(firingPosition(g, p)).toBeUndefined();
});

it("keeps screening the later flags with smoke, one then the other", () => {
  const g = fullBattle();
  openTogether(g, ["E", "F"]);
  const screened: string[] = [];
  for (g.tick = 1; g.tick <= assaultScreen.everySeconds * 30 * 2 + 60; g.tick++) {
    advanceAssaults(g);
    const s = g.assaults.screen;
    if (s && screened.at(-1) !== s.objective) screened.push(s.objective);
  }
  expect(screened.slice(0, 2).sort()).toEqual(["E", "F"]);
});

it("puts both sides' squads under command past the front trench, and sends the attack at every open flag", () => {
  const g = fullBattle();
  advanceTactics(g);
  expect(g.tactics!.squads.some((s) => s.commanded)).toBe(false);
  openTogether(g, ["E", "F"]);
  for (let i = 0; i <= squadRules.commandTicks; i++) {
    g.tick++;
    advanceTactics(g);
  }
  expect(g.tactics!.squads.every((s) => s.commanded)).toBe(true);
  const after = new Set(g.tactics!.squads.filter((s) => s.team === "blue" && s.objective >= 0).map((s) => g.sectors[s.objective].id));
  expect([...after].sort()).toEqual(["E", "F"]);
});
