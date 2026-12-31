import { expect, it } from "vitest";
import { advanceBandageBags, bagBy, bagsOut, bandageBagRules } from "./bandage-bag";
import { battlefields } from "./battlefields";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { CoopRoom } from "./coop/room";
import { deedOf } from "./mastery-deeds";
import type { Event } from "./sim-types";
import { Game } from "./simulation";

const map = battlefields.find((m) => m.id === "railhead")!;
const { reach, holds, healTicks } = bandageBagRules;
/** A medic with the bag, a hurt friend beside him and nobody else alive. */
const field = () => {
  const g = new Game(new WorldCollision(map), true, 9000, 1, undefined, { map, teamSize: 12 }),
    p = g.localPlayer;
  g.commandOverride = (_, q) => (q === p ? undefined : idle());
  g.selectMasteries(p, ["bandageBag"]);
  g.selectLoadout(p, "medic");
  const [friend, other] = g.players.filter((q) => q.team === p.team && q !== p),
    enemy = g.players.find((q) => q.team !== p.team)!;
  for (const q of g.players) if (q !== p && q !== friend) q.hp = 0;
  Object.assign(friend, { x: p.x + 1, y: p.y, z: p.z, hp: 40 });
  return { g, p, friend, other, enemy };
};
/** Turns of the bag's own clock. */
const heal = (g: Game, times: number) => {
  const tick = g.tick;
  for (let i = 1; i <= times; i++) {
    g.tick = (Math.floor(tick / healTicks) + i) * healTicks;
    advanceBandageBags(g);
  }
};

it("is put down with the set-up key, once a life", () => {
  const { g, p } = field();
  g.step({ ...idle(), deployGun: true });
  expect(p.bandageBag).toMatchObject({ left: holds });
  expect(Math.hypot(p.bandageBag!.x - p.x, p.bandageBag!.z - p.z)).toBeLessThan(1);
  const first = { ...p.bandageBag! };
  p.x += 3;
  g.step({ ...idle(), deployGun: true });
  expect(p.bandageBag!.x).toBe(first.x);
  g.respawn(p);
  expect(p.bandageBag).toBeUndefined();
  p.mastery = undefined;
  g.step({ ...idle(), deployGun: true });
  expect(p.bandageBag).toBeUndefined();
});

it("heals hurt friends beside it until it is empty, and not its owner or the enemy", () => {
  const { g, p, friend, other, enemy } = field();
  g.step({ ...idle(), deployGun: true });
  p.hp = 50;
  Object.assign(enemy, { x: p.x, y: p.y, z: p.z, hp: 50 });
  Object.assign(other, { x: p.x + reach + 2, y: p.y, z: p.z, hp: 50 });
  heal(g, 10);
  expect([friend.hp, p.hp, enemy.hp, other.hp]).toEqual([50, 50, 50, 50]);
  expect(p.bandageBag!.left).toBe(holds - 10);
  g.events.length = 0;
  heal(g, 50);
  expect(friend.hp).toBe(100);
  expect(g.events.filter((e) => e.type === "dressed")).toMatchObject([{ actor: friend.id, by: p.id }]);
  p.bandageBag = { ...p.bandageBag!, left: 1 };
  friend.hp = 40;
  heal(g, 10);
  expect(friend.hp).toBe(41);
  expect(bagsOut(g.players)).toEqual([]);
  expect(bagBy(bagsOut(g.players), friend)).toBeUndefined();
});

it("waits until a friend has been left alone for three seconds", () => {
  const { g, p, friend } = field();
  g.step({ ...idle(), deployGun: true });
  friend.recentDamage = [{ tick: g.tick }] as never;
  heal(g, 9);
  expect(friend.hp).toBe(40);
  heal(g, 3);
  expect(friend.hp).toBeGreaterThan(40);
  expect(p.bandageBag!.left).toBeLessThan(holds);
});

it("lets its medic heal himself only once a life", () => {
  const { g, p, friend } = field();
  friend.hp = 100;
  const dress = () => {
    p.hp = 40;
    for (let i = 0; i < 200; i++) g.step({ ...idle(), interact: true });
    return p.hp;
  };
  expect(dress()).toBeGreaterThan(40);
  expect(dress()).toBe(40);
});

it("is earned by healing others", () => {
  const { g, p } = field(),
    hear = (e: object) => deedOf(g, { id: 1, tick: 1, type: "dressed", ...e } as Event, p.id);
  expect(hear({ actor: 4, by: p.id })).toBe("bandageBag");
  expect(hear({ actor: p.id })).toBeUndefined();
  expect(hear({ actor: 4, by: 5 })).toBeUndefined();
});

it("reaches the others in an online battle", () => {
  const room = new CoopRoom(["medic", "rifleman"]),
    p = room.game.players[0];
  p.bandageBag = { x: 1, y: 2, z: 3, left: 120 };
  expect(JSON.stringify(room.snapshot())).toContain('"bandageBag":{"x":1,"y":2,"z":3,"left":120}');
});
