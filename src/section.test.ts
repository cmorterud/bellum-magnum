import { describe, expect, test } from "vitest";
import { WorldCollision } from "./collision-world";
import { idle, type Command } from "./command";
import { dist, testYard, type MapDefinition } from "./map";
import { orderFor, sectionPart, sectionRules, sectionSize } from "./section";
import { sectionOf } from "./section-roster";
import { Game } from "./simulation";
import { trenchMap } from "./trench-map";
import type { Event, Soldier } from "./sim-types";

// Open ground, his side at his back and nobody to fight.
function field(options: { teamSize?: number; map?: MapDefinition } = {}) {
  const map: MapDefinition = options.map ?? { ...testYard, id: "railhead", boxes: [] };
  const g = new Game(new WorldCollision(map), true, 100000, 5, undefined, {
    map,
    teamSize: options.teamSize ?? 10,
    ambientArtillery: false,
    zeroHour: false,
  });
  const p = g.players[0];
  if (!options.map) {
    g.players.forEach((q, i) =>
      Object.assign(q, { x: q.team === p.team ? -24 + (i % 4) * 1.6 : 34, z: q.team === p.team ? (i % 5) * 1.6 : 40, y: 0 }),
    );
    Object.assign(p, { x: -18, z: 0, yaw: Math.PI / 2 });
    for (const q of g.players) if (q.team !== p.team) Object.assign(q, { hp: 0, respawnAt: Infinity });
  }
  return { g, p };
}
const run = (g: Game, ticks: number, c: Partial<Command> = {}) => {
  const heard: Event[] = [];
  for (let i = 0; i < ticks; i++) {
    g.step({ ...idle(), yaw: g.players[0].yaw, pitch: g.players[0].pitch, ...c, ...(i && c.order ? { order: false } : {}) });
    heard.push(...g.events);
  }
  return heard;
};
const men = (g: Game) => g.sections[0].men.map((m) => g.players[m.id]);
const ahead: Partial<Command> = { x: 1, z: 0 };

describe("a player's section", () => {
  test("five men of ten, two or more or none, shared between players", () => {
    const { g, p } = field();
    expect(sectionSize(g, p.team)).toBe(5);
    expect(sectionSize(field({ teamSize: 6 }).g, p.team)).toBe(3);
    expect(sectionSize(field({ teamSize: 3 }).g, p.team)).toBe(0);
    const own = g.players.filter((q) => q.team === p.team).map((q) => q.id);
    const shared = { players: g.players, map: g.map, bots: true, humanPlayerIds: own.slice(0, 5) };
    expect(sectionSize(shared, p.team)).toBe(0);
    expect(sectionSize({ ...shared, humanPlayerIds: own.slice(0, 2) }, p.team)).toBe(2);
  });
  test("nobody follows a man who hasn't stirred; once he moves they fall in and keep up", () => {
    const { g, p } = field();
    run(g, 60);
    expect(g.sections[0]).toBeUndefined();
    run(g, 150, ahead);
    expect(men(g)).toHaveLength(5);
    expect(men(g).every((q) => q.team === p.team && q.id !== 0)).toBe(true);
    run(g, 60);
    for (const q of men(g)) expect(dist(q, p)).toBeLessThan(9);
    // Left standing about, they go back to the war.
    run(g, sectionRules.idleTicks + 40);
    expect(men(g).every((q) => sectionPart(g, q) === undefined)).toBe(true);
  });
  test("sent to a place they go and hold it, and the same order again calls them back", () => {
    const { g, p } = field();
    run(g, 60, ahead);
    Object.assign(p, { x: 0, z: 8, yaw: Math.PI / 2, pitch: -0.1 });
    const heard = run(g, 1, { order: true });
    const order = g.sections[0].order;
    expect(order.kind).toBe("hold");
    expect(heard.some((e) => e.type === "section" && e.phase === "order")).toBe(true);
    if (order.kind === "form") return;
    run(g, 200);
    for (const q of men(g)) expect(dist(q, order)).toBeLessThan(7);
    run(g, 1, { order: true });
    expect(g.sections[0].order.kind).toBe("form");
  });
  test("pointed at a flag they storm it, and hold it once it is theirs", () => {
    const { g, p } = field();
    run(g, 60, ahead);
    const flag = g.sectors.map((s) => s).sort((a, b) => dist(b, p) - dist(a, p))[0];
    Object.assign(p, { x: flag.x - 24, z: flag.z, yaw: Math.PI / 2, pitch: 0.04 });
    for (const q of men(g)) Object.assign(q, { x: p.x - 3, z: p.z + (q.id % 5), path: [], nextThink: 0 });
    run(g, 1, { order: true });
    expect(g.sections[0].order).toMatchObject({ kind: "storm", sector: flag.id });
    run(g, 700);
    expect(g.sectors.find((s) => s.id === flag.id)!.owner).toBe(p.team);
    expect(g.sections[0].order).toMatchObject({ kind: "hold", sector: flag.id });
  });
  test("a dead man is gone and a stranger takes his place; the living earn stripes", () => {
    const { g } = field();
    run(g, 60, ahead);
    const lost = men(g)[0],
      before = men(g).map((q) => q.id);
    g.damage(lost, 1000, -1, null);
    if (lost.hp > 0) g.damage(lost, 1000, -1, null);
    run(g, 30, ahead);
    expect(sectionOf(g, lost.id)).toBeUndefined();
    expect(men(g)).toHaveLength(4);
    run(g, sectionRules.replaceTicks + 30, { x: 0, z: 0, aim: true });
    expect(men(g)).toHaveLength(5);
    expect(before).not.toContain(men(g)[4].id);
    const heard = run(g, sectionRules.stripeTicks, { aim: true });
    expect(heard.some((e) => e.type === "section" && e.phase === "stripe")).toBe(true);
    expect(g.sections[0].men[0].stripes).toBe(1);
  });
  test("down, he has one of them on the way at once", () => {
    const { g, p } = field();
    run(g, 60, ahead);
    g.settingsOf(p.team);
    p.protectedUntil = 0;
    g.damage(p, p.hp, g.players.find((q) => q.team !== p.team)!.id, p.team === "blue" ? "red" : "blue", {
      kind: "bullet",
      weapon: "Rifle",
      zone: "legs",
    });
    expect(p.downed).toBeTruthy();
    run(g, 12);
    const rescuer = g.players[p.downed!.rescuer!];
    expect(men(g)).toContain(rescuer);
    run(g, 400);
    expect(p.downed).toBeNull();
    expect(p.hp).toBeGreaterThan(0);
  });
  test("pinned, one of them puts smoke in front of him", () => {
    const { g, p } = field();
    run(g, 60, ahead);
    const enemy = g.players.find((q) => q.team !== p.team)!;
    p.hp = 40;
    p.recentDamage = [
      { kind: "bullet", weapon: "Rifle", from: { x: p.x + 30, y: 1.5, z: p.z }, source: enemy.id, tick: g.tick, damage: 60 },
    ];
    for (const q of men(g)) q.botSmokeReadyAt = 0;
    const heard = run(g, 60);
    const thrown = heard.find((e) => e.type === "smokeThrow");
    expect(thrown && men(g).some((q: Soldier) => q.id === (thrown as { actor: number }).actor)).toBe(true);
  });
  test("in a trench they file after him", () => {
    const { g, p } = field({ map: trenchMap, teamSize: 12 });
    for (let i = 0; i < 240; i++) run(g, 1, { x: 0, z: i % 120 < 60 ? 1 : -1 });
    expect(men(g).length).toBe(5);
    const close = men(g).filter((q) => q.hp > 0 && dist(q, p) < 14).length;
    expect(close).toBeGreaterThanOrEqual(3);
  });
  test("pointed at a wall top, they hold the ground short of it", () => {
    const wall = { id: "wall", x: 0, z: 0, w: 2, d: 12, h: 2, color: "#777", kind: "masonry" as const };
    const { g, p } = field({ map: { ...testYard, id: "railhead", boxes: [wall] } });
    for (const q of g.players) Object.assign(q, { x: q.team === p.team ? -24 : 34, z: (q.teamIndex % 6) * 1.6, y: 0 });
    Object.assign(p, { x: -18, z: 0, yaw: Math.PI / 2, pitch: 0 });
    for (const q of g.players) if (q.team !== p.team) Object.assign(q, { hp: 0, respawnAt: Infinity });
    run(g, 40, ahead);
    run(g, 1, { order: true });
    const order = g.sections[0].order;
    expect(order.kind).toBe("hold");
    if (order.kind === "form") return;
    expect(order.x).toBeLessThan(-1.5);
    expect(order.x).toBeGreaterThan(-4);
    run(g, 200);
    for (const q of men(g)) expect(dist(q, order)).toBeLessThan(7);
  });
  test("they go over the top after him, where no walk crosses the parapet", () => {
    const { g, p } = field({ map: trenchMap, teamSize: 12 });
    for (let i = 0; i < 30; i++) run(g, 1, { x: 0, z: i % 20 < 10 ? 1 : -1 });
    for (const q of g.players) if (q.team !== p.team) Object.assign(q, { hp: 0, respawnAt: Infinity });
    // In the open between the lines, moving a little so that they follow.
    Object.assign(p, { x: -20, z: 0, y: 0 });
    const members = men(g);
    let crossed = 0;
    for (let i = 0; i < 1500 && crossed < 3; i++) {
      run(g, 1, { x: 0, z: i % 60 < 30 ? 0.3 : -0.3 });
      crossed = members.filter((q) => q.hp > 0 && dist(q, p) < 12).length;
    }
    expect(crossed).toBeGreaterThanOrEqual(3);
  });
  test("looking at the sky calls them in", () => {
    const { g, p } = field();
    run(g, 60, ahead);
    expect(orderFor(g, p, 0, 1).kind).toBe("form");
  });
});
