import { expect, it } from "vitest";
import { WorldCollision } from "./collision-world";
import { industrialMap } from "./map";
import { roundHonours, RoundLedger, type HonourId } from "./round-honours";
import { honoursHTML } from "./round-honours-ui";
import { Game } from "./simulation";
import type { Event } from "./sim-types";

const scene = (humans = [0]) =>
  new Game(new WorldCollision(industrialMap), true, 6000, 1, undefined, {
    map: industrialMap,
    teamSize: 16,
    humanPlayerIds: humans,
    ambientArtillery: false,
  });
const kill = (l: RoundLedger, g: Game, killer: number, actor: number, r: { kind?: string; distance?: number; zone?: string } = {}) => {
  g.players[killer].kills++;
  l.event(g, {
    type: "death",
    actor,
    killer,
    id: 0,
    tick: 0,
    report: { kind: "bullet", weapon: "Lee-Enfield", distance: 20, ...r },
  } as unknown as Event);
};
const won = (g: Game, l: RoundLedger, id: HonourId) => roundHonours(g, l).honours.find((h) => h.id === id);

it("names nobody in a battle where nothing happened", () => {
  const g = scene();
  expect(roundHonours(g, new RoundLedger())).toEqual({ top: [], honours: [] });
  expect(honoursHTML(g, roundHonours(g, new RoundLedger()))).toBe("");
});

it("keeps the longest shot, the best run, blades, blasts and headshots", () => {
  const g = scene(),
    l = new RoundLedger();
  for (let i = 0; i < 4; i++) kill(l, g, 1, 17 + i, { distance: 30 + i * 40, zone: "head" });
  // His run ends with him, the best of it stands.
  kill(l, g, 17, 1);
  kill(l, g, 1, 18, { kind: "melee", distance: 900 });
  kill(l, g, 1, 19, { kind: "melee" });
  for (let i = 0; i < 3; i++) kill(l, g, 2, 20, { kind: i ? "artillery" : "grenade", distance: 400 });
  expect(won(g, l, "deadliest")).toEqual({ id: "deadliest", actor: 1, value: 6 });
  expect(won(g, l, "longShot")).toEqual({ id: "longShot", actor: 1, value: 150, weapon: "Lee-Enfield" });
  expect(won(g, l, "run")).toMatchObject({ actor: 1, value: 4 });
  expect(won(g, l, "steel")).toMatchObject({ actor: 1, value: 2 });
  expect(won(g, l, "marksman")).toMatchObject({ actor: 1, value: 4 });
  expect(won(g, l, "bombs")).toMatchObject({ actor: 2, value: 3 });
  l.reset();
  expect(won(g, l, "longShot")).toBeUndefined();
});

it("counts comrades bandaged and carried in, and gives a tie to the player", () => {
  const g = scene([0, 3]),
    l = new RoundLedger();
  const revive = (rescuer: number) => l.event(g, { type: "revived", actor: 9, rescuer, id: 0, tick: 0 });
  revive(2);
  l.event(g, { type: "stretcher", phase: "evacuated", party: 1, casualty: 9, bearers: [2, 4], at: { x: 0, z: 0 }, id: 0, tick: 0 });
  revive(3);
  revive(3);
  expect(won(g, l, "lifesaver")).toMatchObject({ actor: 3, value: 2 });
});

it("ranks the three best and the best squad of players", () => {
  const g = scene([0, 2, 8, 10, 1]),
    l = new RoundLedger();
  Object.assign(g.players[20], { kills: 9 });
  Object.assign(g.players[8], { kills: 3, captures: 1 });
  Object.assign(g.players[10], { kills: 2 });
  Object.assign(g.players[0], { kills: 5 });
  const r = roundHonours(g, l, true);
  expect(r.top.map((t) => t.actor)).toEqual([20, 8, 0]);
  expect(r.squad).toEqual({ team: "blue", actors: [8, 10], points: 800 });
  expect(roundHonours(g, l).squad).toBeUndefined();
});

it("always shows your own honours, marks them, and says where you came", () => {
  const g = scene(),
    l = new RoundLedger();
  for (const [id, stats] of [
    [1, { kills: 9, captures: 5, assists: 9 }],
    [2, { kills: 8 }],
    [3, { kills: 7 }],
  ] as const)
    Object.assign(g.players[id], stats);
  for (let i = 0; i < 5; i++) kill(l, g, 1, 17, { zone: "head", distance: 200 });
  for (let i = 0; i < 3; i++) kill(l, g, 1, 17, { kind: "melee" });
  for (let i = 0; i < 3; i++) kill(l, g, 1, 17, { kind: "grenade" });
  for (let i = 0; i < 3; i++) l.event(g, { type: "revived", actor: 9, rescuer: 1, id: 0, tick: 0 });
  // The ninth in the list, past the six there is room for.
  for (let i = 0; i < 4; i++) l.event(g, { type: "resupplied", actor: 5, by: 0, rounds: 5, grenade: false, id: 0, tick: 0 });
  const html = honoursHTML(g, roundHonours(g, l));
  expect(html).toMatch(/class="mine"><small>Kept them firing<\/small><b class="blue">YOU<\/b><span>4 resupplies given/);
  expect(html.match(/<li/g)).toHaveLength(3 + 6);
  expect(html).toContain("You came 4th of 32 with 0 points.");
});
