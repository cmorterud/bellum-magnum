import { describe, expect, test } from "vitest";
import { WorldCollision } from "./collision-world";
import { idle, type Command } from "./command";
import { ironCommand, ironRules, strikePlate } from "./iron-rules";
import { ironOut, ironTrooperRules, putOnPlate } from "./iron-trooper";
import { dist, testYard, type MapDefinition } from "./map";
import { Game } from "./simulation";
import { valourRules, valourTiers } from "./valour";
import type { Event } from "./sim-types";

function field(options: { bots?: boolean; humans?: number[] } = {}) {
  const map: MapDefinition = { ...testYard, id: "railhead", boxes: [] };
  const g = new Game(new WorldCollision(map), true, 100000, 5, undefined, {
    map,
    teamSize: 6,
    ambientArtillery: false,
    zeroHour: false,
    ...(options.humans ? { humanPlayerIds: options.humans } : {}),
  });
  for (const q of g.players) q.protectedUntil = 0;
  if (!options.bots) g.commandOverride = () => idle();
  return { g, p: g.players[0], foe: g.players.find((q) => q.team !== g.players[0].team)! };
}
const run = (g: Game, ticks: number, c: Partial<Command> = {}) => {
  const heard: Event[] = [];
  for (let i = 0; i < ticks; i++) {
    g.step({ ...idle(), yaw: g.players[0].yaw, ...c });
    heard.push(...g.events);
  }
  return heard;
};
const phases = (heard: Event[]) => heard.flatMap((e) => (e.type === "iron" ? [e.phase] : []));

describe("the iron trooper", () => {
  test("plate stops rounds until it is shot away, and an anti-tank round goes nearly through", () => {
    const man = () => ({ plate: ironRules.plate, hp: 100, x: 0, z: 0, yaw: 0 });
    const rifle = man();
    expect(strikePlate(rifle, 100, { kind: "bullet", weapon: "SMLE Mk III" })).toBe(0);
    expect(rifle.plate).toBeCloseTo(ironRules.plate - 100 * ironRules.bullet);
    const heavy = man();
    expect(strikePlate(heavy, 120, { kind: "bullet", weapon: "Tankgewehr M1918" })).toBeGreaterThan(20);
    expect(heavy.plate).toBe(0);
    const bomb = man();
    strikePlate(bomb, 80, { kind: "grenade", weapon: "Grenade" });
    expect(bomb.plate).toBeLessThan(ironRules.plate - 80);
  });
  test("flame and a blade in the back pay it no heed; a blade from the front does", () => {
    const man = { plate: ironRules.plate, hp: 100, x: 0, z: 0, yaw: 0 };
    expect(strikePlate(man, 40, { kind: "flame", weapon: "Flamethrower" })).toBe(40);
    // Facing north (-z), with the blade to the south of him and then to the north.
    expect(strikePlate(man, 100, { kind: "melee", weapon: "Bayonet", from: { x: 0, y: 1, z: 1.5 } })).toBe(100);
    expect(strikePlate(man, 100, { kind: "melee", weapon: "Bayonet", from: { x: 0, y: 1, z: -1.5 } })).toBe(0);
    expect(man.plate).toBeCloseTo(ironRules.plate - 100 * ironRules.blade);
  });
  test("he is slow, stands upright and has no sights", () => {
    const { g, p } = field();
    putOnPlate(g, p);
    Object.assign(p, { x: -20, z: 0, y: 0 });
    run(g, 60, { x: 1, sprint: true, crouch: true, aim: true });
    expect(Math.hypot(p.vx, p.vz)).toBeLessThanOrEqual(ironRules.walk + 0.01);
    expect([p.crouched, p.prone, p.command.aim]).toEqual([false, false, false]);
    const c = { ...idle(), sprint: true };
    ironCommand({ plate: 0, hp: 100 }, c);
    expect(c.sprint).toBe(true);
  });
  test("bought with valour, one a side; beating one pays, and the next life has none", () => {
    const { g, p, foe } = field();
    const cost = valourTiers(g).find((t) => t.kind === "iron")!.cost;
    p.valour = cost;
    run(g, 1, { valour: { kind: "iron" } });
    expect([p.weapon, p.plate, p.valour]).toEqual(["machineGun", ironRules.plate, 0]);
    p.valour = cost;
    run(g, 1, { valour: { kind: "iron" } });
    expect(p.valour).toBe(cost);
    expect(ironOut(g, p.team)).toBe(p);
    p.valour = 0;
    putOnPlate(g, foe);
    foe.protectedUntil = 0;
    g.damage(foe, 1000, p.id, p.team, { kind: "artillery", weapon: "Shell" });
    const heard = [...g.events, ...run(g, 2)];
    expect(phases(heard)).toEqual(expect.arrayContaining(["broken", "down"]));
    expect(foe.downed).toBeFalsy();
    expect(p.valour).toBeGreaterThanOrEqual(valourRules.iron * 2 + valourRules.kill);
    g.respawn(foe);
    expect(foe.plate).toBeUndefined();
  });
  test("both sides see him: the other side's mark never lapses", () => {
    const { g, p } = field();
    putOnPlate(g, p);
    run(g, 200);
    expect(p.marked?.team).not.toBe(p.team);
    expect(g.tick - p.marked!.tick).toBeLessThanOrEqual(30);
  });
  test("the side with no player sends one at them, and never where both sides have players", () => {
    const sent = (humans?: number[]) => {
      const { g, foe } = field({ bots: true, humans });
      for (const q of g.players) if (q.team === foe.team) Object.assign(q, { x: 34, z: 30, y: 0, protectedUntil: Infinity });
      Object.assign(g.players[0], { x: -30, z: -30, hp: 100 });
      // The player's side would shell the bunch they stand in, and send him to ground.
      g.artillery.enabled = false;
      g.tick = ironTrooperRules.first;
      let out: number | undefined;
      for (let i = 0; i < 31 && out === undefined; i++) {
        run(g, 1);
        out = ironOut(g, foe.team)?.id;
      }
      return out === undefined ? undefined : { g, man: g.players[out] };
    };
    const boss = sent()!;
    expect(boss.man.plate).toBe(ironRules.plate);
    const from = dist(boss.man, boss.g.players[0]);
    boss.g.players[0].protectedUntil = Infinity;
    run(boss.g, 300);
    expect(dist(boss.man, boss.g.players[0])).toBeLessThan(from - 10);
    expect(sent([0, field().foe.id])).toBeUndefined();
  });
});
