import { expect, it } from "vitest";
import { MeleePrediction, meleePredictionRules } from "./melee-prediction";
import { meleeRules, type MeleeAttack } from "../melee";
import { Game } from "../simulation";
import { WorldCollision } from "../collision-world";
import type { Soldier } from "../sim-types";
import { idle } from "../command";
import { industrialMap } from "../map";

function soldier(): Soldier {
  const map = { ...industrialMap, boxes: [] };
  const g = new Game(new WorldCollision(map), true, 3000, 1, undefined, { map, teamSize: 1, assaults: false, ambientArtillery: false });
  return Object.assign(g.players[0], { weapon: "serviceRifle", protectedUntil: 0 });
}

it("starts the thrust on the page at the key press, once per press, and only when the server would", () => {
  const p = soldier(),
    m = new MeleePrediction();
  const a = m.input(p, { ...idle(), melee: true }, 10, 205, 200.4)!;
  expect(a).toMatchObject({ kind: "bayonet", startTick: 200.4, strikeTick: 200.4 + meleeRules.bayonet.windup, struck: false });
  expect(m.take()).toBe(a);
  expect(m.take()).toBeUndefined();
  expect(m.input(p, { ...idle(), melee: true }, 11, 206, 201.4)).toBeUndefined(); // still held
  const busy = new MeleePrediction();
  expect(busy.input({ ...p, nextMelee: 300 }, { ...idle(), melee: true }, 10, 205, 200)).toBeUndefined();
  expect(busy.input({ ...p, weapon: "pistol" }, { ...idle() }, 11, 206, 201)).toBeUndefined();
  expect(busy.input({ ...p, weapon: "pistol" }, { ...idle(), melee: true }, 12, 207, 202)).toMatchObject({ kind: "butt" });
});

it("draws the server's attack on the page's clock once it arrives, and drops one the server refused or never took", () => {
  const p = soldier(),
    m = new MeleePrediction();
  m.input(p, { ...idle(), melee: true }, 10, 205, 200);
  expect(m.drawn(null, 9, 203)).toMatchObject({ startTick: 200 });
  expect(m.claims("bayonet")).toBe(true);
  const server: MeleeAttack = { kind: "bayonet", startTick: 205, strikeTick: 212, endTick: 229, yaw: 0, struck: true, landed: true };
  expect(m.drawn(server, 10, 208)).toMatchObject({ startTick: 200, strikeTick: 207, endTick: 224, struck: true, landed: true });
  expect(m.drawn(null, 12, 226)).toBeNull(); // over on the server
  expect(m.claims("bayonet")).toBe(false);

  const refused = new MeleePrediction();
  refused.input(p, { ...idle(), melee: true }, 10, 205, 200);
  expect(refused.drawn(null, 10, 204)).toBeNull();

  const lost = new MeleePrediction();
  lost.input(p, { ...idle(), melee: true }, 10, 205, 200);
  expect(lost.drawn(null, 9, 200 + meleePredictionRules.expireTicks - 1)).not.toBeNull();
  expect(lost.drawn(null, 9, 200 + meleePredictionRules.expireTicks)).toBeNull();
});
