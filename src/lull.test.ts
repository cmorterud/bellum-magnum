import { expect, test } from "vitest";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { groundHeight, type MapDefinition } from "./map";
import { dressLimit, lullCommand, lullLeft, lullNow, lullRules, spares, startLull } from "./lull";
import { advanceOffensive } from "./offensive";
import { OffensiveNotices } from "./offensive-hud";
import { idle } from "./command";
import { Game } from "./simulation";
import { springOffensiveMap } from "./spring-offensive-map";
import { verdunOffensiveMap } from "./verdun-map";

const battle = (map: MapDefinition, options: { lulls?: boolean } = {}) => {
  const g = new Game(new WorldCollision(map), true, 90000, 5, undefined, {
    map,
    humanPlayerIds: [0],
    humanTeam: map.offensive!.attacker,
    ambientArtillery: false,
    ...options,
  });
  g.tick = g.offensive!.zeroHour!.at + 300;
  g.offensive!.zeroHour!.whistled = true;
  return g;
};
const take = (g: Game, flags: number[]) => {
  g.events.length = 0;
  for (const i of flags) g.sectors[i].owner = g.offensive!.attacker;
  advanceOffensive(g);
};

test("a fallen line brings a while of quiet, off the clock, and the guns end it", () => {
  const g = battle(verdunOffensiveMap),
    o = g.offensive!,
    before = o.deadline;
  g.players[1].dressed = true;
  take(g, o.phases[0]);
  expect(lullNow(g)).toEqual({ at: g.tick, until: g.tick + lullRules.ticks });
  expect(lullLeft(g)).toBe(lullRules.ticks / 30);
  expect(o.deadline).toBe(before + (verdunOffensiveMap.offensive!.clock.perPhase * 30 + lullRules.ticks));
  // Nothing walks in ahead of the line that forms: shells on the next flags, then the whistle.
  const guns = o.zeroHour!.barrages.filter((b) => b.phase === 1);
  expect(guns).toMatchObject([{ kind: "bombard", end: o.lull!.until, whistle: true }]);
  // Everyone may see to his wounds again.
  expect(g.players[1].dressed).toBe(false);
  expect(dressLimit(g, 70)).toBe(lullRules.dressBelow);
  g.tick = o.lull!.until;
  expect(lullNow(g)).toBeUndefined();
  expect(dressLimit(g, 70)).toBe(70);
});

test("lanes falling one on another bring one lull between them, and it can be turned off", () => {
  const g = battle(springOffensiveMap),
    o = g.offensive!;
  take(g, [o.lanes![0].flags[0]]);
  const first = o.lull!;
  expect(first.at).toBe(g.tick);
  g.tick = first.until + 60;
  take(g, [o.lanes![1].flags[0]]);
  expect(o.lull).toBe(first);
  g.tick = first.until + lullRules.apart;
  expect(startLull(g, o)).toBe(lullRules.ticks);

  const without = battle(springOffensiveMap, { lulls: false });
  take(without, [without.offensive!.lanes![0].flags[0]]);
  expect(without.offensive!.lull).toBeUndefined();
});

test("in the quiet a bot leaves an enemy alone unless he is close or shoots first", () => {
  const g = battle(verdunOffensiveMap),
    bot = g.players.find((p) => p.id && p.team === "blue")!,
    foe = g.players.find((p) => p.id && p.team === "red")!;
  take(g, g.offensive!.phases[0]);
  Object.assign(bot, { suppression: 0, recentDamage: [], target: -1 });
  expect(spares(g, bot, 40)).toBe(true);
  expect(spares(g, bot, lullRules.near - 1)).toBe(false);
  const shoot = { ...idle(), fire: true, aim: true, grenade: true, artillery: { x: 0, z: 0 } };
  expect(lullCommand(g, bot, shoot)).toMatchObject({ fire: false, grenade: false, artillery: undefined });
  // Fired on, he fights.
  bot.suppression = 0.6;
  expect(spares(g, bot, 40)).toBe(false);
  expect(lullCommand(g, bot, shoot)).toBe(shoot);
  // So he does with a man on top of him.
  bot.suppression = 0;
  Object.assign(foe, { x: bot.x + 5, z: bot.z, hp: 100 });
  bot.target = foe.id;
  expect(lullCommand(g, bot, shoot)).toBe(shoot);
});

test("nobody walks up to the enemy's flag before the quiet is over", () => {
  const g = battle(verdunOffensiveMap),
    man = g.players.find((p) => p.id && p.team === "red")!;
  take(g, g.offensive!.phases[0]);
  const flag = g.sectors[g.offensive!.phases[1][0]];
  Object.assign(man, { x: flag.x + 30, z: flag.z, suppression: 0, recentDamage: [], target: -1 });
  man.y = groundHeight(man.x, man.z, g.map);
  expect(lullCommand(g, man, { ...idle(), x: -1, sprint: true })).toMatchObject({ x: 0, z: 0, sprint: false, crouch: true });
  // Back the way he came is another matter.
  expect(lullCommand(g, man, { ...idle(), x: 1 })).toMatchObject({ x: 1 });
  g.tick = g.offensive!.lull!.until;
  expect(lullCommand(g, man, { ...idle(), x: -1 })).toMatchObject({ x: -1 });
  expect(botCommand(g, man)).toBeTruthy();
});

test("the player is told how long the quiet lasts, and when it ends", () => {
  const g = battle(verdunOffensiveMap),
    notices = new OffensiveNotices();
  take(g, g.offensive!.phases[0]);
  notices.tick(g, 1000);
  expect(notices.text(1000)).toBe("WE ATTACK IN 18 · HEAL AND FORM UP");
  g.tick = g.offensive!.lull!.until;
  notices.tick(g, 2000);
  expect(notices.text(2000)).toBe("GO! ATTACK!");
});
