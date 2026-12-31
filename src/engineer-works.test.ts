// What an engineer puts up in an ordinary battle, what the enemy's wire costs
// whoever crosses it, and what a gap cut in it is worth (src/engineer-works.ts).
import { expect, test } from "vitest";
import { engineerBotCommand } from "./bot-engineer";
import { suppliesCarried } from "./class-mastery";
import { WorldCollision } from "./collision-world";
import { idle, type Command } from "./command";
import { artilleryExplosionProfile, replayDestruction, runtimeMap } from "./destruction";
import { engineerRules, engineerSite, wireCutRules, worksStanding, type EngineerKind } from "./engineer-works";
import { equipLoadout } from "./loadouts";
import { bodyBlocked, enemyWire, testYard, type MapDefinition } from "./map";
import { Game } from "./simulation";
import { sapperRules } from "./sapper";
import { withWire } from "./wire-cost";

const field = {
  ...testYard,
  id: "engineer-field",
  boxes: [],
  spawn: { blue: { x: -40, z: 0 }, red: { x: 40, z: 0 } },
  wireBelts: [{ id: "belt", team: "red" as const, x: 6, z: 0, w: 3, d: 4 }],
} as unknown as MapDefinition;
function battle(loadout: "sapper" | "rifleman" = "sapper", map = field) {
  const g = new Game(new WorldCollision(map), true, 100000, 3, undefined, {
    map,
    humanPlayerIds: [0],
    teamSize: 2,
    ambientArtillery: false,
  });
  const p = g.localPlayer;
  equipLoadout(p, loadout);
  g.respawn(p);
  g.sectors.length = 0;
  for (const q of g.players) Object.assign(q, { x: q === p ? 0 : q.team === "blue" ? -30 : 30, z: q === p ? 0 : 30, protectedUntil: 0 });
  g.commandOverride = () => idle();
  return { g, p };
}
const order = (kind: EngineerKind, x = 3, z = 0) => ({ kind, x, z, yaw: Math.PI / 2 });
const steps = (g: Game, n: number, c: Partial<Command> = {}) => {
  for (let i = 0; i < n; i++) g.step({ ...idle(), yaw: Math.PI / 2, ...c });
};
const put = (g: Game, kind: EngineerKind, x?: number, z?: number) => {
  steps(g, 1, { build: order(kind, x, z) });
  steps(g, engineerRules.ticks[kind]);
};

test("an engineer stands still to put sandbags up, and pays for them", () => {
  const { g, p } = battle();
  expect(p.supplies).toBe(suppliesCarried(p));
  steps(g, 1, { build: order("sandbags") });
  expect(p.working).toBeTruthy();
  steps(g, 20);
  // A step breaks it off, for nothing.
  steps(g, 1, { x: -1 });
  expect(p.working).toBeUndefined();
  expect(p.supplies).toBe(4);
  Object.assign(p, { x: 0, z: 0 });
  put(g, "sandbags");
  expect(p.supplies).toBe(3);
  expect(bodyBlocked(3, 0, 0, 0.3, g.map)).toBe(true);
  g.explode({ x: 3.6, y: 0.3, z: 0 }, -1, null, artilleryExplosionProfile);
  expect(bodyBlocked(3, 0, 0, 0.3, g.map)).toBe(false);
  expect(worksStanding(g, "blue", "sandbags")).toHaveLength(0);
});

test("nobody else builds, and an engineer not without supplies, by the flag or across the only way", () => {
  const { g, p } = battle("rifleman");
  expect(engineerSite(g, p, order("wire")).reason).toBeTruthy();
  const { g: h, p: q } = battle();
  h.sectors.push({ id: "A", x: 3, z: 0, owner: null, control: 0, contested: false } as never);
  expect(engineerSite(h, q, order("sandbags")).reason).toContain("flag");
  h.sectors.length = 0;
  q.supplies = 1;
  expect(engineerSite(h, q, order("wire", -3)).reason).toContain("supplies");
  const walls = [-1, 1].map((s) => ({ id: `w${s}`, x: 3, z: s * 4, w: 6, d: 4.4, h: 3, kind: "building" as const }));
  const { g: lane, p: r } = battle("sapper", { ...field, boxes: walls });
  expect(engineerSite(lane, r, order("sandbags")).reason).toBe("Leave a way past");
});

test("his side has so many of each, and the oldest makes room", () => {
  const { g, p } = battle();
  for (let i = 0; i <= engineerRules.most.sandbags; i++) {
    p.supplies = 4;
    Object.assign(p, { x: -30 + i * 3, z: -20, y: 0 });
    put(g, "sandbags", p.x + 2, -20);
  }
  expect(worksStanding(g, "blue", "sandbags")).toHaveLength(engineerRules.most.sandbags);
  expect(bodyBlocked(-28, -20, 0, 0.3, g.map)).toBe(false);
  expect(bodyBlocked(-25, -20, 0, 0.3, g.map)).toBe(true);
});

test("enemy wire takes about a quarter of a man's health to cross and never kills him; his own does nothing", () => {
  const { g, p } = battle("rifleman");
  p.x = 4;
  for (let i = 0; i < 200 && p.x < 8; i++) steps(g, 1, { x: 1 });
  expect(p.x).toBeGreaterThan(8);
  expect(p.hp).toBeGreaterThanOrEqual(65);
  expect(p.hp).toBeLessThanOrEqual(82);
  Object.assign(p, { x: 4.6, z: 0, hp: 27 });
  steps(g, 60, { x: 1 });
  expect(p.hp).toBe(wireCutRules.floor);
  // Standing still in it is safe.
  Object.assign(p, { x: 6, z: 0, hp: 80, vx: 0, vz: 0 });
  steps(g, 60);
  expect(p.hp).toBe(80);
  g.map.wireBelts = g.map.wireBelts!.map((b) => ({ ...b, team: "blue" as const }));
  Object.assign(p, { x: 4.6, hp: 80 });
  steps(g, 40, { x: 1 });
  expect(p.hp).toBe(80);
});

test("a gap cut by hand shows for the side that cut it, here and on a friend's page, and pays as friends use it", () => {
  const { g, p } = battle(),
    page = runtimeMap(field);
  p.x = 3.6;
  for (let i = 0; i <= sapperRules.cutTicks; i++) {
    steps(g, 1, { interact: true });
    for (const e of g.events) if (e.type === "destruction") replayDestruction(page, structuredClone(e.change));
  }
  expect(g.map.destruction!.gaps).toEqual({ belt: "blue" });
  expect(page.destruction!.gaps).toEqual({ belt: "blue" });
  const friend = g.players.find((q) => q !== p && q.team === p.team)!,
    before = p.valour ?? 0;
  g.commandOverride = (_, q) => (q === friend ? { ...idle(), x: 1, yaw: Math.PI / 2 } : idle());
  Object.assign(friend, { x: 4.6, z: 0, y: 0, hp: 100 });
  steps(g, 30);
  expect(friend.hp).toBe(100);
  expect((p.valour ?? 0) - before).toBe(20);
});

test("a bot goes round by the gap, and lays wire of his own at a quiet flag", () => {
  const { g } = battle();
  const cost = withWire(g.map, "blue")!;
  expect(cost({ x: 3, z: 0 }, { x: 9, z: 0 })).toBeGreaterThan(10);
  expect(cost.bars!({ x: 3, z: 0 }, { x: 9, z: 0 })).toBe(true);
  expect(cost.bars!({ x: 6, z: 0 }, { x: 9, z: 0 })).toBe(false);
  expect(cost({ x: 3, z: 5 }, { x: 9, z: 5 })).toBe(0);
  expect(withWire(g.map, "red")).toBeUndefined();
  g.map.destruction!.wire = { belt: true };
  g.map.destruction!.revision++;
  expect(withWire(g.map, "blue")).toBeUndefined();

  const bot = g.players.find((q) => q.id !== 0 && q.team === "blue")!;
  equipLoadout(bot, "sapper");
  g.respawn(bot);
  g.sectors.push({ id: "A", x: -8, z: 0, owner: "blue", control: 1, contested: false } as never);
  Object.assign(bot, { x: -6, z: 0, y: 0, objective: 0, target: -1 });
  g.commandOverride = (_, q) => (q === bot ? (engineerBotCommand(g, bot, idle) ?? idle()) : idle());
  steps(g, 200);
  expect(worksStanding(g, "blue", "wire")).toHaveLength(1);
  expect(bot.supplies).toBe(2);
  const laid = g.map.wireBelts!.at(-1)!;
  expect(enemyWire(laid.x, laid.z, g.map, "red")).toBe(true);
});
