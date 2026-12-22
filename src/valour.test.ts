import { describe, expect, test } from "vitest";
import { idle } from "./command";
import { WorldCollision } from "./collision-world";
import { fortVauxMap } from "./fort-vaux-map";
import { testYard, type MapDefinition } from "./map";
import { trenchMap } from "./trench-map";
import { zeppelinMap } from "./zeppelin-map";
import { Game } from "./simulation";
import { strafePlane, strafeRules } from "./strafe-path";
import { strafeOffered, strafeWeapon } from "./strafing-run";
import { earnValour, valourCap, valourReady, valourRules, valourTiers } from "./valour";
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
  test("it stops at the dearest reward, survives death, and is gone in a new battle", () => {
    const g = field(),
      p = g.players[0];
    for (let i = 0; i < 20; i++) earnValour(g, 0, "capture");
    expect(p.valour).toBe(valourCap(g));
    g.damage(p, 500, -1, null);
    g.respawn(p);
    expect(p.valour).toBe(valourCap(g));
    expect(field().players[0].valour ?? 0).toBe(0);
  });
  test("a seat handed back to a bot loses it", () => {
    const g = field();
    g.players[3].valour = 200;
    step(g);
    expect(g.players[3].valour).toBeUndefined();
  });
  test("a trench gun with a full belt, and only for one who has earned it", () => {
    const g = field(),
      p = g.players[0];
    step(g, 1, { valour: { kind: "trenchGun" } });
    expect(p.weapon).not.toBe("shotgun");
    p.valour = 320;
    const heard = step(g, 1, { valour: { kind: "trenchGun" } });
    expect([p.weapon, p.reserve, p.valour]).toEqual(["shotgun", valourRules.shells, 20]);
    expect(heard.some((e) => e.type === "valour" && e.phase === "spend")).toBe(true);
    // The next life has the kit he chose.
    g.damage(p, 500, -1, null);
    g.respawn(p);
    expect(p.weapon).not.toBe("shotgun");
  });
  test("the best reward he can pay for is the one offered", () => {
    const g = field(),
      p = g.players[0],
      [gun, strafe] = valourTiers(g);
    expect(valourReady(g, p)).toBeUndefined();
    p.valour = gun.cost;
    expect(valourReady(g, p)?.kind).toBe("trenchGun");
    p.valour = strafe.cost;
    expect(valourReady(g, p)?.kind).toBe("strafe");
  });
});

describe("the strafing run", () => {
  const range = () => {
    const g = field(),
      p = g.players[0];
    p.valour = 700;
    return { g, p };
  };
  const order = { kind: "strafe" as const, x: 20, z: 0, yaw: Math.PI / 2 };
  test("kills men on the line, for the caller, after its warning; not those beside it, nor friends", () => {
    const { g, p } = range(),
      [on, off] = enemies(g),
      friend = g.players.find((q) => q.id && q.team === p.team)!;
    for (const [q, x, z] of [
      [on, 20, 0],
      [off, 20, 12],
      [friend, 24, 0.5],
    ] as const)
      Object.assign(q, { x, z });
    const heard: Event[] = [];
    for (let i = 0; i < strafeRules.warning + 60; i++) {
      heard.push(...step(g, 1, i ? {} : { valour: order }));
      if (i === strafeRules.warning - 5) expect(on.hp).toBe(100);
    }
    expect(p.valour).toBeLessThan(150);
    const hits = heard.filter((e) => e.type === "damage" && e.weapon === strafeWeapon);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((e) => e.type === "damage" && e.actor === on.id && e.source === p.id)).toBe(true);
    expect(on.hp <= 0 || !!on.downed).toBe(true);
    expect(off.hp).toBe(100);
    expect(friend.hp).toBe(100);
  });
  test("one at a time for a side, within reach, and refused off the battlefield", () => {
    const { g, p } = range();
    step(g, 1, { valour: { ...order, x: 140 } });
    step(g, 1, { valour: { ...order, x: Number.NaN } });
    expect(g.strafes).toHaveLength(0);
    step(g, 1, { valour: order });
    expect(g.strafes).toHaveLength(1);
    p.valour = 700;
    step(g, 1, { valour: order });
    expect([g.strafes.length, p.valour]).toEqual([1, 700]);
  });
  test("the fighter flies one smooth path: no jumps, never into the ground", () => {
    const { g } = range();
    step(g, 1, { valour: order });
    const run = g.strafes[0];
    let last = strafePlane(run, run.start - strafeRules.approach)!;
    for (let t = run.start - strafeRules.approach + 1; t <= run.end + strafeRules.approach; t++) {
      const at = strafePlane(run, t)!;
      expect(Math.hypot(at.x - last.x, at.y - last.y, at.z - last.z)).toBeLessThan(3);
      expect(Math.abs((at.y - last.y) * 30 - at.vy)).toBeLessThan(4);
      expect(at.y - run.y).toBeGreaterThanOrEqual(strafeRules.height - 0.01);
      last = at;
    }
  });
  test("no fighter under a roof or beside an airship, and there the plate comes after the trench gun", () => {
    for (const map of [trenchMap, fortVauxMap, zeppelinMap]) {
      const kinds = valourTiers({ map }).map((t) => t.kind);
      expect(kinds).toEqual(strafeOffered(map) ? ["trenchGun", "strafe", "iron"] : ["trenchGun", "iron"]);
    }
    expect([trenchMap, fortVauxMap, zeppelinMap].map(strafeOffered)).toEqual([true, false, false]);
  });
});
