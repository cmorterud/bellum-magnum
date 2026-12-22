import { describe, expect, test } from "vitest";
import { WorldCollision } from "./collision-world";
import { idle, type Command } from "./command";
import { putOnPlate } from "./iron-trooper";
import { kickRules, kickTarget } from "./kick";
import { dist, groundHeight, testYard, type MapDefinition } from "./map";
import { trenchMap } from "./trench-map";
import { meleeReach, takedownTarget } from "./melee";
import { Game } from "./simulation";
import type { Event } from "./sim-types";

// One player facing east with an enemy just ahead of him, and nobody else near.
function pair(gap = 1.4, facing = Math.PI / 2) {
  const map: MapDefinition = { ...testYard, id: "railhead", boxes: [] };
  const g = new Game(new WorldCollision(map), true, 100000, 5, undefined, { map, teamSize: 2, ambientArtillery: false, zeroHour: false });
  g.commandOverride = (_, q) => ({ ...idle(), yaw: q.yaw });
  const p = g.players[0],
    foe = g.players.find((q) => q.team !== p.team)!;
  g.players.forEach((q, i) => Object.assign(q, { x: -30, z: -30 + i * 3, protectedUntil: 0 }));
  Object.assign(p, { x: 0, z: 0, y: 0, yaw: Math.PI / 2 });
  Object.assign(foe, { x: gap, z: 0, y: 0, yaw: facing });
  return { g, p, foe };
}
const run = (g: Game, ticks: number, c: Partial<Command> = {}) => {
  const heard: Event[] = [];
  for (let i = 0; i < ticks; i++) {
    g.step({ ...idle(), yaw: Math.PI / 2, ...(i ? {} : c) });
    heard.push(...g.events);
  }
  return heard;
};

describe("the kick", () => {
  test("throws a man back two metres and off his balance, with little harm in it", () => {
    const { g, p, foe } = pair(1.4, -Math.PI / 2);
    expect(kickTarget(g, p)).toBe(foe);
    const heard = run(g, 30, { kick: true });
    expect(heard.filter((e) => e.type === "kick").map((e) => (e as { phase: string }).phase)).toEqual(["start", "strike"]);
    expect(foe.hp).toBe(100 - kickRules.damage);
    expect(foe.x).toBeGreaterThan(1.4 + 1.5);
    expect(foe.x).toBeLessThan(1.4 + 4);
    expect(foe.staggerUntil).toBeGreaterThan(g.tick - 10);
    run(g, 20);
    expect([p.kick, foe.shove, foe.hop]).toEqual([undefined, undefined, null]);
  });
  test("finds nobody out of reach, behind him or on his own side", () => {
    expect(kickTarget(...(({ g, p }) => [g, p] as const)(pair(2.4)))).toBeUndefined();
    const { g, p, foe } = pair(-1.2);
    expect(kickTarget(g, p)).toBeUndefined();
    foe.x = 1.3;
    foe.team = p.team;
    expect(kickTarget(g, p)).toBeUndefined();
    expect(run(g, 20, { kick: true }).some((e) => e.type === "kick")).toBe(false);
  });
  test("over the lip of a trench he goes to the bottom of it", () => {
    const line = trenchMap.terrain!.trenchLines![0],
      s = line.sections[Math.floor(line.sections.length / 2)],
      side = [1, -1].find((k) => groundHeight(s.x + k * 4, s.z, trenchMap) > groundHeight(s.x, s.z, trenchMap) + 1)!;
    // The last step of open ground before it falls away.
    let x = s.x + side * 4;
    while (groundHeight(x - side * 0.3, s.z, trenchMap) > groundHeight(s.x + side * 4, s.z, trenchMap) - 0.4) x -= side * 0.1;
    const g = new Game(new WorldCollision(trenchMap), true, 100000, 5, undefined, { map: trenchMap, teamSize: 2, ambientArtillery: false });
    g.commandOverride = (_, q) => ({ ...idle(), yaw: q.yaw });
    const p = g.players[0],
      foe = g.players.find((q) => q.team !== p.team)!,
      yaw = (-side * Math.PI) / 2;
    const put = (q: typeof p, at: number, turn: number) =>
      Object.assign(q, { x: at, z: s.z, y: groundHeight(at, s.z, trenchMap), yaw: turn, protectedUntil: 0 });
    put(foe, x, -yaw);
    put(p, x + side * 1.3, yaw);
    const top = foe.y;
    for (let i = 0; i < 45; i++) g.step({ ...idle(), yaw, kick: i === 0 });
    expect(foe.y).toBeLessThan(top - 0.8);
  });
  test("a man in plate only rocks on his heels", () => {
    const { g, foe } = pair(1.4, -Math.PI / 2);
    putOnPlate(g, foe);
    run(g, 20, { kick: true });
    expect(foe.x).toBeCloseTo(1.4, 1);
    expect(foe.staggerUntil).toBeGreaterThan(0);
  });
  test("a slide into a man bowls him over", () => {
    const { g, p, foe } = pair(6, -Math.PI / 2);
    for (let i = 0; i < 45 && !foe.shove; i++) g.step({ ...idle(), yaw: Math.PI / 2, x: 1, sprint: true, crouch: p.x > 2 || !!p.dash });
    expect(foe.shove).toBeDefined();
    expect(foe.hp).toBe(100 - kickRules.slideDamage);
  });
});

describe("the takedown", () => {
  test("from behind, the knife: he is held, and dead in a third of a second", () => {
    const { g, p, foe } = pair(1.5);
    expect(takedownTarget(g, p)).toBe(foe);
    expect(meleeReach(g, p)).toMatchObject({ kind: "takedown", target: foe });
    run(g, 1, { melee: true });
    expect(p.melee?.kind).toBe("takedown");
    expect(foe.staggerUntil).toBeGreaterThan(g.tick);
    run(g, 11);
    expect([foe.hp, foe.downed]).toEqual([0, null]);
    expect(foe.lastDeath?.weapon).toBe("Trench knife");
  });
  test("not from the front, and plate is no help against it", () => {
    const front = pair(1.5, -Math.PI / 2);
    expect(takedownTarget(front.g, front.p)).toBeUndefined();
    run(front.g, 1, { melee: true });
    expect(front.p.melee?.kind).not.toBe("takedown");
    const { g, foe, p } = pair(1.5);
    putOnPlate(g, foe);
    run(g, 12, { melee: true });
    expect(foe.hp).toBe(0);
    expect(dist(p, foe)).toBeLessThan(1.5);
  });
});
