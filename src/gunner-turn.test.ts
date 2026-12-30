import { describe, expect, test } from "vitest";
import { WorldCollision } from "./collision-world";
import { idle, type Command } from "./command";
import { fortVauxMap } from "./fort-vaux-map";
import { gunnerOffered, gunnerRules, overheadOf, turnOf } from "./gunner-turn";
import { gunshipRules } from "./gunship";
import { groundHeight, testYard, type MapDefinition } from "./map";
import { concuss } from "./shell-shock";
import type { Event } from "./sim-types";
import { Game } from "./simulation";
import { valourRules } from "./valour";
import { trenchMap } from "./ypres-map";
import { zeppelinMap } from "./zeppelin-map";

const field = (stepTicks: 1 | 0.5 = 1, humans = [0]) => {
  const map: MapDefinition = { ...testYard, boxes: [] };
  const g = new Game(new WorldCollision(map), true, 10000, 5, undefined, {
    ...{ map, teamSize: 3, ambientArtillery: false, wounds: false, stepTicks, humanPlayerIds: humans },
  });
  g.commandOverride = () => idle();
  const me = g.players[0];
  g.players.forEach((q, i) => Object.assign(q, { x: q.team === me.team ? -30 : 20, z: i * 2 - 5, y: 0, protectedUntil: 0 }));
  me.valour = valourRules.cost;
  return { g, me, foes: g.players.filter((q) => q.team !== me.team) };
};
const run = (g: Game, ticks: number, c: (i: number) => Partial<Command> = () => ({})) => {
  const heard: Event[] = [];
  for (let i = 0; i < ticks; i++) {
    g.step({ ...idle(), yaw: g.players[0].yaw, pitch: g.players[0].pitch, ...c(i) });
    heard.push(...g.events);
  }
  return heard;
};
const up = (g: Game) => run(g, 1, () => ({ valour: true }));

describe("a turn at the aeroplane's gun", () => {
  test("only for one who has earned it, for its time, and he is back where he stood with what he had", () => {
    const { g, me } = field();
    me.valour = valourRules.cost - 1;
    up(g);
    expect(me.aloft).toBeUndefined();
    me.valour = valourRules.cost;
    Object.assign(me, { ammo: 3, reserve: 17 });
    const before = { x: me.x, z: me.z, weapon: me.weapon, weaponId: me.weaponId, loadout: me.loadout, faction: me.faction };
    const heard = up(g);
    expect(heard.some((e) => e.type === "gunner" && e.phase === "up")).toBe(true);
    expect([me.aloft, me.valour, me.weapon]).toEqual([true, 0, "machineGun"]);
    run(g, 60);
    expect(me.y - groundHeight(me.x, me.z, g.map)).toBeGreaterThan(20);
    expect(overheadOf(g, 0)?.plane.id).toBe(turnOf(g, 0)!.id);
    run(g, gunnerRules.seconds * 30 - 62);
    expect(me.aloft).toBe(true);
    run(g, 3);
    expect(me.aloft).toBeUndefined();
    expect(g.gunners).toEqual([]);
    expect({ x: me.x, z: me.z, weapon: me.weapon, weaponId: me.weaponId, loadout: me.loadout, faction: me.faction }).toEqual(before);
    expect([me.ammo, me.reserve]).toEqual([3, 17]);
    expect(Math.abs(me.y)).toBeLessThan(0.3);
  });
  test("his next life is the class he picked, before he went up or up there, and his trench club is still on him", () => {
    const { g, me } = field();
    run(g, 1);
    g.selectLoadout(me, "sapper");
    me.club = true;
    up(g);
    expect(me.pendingLoadout).toBe("sapper");
    run(g, gunnerRules.seconds * 30 + 2);
    expect([me.aloft, me.loadout, me.pendingLoadout, me.club]).toEqual([undefined, "rifleman", "sapper", true]);
    me.valour = valourRules.cost;
    up(g);
    g.selectLoadout(me, "medic");
    run(g, gunnerRules.seconds * 30 + 2);
    g.respawn(me);
    expect(me.loadout).toBe("medic");
  });
  test("she goes round the enemy at her height, one smooth step after another", () => {
    const { g, me } = field();
    up(g);
    const { plane, course } = turnOf(g, 0)!;
    expect(Math.hypot(course.at.x - 20, course.at.z)).toBeLessThan(8);
    let last = { ...plane };
    run(g, 600, () => {
      expect(Math.hypot(plane.x - last.x, plane.y - last.y, plane.z - last.z)).toBeLessThan(1);
      expect(Math.hypot(plane.x - course.at.x, plane.z - course.at.z)).toBeLessThan(gunshipRules.round.radius + 8);
      last = { ...plane };
      return {};
    });
    expect(Math.abs(me.y - plane.y)).toBeLessThan(3);
  });
  test("he shoots and bombs those below, who can do nothing to him, and earns nothing for it", () => {
    const { g, me, foes } = field();
    up(g);
    g.damage(me, 500, foes[0].id, foes[0].team);
    expect(me.hp).toBe(100);
    const aim = () => {
      const q = foes.find((f) => f.hp > 0) ?? foes[0],
        eye = me.y + 1.6;
      return { yaw: Math.atan2(q.x - me.x, me.z - q.z), pitch: Math.atan2(q.y + 1 - eye, Math.hypot(q.x - me.x, q.z - me.z)) };
    };
    const heard = run(g, 500, (i) => ({ ...aim(), fire: true, grenade: i % 40 < 2 }));
    expect(heard.filter((e) => e.type === "death" && e.killer === 0).length).toBeGreaterThan(1);
    expect(heard.filter((e) => e.type === "grenadeThrow" && e.actor === 0)).toHaveLength(gunnerRules.bombs);
    expect(turnOf(g, 0)!.bombs).toBe(0);
    expect(me.valour).toBe(0);
  });
  test("the pilot goes where he is sent", () => {
    const { g } = field();
    up(g);
    run(g, 20);
    const look = { yaw: Math.PI, pitch: -0.5 };
    const heard = run(g, 2, () => ({ ...look, interact: true }));
    expect(heard.filter((e) => e.type === "gunner" && e.phase === "order")).toHaveLength(1);
    run(g, 20);
    run(g, 2, () => ({ ...look, z: -1, x: 0 }));
    expect(turnOf(g, 0)!.course.way).toBe("high");
  });
  test("one a side, and not with the hands full, on a machine or under a roof", () => {
    const { g, me } = field(1, [0, 1, 2]);
    const mate = g.players.find((q) => q.id && q.team === me.team)!;
    mate.valour = valourRules.cost;
    g.humanPlayerIds.splice(0, 3, 0, mate.id);
    up(g);
    g.step(new Map([[mate.id, { ...idle(), valour: true }]]) as never);
    expect(mate.aloft).toBeUndefined();
    expect([trenchMap, fortVauxMap, zeppelinMap].map(gunnerOffered)).toEqual([true, false, false]);
    const other = field();
    other.me.unarmed = true;
    up(other.g);
    expect(other.me.aloft).toBeUndefined();
    expect(other.me.valour).toBe(valourRules.cost);
  });
  test("with the enemy on the place he left, or his seat given up, he comes back with his side", () => {
    const { g, me, foes } = field();
    const stood = { x: me.x, z: me.z };
    up(g);
    run(g, gunnerRules.seconds * 30 - 2, () => {
      Object.assign(foes[0], { x: stood.x + 1, z: stood.z, hp: 100 });
      return {};
    });
    run(g, 4);
    expect(me.aloft).toBeUndefined();
    expect(Math.hypot(me.x - stood.x, me.z - stood.z)).toBeGreaterThan(2);
    const gone = field();
    up(gone.g);
    gone.g.humanPlayerIds.length = 0;
    run(gone.g, 1);
    expect([gone.g.gunners.length, gone.me.aloft]).toEqual([0, undefined]);
  });
  test("a great blast on the ground under him leaves him be", () => {
    const { g, me } = field();
    up(g);
    concuss(g, me, 1, false);
    expect([me.shock ?? 0, me.concussion ?? 0, me.buriedUntil ?? 0, me.prone]).toEqual([0, 0, 0, false]);
    const ground = field();
    concuss(ground.g, ground.me, 1, false);
    expect(ground.me.concussion).toBe(1);
  });
  test("between whole ticks he goes along with her", () => {
    const { g, me } = field(0.5);
    up(g);
    run(g, 5);
    let last = { x: me.x, z: me.z };
    for (let i = 0; i < 10; i++) {
      run(g, 1);
      const step = Math.hypot(me.x - last.x, me.z - last.z);
      expect(step).toBeGreaterThan(0.1);
      expect(step).toBeLessThan(0.9);
      last = { x: me.x, z: me.z };
    }
  });
});
