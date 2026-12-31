import { expect, it } from "vitest";
import { engineerBotCommand } from "./bot-engineer";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { destructibles, replayDestruction, setCoverDamage } from "./destruction";
import { careHud } from "./downed-hud";
import { groundHeight } from "./map";
import { brokenWalls, repairRules } from "./repair";
import { Game } from "./simulation";
import { decodeSoldier, localSoldierSnapshot, soldierSnapshot } from "./coop/soldier-snapshot";
import { trenchMap } from "./ypres-map";

/** An engineer beside a sandbag wall of the map's own that has been shot to pieces. */
function scene(stage: 1 | 2 = 2) {
  const g = new Game(new WorldCollision(trenchMap), true, 100_000, 5, undefined, { map: trenchMap, teamSize: 2, ambientArtillery: false });
  g.commandOverride = () => idle();
  const p = g.localPlayer;
  g.selectLoadout(p, "sapper");
  g.respawn(p);
  for (const q of g.players) if (q !== p) Object.assign(q, { x: 0, z: -60 });
  for (const wall of destructibles(g.map.destruction!).all) {
    const { original: b } = wall;
    if (b.kind !== "sandbag" || wall.lining || wall.stage) continue;
    const { hp } = wall;
    setCoverDamage(g.map, wall, { id: wall.id, hp: stage === 2 ? 0 : wall.maxHp * 0.3, stage });
    Object.assign(p, { x: b.x + (b.w > b.d ? 0 : b.w / 2 + 1), z: b.z + (b.w > b.d ? b.d / 2 + 1 : 0), protectedUntil: 1e9 });
    p.y = groundHeight(p.x, p.z, g.map);
    if (brokenWalls(g, p, repairRules.reach)[0]?.wall === wall) return { g, p, wall, b };
    setCoverDamage(g.map, wall, { id: wall.id, hp, stage: 0 });
  }
  throw Error("No wall to break");
}
const hold = (g: Game, ticks: number) => {
  for (let i = 0; i < ticks; i++) g.step({ ...idle(), interact: true });
};
const standing = (g: Game, b: { x: number; z: number }) => g.map.boxes.filter((q) => q.kind === "sandbag" && q.x === b.x && q.z === b.z);

it.each([1, 2] as const)("puts a wall back for one supply, from stage %s", (stage) => {
  const { g, p, wall, b } = scene(stage);
  expect(careHud(g, p, "E")).toContain("REPAIR SANDBAGS");
  hold(g, repairRules.ticks - 1);
  expect(p.supplies).toBe(4);
  expect(p.mending).toBeTruthy();
  expect(decodeSoldier(soldierSnapshot(p, g.tick), localSoldierSnapshot(p)).mending).toEqual(p.mending);
  hold(g, 1);
  expect(p.supplies).toBe(4 - repairRules.cost);
  expect(wall.stage).toBe(2);
  const [up, ...more] = standing(g, b);
  expect(more).toEqual([]);
  expect(up.h).toBeGreaterThanOrEqual(b.h);
  expect(g.map.destruction!.objects[up.id!]).toMatchObject({ stage: 0, hp: wall.maxHp });
  // It is whole: there is nothing more to do to it.
  expect(brokenWalls(g, p, repairRules.reach).some((w) => w.wall.original.x === b.x && w.wall.original.z === b.z)).toBe(false);
});

it("is broken off by letting go, and needs supplies and an engineer", () => {
  const { g, p, b } = scene();
  hold(g, 40);
  g.step(idle());
  expect(p.mending).toBeUndefined();
  p.supplies = 0;
  hold(g, repairRules.ticks + 5);
  expect(standing(g, b)).toEqual([]);
  p.supplies = 4;
  p.loadout = "rifleman";
  hold(g, repairRules.ticks + 5);
  expect(standing(g, b)).toEqual([]);
});

it("never walls a man in, and leaves a wall whose ground has gone", () => {
  const { g, p, wall, b } = scene();
  const other = g.players.find((q) => q !== p)!;
  Object.assign(other, { x: b.x, z: b.z, y: p.y, hp: 100 });
  hold(g, repairRules.ticks + 5);
  expect(standing(g, b)).toEqual([]);
  Object.assign(other, { x: 0, z: -60 });
  wall.original.baseY = (wall.original.baseY ?? 0) + repairRules.sunk + 0.5;
  expect(brokenWalls(g, p, repairRules.reach)).toEqual([]);
});

it.each([1, 2] as const)("stands on a friend's page as in the room, from stage %s", (stage) => {
  const { g, wall, b } = scene(stage),
    page = structuredClone(g.map);
  for (let i = 0; i < repairRules.ticks; i++) {
    g.step({ ...idle(), interact: true });
    for (const e of g.events) if (e.type === "destruction") replayDestruction(page, structuredClone(e.change));
  }
  const there = page.boxes.filter((q) => q.kind === "sandbag" && q.x === b.x && q.z === b.z);
  expect(standing(g, b)).toHaveLength(1);
  expect(there).toEqual(standing(g, b));
  expect(page.destruction!.objects[wall.id].stage).toBe(2);
});

it("a bot engineer puts back a broken wall at a quiet flag his side holds, and leaves it while the flag is fought over", () => {
  const { g, p, b } = scene();
  const bot = g.players.find((q) => q !== p && q.team === p.team)!;
  g.selectLoadout(bot, "sapper");
  g.respawn(bot);
  Object.assign(bot, { x: p.x, y: p.y, z: p.z, target: -1, suppression: 0, protectedUntil: 1e9 });
  Object.assign(p, { x: 0, z: -60 });
  const flag = { id: "A", x: b.x, z: b.z, owner: bot.team, control: 1, contested: true };
  g.sectors.splice(0, g.sectors.length, flag as never);
  g.commandOverride = (_, q) => (q === bot ? (engineerBotCommand(g, bot, idle) ?? idle()) : idle());
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      flag.owner = bot.team;
      g.step(idle());
    }
  };
  // Asked of the bot alone: the battle settles by itself whether a flag is fought over.
  expect(engineerBotCommand(Object.assign(Object.create(g), { tick: 45 * 100 + bot.id }), bot, idle)).toBeNull();
  flag.contested = false;
  run(60 + repairRules.ticks * 2);
  expect(standing(g, b)).toHaveLength(1);
  expect(bot.supplies).toBeLessThan(4);
  // Done, he stands about no longer.
  expect(bot.mending).toBeUndefined();
  expect(engineerBotCommand(g, bot, idle)?.interact).toBeFalsy();
});
