import { describe, expect, test } from "vitest";
import { idle } from "./command";
import { WorldCollision } from "./collision-world";
import { testYard, type MapDefinition } from "./map";
import { Game } from "./simulation";
import { earnValour, valourReady, valourReason, valourRules } from "./valour";
import type { Event } from "./sim-types";

const field = () => {
  const map: MapDefinition = { ...testYard, boxes: [] };
  const g = new Game(new WorldCollision(map), true, 10000, 5, undefined, { map, teamSize: 3, ambientArtillery: false, wounds: false });
  g.commandOverride = () => idle();
  g.players.forEach((q, i) => Object.assign(q, { x: -30 + i * 2, z: 34, y: 0, protectedUntil: 0 }));
  Object.assign(g.players[0], { x: -20, z: 0, yaw: Math.PI / 2 });
  return g;
};
const step = (g: Game, n = 1, c = {}) => {
  const heard: Event[] = [];
  for (let i = 0; i < n; i++) {
    g.step({ ...idle(), yaw: g.players[0].yaw, ...(i ? {} : c) });
    heard.push(...g.events);
  }
  return heard;
};
const enemies = (g: Game) => g.players.filter((p) => p.team !== g.players[0].team);

describe("valour", () => {
  test("a player's kill fills the meter, a bot's does not", () => {
    const g = field(),
      [a, b] = enemies(g),
      mate = g.players.find((p) => p.id && p.team === g.players[0].team)!;
    g.damage(a, 500, 0, g.players[0].team);
    g.damage(b, 500, mate.id, mate.team);
    step(g, 2);
    expect(g.players[0].valour).toBe(valourRules.kill);
    expect(mate.valour).toBeUndefined();
  });
  test("it stops at the price, survives death, and is gone in a new battle", () => {
    const g = field(),
      p = g.players[0];
    for (let i = 0; i < 20; i++) earnValour(g, 0, "capture");
    expect(p.valour).toBe(valourRules.cost);
    g.damage(p, 500, -1, null);
    g.respawn(p);
    expect(p.valour).toBe(valourRules.cost);
    expect(field().players[0].valour ?? 0).toBe(0);
  });
  test("a seat handed back to a bot loses it", () => {
    const g = field();
    g.players[3].valour = 200;
    step(g);
    expect(g.players[3].valour).toBeUndefined();
  });
  test("nothing is earned at the gun, or where there is no plane", () => {
    const g = field();
    g.players[0].aloft = true;
    earnValour(g, 0, "capture");
    expect(g.players[0].valour).toBeUndefined();
  });
  test("ready at the price, and says what is missing before it", () => {
    const g = field(),
      p = g.players[0];
    p.valour = valourRules.cost - 100;
    expect([valourReady(p), valourReason(g, p)]).toEqual([false, "100 more reward points"]);
    p.valour = valourRules.cost;
    expect([valourReady(p), valourReason(g, p)]).toEqual([true, null]);
    p.downed = { tick: 0 } as never;
    expect(valourReason(g, p)).toMatch(/down/);
  });
});
