import { expect, it } from "vitest";
import { dominationRules } from "./domination";
import { fortVauxMap } from "./fort-vaux-map";
import { viewMuzzle } from "./player-view";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { dominationMap } from "./offensive";

function match(humanPlayerIds = [0, 1]) {
  const map = dominationMap(fortVauxMap),
    game = new Game(new WorldCollision(map), true, 14400, 12345, undefined, { map, teamSize: 6, humanPlayerIds });
  game.commandOverride = () => idle();
  return game;
}

it("drives two of six allied soldiers independently and ignores commands for bots", () => {
  const game = match();
  const [first, second, bot] = game.players;
  expect(game.players.filter((p) => p.team === "blue")).toHaveLength(6);
  expect(game.players.filter((p) => p.team === "red")).toHaveLength(6);
  expect([first.team, second.team]).toEqual(["blue", "blue"]);
  expect(game.tactics?.squads.filter((squad) => squad.team === "blue").flatMap((squad) => squad.members)).toEqual([2, 3, 4, 5]);

  const [firstX, secondX, botX] = [first.x, second.x, bot.x];
  const commands = new Map([
    [first.id, { ...idle(), x: -1, firstPerson: true }],
    [second.id, { ...idle(), x: 1, yaw: 1, pitch: 0.2, crouch: true, firstPerson: true }],
    [bot.id, { ...idle(), x: 1, fire: true, redeploy: true }],
  ]);
  for (let i = 0; i < 6; i++) game.stepPlayers(commands);
  expect(first.x).toBeLessThan(firstX);
  expect(second.x).toBeGreaterThan(secondX);
  expect(bot.x).toBe(botX);
  expect(bot.deaths).toBe(0);
  expect(bot.command.fire).toBe(false);

  commands.delete(second.id);
  game.stepPlayers(commands);
  expect(second.command).toMatchObject({ x: 0, z: 0, fire: false, firstPerson: true });
  expect(second).toMatchObject({ yaw: 1, pitch: 0.2, crouched: true });
});

it("fires both rifles from their own first-person muzzles and credits each hit", () => {
  const game = match();
  const [first, second] = game.players;
  const [firstTarget, secondTarget] = game.players.slice(game.teamSize);
  Object.assign(first, { x: -54, z: 2 });
  Object.assign(second, { x: -44.5, z: 2 });
  Object.assign(firstTarget, { x: first.x, z: -2, hp: 1, protectedUntil: 0 });
  Object.assign(secondTarget, { x: second.x, z: -2, hp: 1, protectedUntil: 0 });
  const look = { ...idle(), aim: true, firstPerson: true };
  const aiming = new Map([
    [first.id, look],
    [second.id, look],
  ]);
  for (let i = 0; i < 20; i++) game.stepPlayers(aiming);
  const muzzles = [first, second].map((p) => viewMuzzle(p, game.tick + 1));
  const ammo = [first.ammo, second.ammo];

  const fire = { ...look, fire: true };
  game.stepPlayers(
    new Map([
      [first.id, fire],
      [second.id, fire],
    ]),
  );
  const shots = game.events.filter((e) => e.type === "fire");
  expect(shots.map((e) => e.actor)).toEqual([first.id, second.id]);
  expect(shots.map((e) => e.from)).toEqual(muzzles);
  expect([first.ammo, second.ammo]).toEqual(ammo.map((count) => count - 1));
  game.stepPlayers(aiming);
  const deaths = game.events.filter((e) => e.type === "death");
  expect(deaths.map((e) => [e.actor, e.killer])).toEqual([
    [firstTarget.id, first.id],
    [secondTarget.id, second.id],
  ]);
});

it("isolates shared input objects when a rule changes one player's command", () => {
  const game = match();
  const [first, second] = game.players;
  first.gasMask = { worn: true, since: 0, from: 1 };
  const shared = Object.freeze({ ...idle(), aim: true });
  game.stepPlayers(
    new Map([
      [first.id, shared],
      [second.id, shared],
    ]),
  );
  expect(first.command.aim).toBe(false);
  expect(second.command.aim).toBe(true);
});

it("redeploys each seat with its own kit and spends from the same team pool", () => {
  const game = match();
  const [first, second] = game.players;
  game.stepPlayers(new Map([[second.id, { ...idle(), loadout: "marksman" }]]));
  game.tick = game.reinforcements.clockAt - 1;
  game.stepPlayers(new Map());
  expect(game.reinforcements.remaining).toEqual({ blue: 6, red: 6 });

  const redeploy = { ...idle(), redeploy: true };
  game.stepPlayers(new Map([[second.id, redeploy]]));
  expect(second.hp).toBe(0);
  expect(first.hp).toBeGreaterThan(0);
  expect(game.reinforcements.remaining.blue).toBe(6);
  game.stepPlayers(new Map([[first.id, redeploy]]));
  expect(first.hp).toBe(0);

  game.tick = second.respawnAt - 2;
  const held = { ...idle(), fire: true };
  game.stepPlayers(new Map([[second.id, held]]));
  game.stepPlayers(new Map([[second.id, held]]));
  expect(game.events).toContainEqual(expect.objectContaining({ type: "respawn", actor: second.id }));
  expect(game.events.some((e) => e.type === "fire")).toBe(false);
  expect(second.loadout).toBe("marksman");
  expect(first.hp).toBe(0);
  expect(game.reinforcements.remaining.blue).toBe(5);

  game.stepPlayers(new Map());
  expect(game.events).toContainEqual(expect.objectContaining({ type: "respawn", actor: first.id }));
  expect(first.loadout).toBe("rifleman");
  expect(game.reinforcements.remaining).toEqual({ blue: 4, red: 6 });
});

it("contests, captures and scores one shared objective with both players present", () => {
  const game = match();
  const [first, second] = game.players;
  const flag = game.sectors[1];
  const opponent = game.players[game.teamSize];
  Object.assign(first, { x: flag.x - 0.5, z: flag.z, y: flag.y });
  Object.assign(second, { x: flag.x + 0.5, z: flag.z, y: flag.y });
  const spawn = { x: opponent.x, z: opponent.z, y: opponent.y };
  Object.assign(opponent, { x: flag.x, z: flag.z + 0.5, y: flag.y });
  const commands = new Map([
    [first.id, idle()],
    [second.id, idle()],
  ]);
  game.stepPlayers(commands);
  expect(flag.contested).toBe(true);
  expect(flag.control).toBe(0);

  Object.assign(opponent, spawn);
  for (let i = 0; i < dominationRules.captureTicks; i++) game.stepPlayers(commands);
  expect(flag.owner).toBe("blue");
  expect([first.captures, second.captures]).toEqual([1, 1]);
  const previousScore = game.scores.blue;
  for (let i = 0; i < dominationRules.scoreInterval; i++) game.stepPlayers(commands);
  expect(game.scores).toEqual({ blue: previousScore + 1, red: 0 });
});

it("keeps the existing solo step equivalent with one local seat", () => {
  const solo = match([0]);
  const keyed = match([0]);
  for (let i = 0; i < 20; i++) {
    const input = { ...idle(), x: 1, yaw: 1.4, fire: i === 3, firstPerson: true };
    solo.step({ ...input });
    keyed.stepPlayers(new Map([[0, input]]));
  }
  expect(keyed.snapshot()).toEqual(solo.snapshot());
});
