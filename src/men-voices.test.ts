import { expect, it } from "vitest";
import { WorldCollision } from "./collision-world";
import { MenVoices, menVoiceRules } from "./men-voices";
import { Game } from "./simulation";
import { testYard } from "./map";
import type { VoiceCall } from "./voice-bank";

function scene(...rolls: number[]) {
  const g = new Game(new WorldCollision(testYard), true, 6000, 1, undefined, { map: testYard, teamSize: 5, ambientArtillery: false });
  for (const [i, p] of g.players.entries()) Object.assign(p, { x: -45 + i * 3, z: 40, y: 0 });
  const said: VoiceCall[] = [];
  let turn = 0;
  const men = new MenVoices(
    (call) => said.push(call),
    () => rolls[turn++ % rolls.length] ?? 0,
  );
  const down = (id: number) =>
    (g.players[id].downed = { since: g.tick, bleedUntil: g.tick + 750, wound: {} as never, team: null, giveUp: 0 });
  return { g, men, said, down, ear: g.localPlayer };
}
const damage = (actor: number, kind = "bullet") => ({ type: "damage", actor, source: 9, kind }) as never;

it("a man hit cries out once, not at every round of a burst", () => {
  const { g, men, said, ear } = scene();
  for (let i = 0; i < 3; i++) men.event(g, damage(1), ear);
  expect(said).toMatchObject([{ sound: "hit", actor: 1, at: { x: -42 } }]);
  g.tick += menVoiceRules.rest.hit;
  men.event(g, damage(1), ear);
  expect(said).toHaveLength(2);
});
it("the player's own voice has no place in the world, and gas and bayonets are left to their own sounds", () => {
  const { g, men, said, ear } = scene();
  men.event(g, damage(1, "gas"), ear);
  men.event(g, damage(1, "melee"), ear);
  expect(said).toEqual([]);
  men.event(g, damage(g.localPlayerId), ear);
  expect(said).toMatchObject([{ sound: "hit", at: null }]);
});
it("nobody out of earshot is voiced", () => {
  const { g, men, said, ear } = scene();
  g.players[1].x = ear.x + menVoiceRules.reach.hit + 5;
  men.event(g, damage(1), ear);
  expect(said).toEqual([]);
});
it("a wounded man groans until he is helped, and only the nearest few are heard", () => {
  const { g, men, said, down, ear } = scene(0.4, 0.6, 0.8, 0.5);
  for (const id of [1, 2, 3, 4, 5]) down(id);
  for (let i = 0; i < 400; i++, g.tick++) men.step(g, ear);
  expect(new Set(said.map((c) => c.actor))).toEqual(new Set([1, 2, 3]));
  expect(new Set(said.map((c) => c.sound))).toEqual(new Set(["groan"]));
  for (const p of g.players) p.downed = null as never;
  const before = said.length;
  for (let i = 0; i < 400; i++, g.tick++) men.step(g, ear);
  expect(said).toHaveLength(before);
});
it("a man bleeding out goes with a last breath, one shot through the head without a sound", () => {
  const { g, men, said, ear } = scene();
  men.event(g, { type: "death", actor: 2, report: { kind: "bullet", zone: "head" } } as never, ear);
  expect(said).toEqual([]);
  men.event(g, { type: "death", actor: 1, fate: "bled" } as never, ear);
  expect(said).toMatchObject([{ sound: "last", actor: 1 }]);
});
it("a man hauling a comrade strains at each pull", () => {
  const { g, men, said, ear } = scene(0.5);
  g.players[1].tending = { target: 2, since: 0, progress: 0, dragging: true };
  for (let i = 0; i < 150; i++, g.tick++) men.step(g, ear);
  expect(said.length).toBeGreaterThan(1);
  expect(said.every((c) => c.sound === "heave" && c.actor === 1)).toBe(true);
});
