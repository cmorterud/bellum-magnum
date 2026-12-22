// The special waves of Hold the Line: what each battlefield gets, and that it
// comes when it should and goes when the wave does.
import { expect, test, vi } from "vitest";
import { battlefields } from "./battlefields";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { holdMap } from "./hold-line";
import { duskAt, twistsOf, waveRules } from "./hold-waves";
import { armoured } from "./iron-rules";
import { withLayoutPatch } from "./map-layout-patch";
import { sightLimit } from "./night";
import { Game } from "./simulation";

vi.setConfig({ testTimeout: 60000 });

const field = (id: string) => holdMap(withLayoutPatch(battlefields.find((m) => m.id === id)!));
function atWave(wave: number, id = "spring-offensive") {
  const map = field(id);
  const g = new Game(new WorldCollision(map), true, 100000, 5, undefined, { map, humanPlayerIds: [0], humanTeam: "blue", wounds: false });
  g.stepPlayers(new Map());
  Object.assign(g.hold!, { wave, until: g.tick + 1 });
  return g;
}
const play = (g: Game, ticks: number) => {
  const seen = new Set<string>();
  for (let i = 0; i < ticks; i++) {
    g.stepPlayers(new Map([[0, idle()]]));
    for (const e of g.events) seen.add(e.type);
  }
  return seen;
};

test("every battlefield has ten waves it can put on", () => {
  for (const map of battlefields.filter((m) => m.offensive).map((m) => holdMap(m))) {
    const waves = Array.from({ length: map.hold!.waves }, (_, i) => twistsOf(map, i + 1));
    expect(waves[0]).toEqual([]);
    expect(waves.at(-1)).toEqual(["iron"]);
    expect(waves.slice(2).every((w) => w.length > 0)).toBe(true);
    expect(waves.flat()).toContain("night");
    if (map.gas === false) expect(waves.flat()).not.toContain("gas");
    if (map.era === 1914) expect(waves.flat()).not.toContain("tank");
  }
  expect(twistsOf(field("spring-offensive"), 7)).toEqual(["tank"]);
});

test("a night wave is dark while it lasts, under the defence's own flares", () => {
  const g = atWave(5);
  expect(g.map.night).toBeUndefined();
  expect(play(g, 150).has("flare")).toBe(true);
  expect(g.map.night).toEqual({ sight: waveRules.nightSight });
  expect(duskAt(g, g.tick)).toBe(1);
  const lit = g.flares.flares[0];
  expect(sightLimit(g, { ...g.players[12], x: lit.x, z: lit.z })).toBeGreaterThan(waveRules.nightSight);
  Object.assign(g.hold!, { wave: 6, phase: "build", since: g.tick, until: g.tick + 1200 });
  play(g, 2);
  expect(g.map.night).toBeUndefined();
  // Dawn takes a while; dusk comes before the wave does.
  expect(duskAt(g, g.tick)).toBeGreaterThan(0.9);
  expect(duskAt(g, g.tick + waveRules.dawnTicks)).toBe(0);
  g.hold!.wave = 5;
  expect(duskAt(g, g.hold!.until - 30)).toBeGreaterThan(0.9);
});

test("gas falls on the line", () => {
  expect(play(atWave(3), 90).has("gasStrike")).toBe(true);
});

test("the guns fall on the line", () => {
  expect(play(atWave(6), 90).has("artilleryImpact")).toBe(true);
});

test("storm troops come with weapons for close work", () => {
  const g = atWave(4);
  play(g, 60);
  expect(g.players.filter((p) => p.weapon === "smg").length).toBeGreaterThan(5);
});

test("iron troopers lead the last wave", () => {
  const g = atWave(10);
  play(g, 60);
  // The first two, and every twelfth of the twenty-four there is room for.
  expect(g.players.filter(armoured)).toHaveLength(4);
});

test("a tank comes with its wave, and is left burning when the wave is beaten", () => {
  const g = atWave(7);
  play(g, 90);
  expect(g.tanks.list.map((t) => t.team)).toEqual([g.offensive!.attacker]);
  // None of its own accord, and none for the defence.
  Object.assign(g.hold!, { phase: "build", since: g.tick, until: g.tick + 1200 });
  play(g, 3);
  expect(g.tanks.list[0].state).toBe("wreck");
});
