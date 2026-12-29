import { expect, it } from "vitest";
import { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { BatteryPlan, batteryGuns } from "./artillery-battery";
import { trenchMap } from "./ypres-map";
import { springOffensiveMap } from "./spring-offensive-map";
import type { MapDefinition } from "./map";

const game = (map: MapDefinition, standTo?: number) =>
  new Game(new WorldCollision(map), true, 1800, 12345, undefined, {
    map,
    humanPlayerIds: [0],
    ambientArtillery: false,
    standTo,
    teamSize: 4,
  });

it("holds everyone in place while standing to, then plays the same match", () => {
  const held = game(trenchMap, 90),
    plain = game(trenchMap);
  expect(held.duration).toBe(plain.duration + 90);
  const placed = held.players.map((p) => ({ x: p.x, z: p.z }));
  for (let i = 0; i < 90; i++) held.step({ ...idle(), yaw: 1.2, pitch: -0.1, x: 1, sprint: true, fire: true });
  // Nobody moved and nobody fired; the player could look round.
  expect(held.players.map((p) => ({ x: p.x, z: p.z }))).toEqual(placed);
  expect(held.projectiles.length).toBe(0);
  expect(held.localPlayer.yaw).toBeCloseTo(1.2);
  expect(held.standingTo).toBe(false);
  // After the hold the clocks read as they do at the start of a match.
  expect(held.duration - held.tick).toBe(plain.duration - plain.tick);
  expect(held.artillery.readyAt.blue - held.tick).toBe(plain.artillery.readyAt.blue);
  expect(held.assaults.readyAt.red - held.tick).toBe(plain.assaults.readyAt.red);
  for (let i = 0; i < 120; i++) {
    held.step(botCommand(held, held.localPlayer));
    plain.step(botCommand(plain, plain.localPlayer));
  }
  expect(held.players.some((p) => Math.hypot(p.x - placed[p.id].x, p.z - placed[p.id].z) > 3)).toBe(true);
});

it("ends a stand to early without stretching the match", () => {
  const g = game(trenchMap, 450);
  for (let i = 0; i < 30; i++) g.step(idle());
  g.shortenStandTo(60);
  expect(g.standTo).toBe(90);
  for (let i = 0; i < 60; i++) g.step(idle());
  expect(g.standingTo).toBe(false);
  expect(g.duration - g.tick).toBe(game(trenchMap).duration);
});

// Players step 60 times a second, so the key that skips the intro lands on a
// half tick as often as not. The stray shell due next then belonged to gun
// 1.5 of the battery, and every frame failed until it had fallen.
it("keeps every clock on a whole tick when the intro is skipped on the half", () => {
  const g = new Game(new WorldCollision(trenchMap), true, 1800, 12345, undefined, { map: trenchMap, standTo: 450, teamSize: 4 });
  g.tick = 30.5;
  g.shortenStandTo(60);
  expect(g.standTo).toBe(91);
  expect([g.duration, g.artillery.ambient.nextAt, g.artillery.readyAt.blue].filter((at) => at % 1)).toEqual([]);
  const shots = new BatteryPlan().update(g);
  expect(shots.length).toBeGreaterThan(0);
  for (const shot of shots) expect(batteryGuns(g.map)[shot.gun]).toBeDefined();
});

it("brings a zero hour forward by whole ticks too", () => {
  const g = game(springOffensiveMap, 300);
  g.tick = 30.5;
  g.shortenStandTo(60);
  expect(g.offensive!.zeroHour!.at).toBe(91);
  expect(g.duration % 1).toBe(0);
});

it("leaves a zero hour opening to its own bombardment", () => {
  const g = game(springOffensiveMap, 300);
  expect(g.offensive?.zeroHour).toBeDefined();
  expect(g.standTo).toBe(0);
});
