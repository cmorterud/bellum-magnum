import { describe, expect, it } from "vitest";
import { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { pathfind } from "./navigation";
import type { Soldier } from "./sim-types";
import { idle, type Command } from "./command";
import { testYard, dist, type MapDefinition } from "./map";
import { boundMover, contactRules, holdStance, holdsUnderContact } from "./bot-contact";
import { unstick, unstickRules } from "./bot-unstick";
import { villageMap } from "./village-map";
import { planVillageMove, supportRing } from "./village-tactics";
import { dominationRules } from "./domination";
import { squadOf } from "./squads";
import { fortVauxMap } from "./fort-vaux-map";

const open = (map: MapDefinition = { ...testYard, boxes: [] }, teamSize = 10) => {
  const g = new Game({ ray: () => 1, move: (p) => ({ x: p.x, z: p.z }) }, true, 1800, 12345, undefined, {
    map,
    teamSize,
    assaults: false,
    humanPlayerIds: [],
    ambientArtillery: false,
  });
  g.artillery.enabled = false;
  return g;
};

describe("contact drill", () => {
  it("fights close enemies on the old footwork and holds only at range", () => {
    const g = open();
    const p = g.players.find((q) => q.id !== 0 && !boundMover(g, q))!;
    expect(holdsUnderContact(g, p, contactRules.close - 1)).toBe(false);
    expect(holdsUnderContact(g, p, contactRules.close + 10)).toBe(true);
    expect(holdsUnderContact(g, p, Infinity)).toBe(false);
  });

  it("splits a squad in contact into a half that moves and a half that holds, swapping each bound", () => {
    const g = open();
    const p = g.players.find((q) => q.id !== 0 && q.team === "blue")!;
    const s = squadOf(g, p)!;
    s.contact = { x: 0, y: 1, z: 0, tick: g.tick, enemy: 0, building: null };
    const members = s.members.map((id) => g.players[id]);
    const movers = () => members.filter((q) => boundMover(g, q)).length;
    expect(movers()).toBeGreaterThan(0);
    expect(movers()).toBeLessThan(members.length);
    const before = members.map((q) => boundMover(g, q));
    s.bound = s.bound ? 0 : 1;
    expect(members.map((q) => boundMover(g, q))).toEqual(before.map((m) => !m));
  });

  it("pins a suppressed mover in place, and keeps gun crews, the fort and capture the flag on their own orders", () => {
    const g = open();
    const p = g.players.find((q) => q.id !== 0 && boundMover(g, q))!;
    expect(holdsUnderContact(g, p, 30)).toBe(false);
    p.suppression = contactRules.moverSuppression + 0.1;
    expect(holdsUnderContact(g, p, 30)).toBe(true);
    p.mountedGun = 1;
    expect(holdsUnderContact(g, p, 30)).toBe(false);
    const fort = open(fortVauxMap, 6);
    const q = fort.players.find((r) => r.id !== 0 && !boundMover(fort, r))!;
    expect(holdsUnderContact(fort, q, 30)).toBe(false);
  });

  it("sends the men taking an uncontested flag in under the others' fire", () => {
    const g = open();
    const p = g.players.find((q) => q.id !== 0 && !boundMover(g, q))!;
    p.villagePlan = {
      objective: 0,
      goal: g.sectors[0],
      approach: null,
      capture: true,
      cover: 0,
      until: 1e9,
      revision: 0,
      progress: p,
      progressAt: 0,
    };
    g.sectors[0].contested = false;
    expect(holdsUnderContact(g, p, 30)).toBe(false);
    g.sectors[0].contested = true;
    expect(holdsUnderContact(g, p, 30)).toBe(true);
  });

  it("gets low to hold: crouched, and flat on open ground when the enemy is far", () => {
    const g = open();
    const p = g.players[1];
    const c: Command = { ...idle(), x: 1, z: 0, sprint: true };
    holdStance(g, p, c, 30);
    expect([c.x, c.z, c.sprint, c.crouch]).toEqual([0, 0, false, true]);
    // The test yard has no open terrain: crouch, don't lie down.
    expect(c.prone).toBeFalsy();
    expect(p.mode).toBe("Holding the line");
  });

  it("stops a bot at range where it stands, aiming, on its squad's turn to hold", () => {
    const g = open(undefined, 1);
    const [enemy, p] = g.players;
    Object.assign(enemy, { x: 50, y: 0, z: 0, hp: 1e6, protectedUntil: 0 });
    Object.assign(p, { x: 20, y: 0, z: 0, nextThink: 1e9, protectedUntil: 0, aimMotion: { tick: 0, from: 1, to: 1, duration: 6 } });
    g.sectors[p.objective] = { ...g.sectors[p.objective], x: 60, z: 0 };
    p.path = [
      { x: 40, z: 0 },
      { x: 60, z: 0 },
    ];
    g.botSettings.awareness = false;
    g.tick = 31;
    expect(boundMover(g, p)).toBe(false);
    const c = botCommand(g, p);
    expect(p.target).toBe(0);
    expect(Math.hypot(c.x, c.z)).toBe(0);
    expect(c.aim).toBe(true);
  });
});

describe("posts round a flag", () => {
  const village = () =>
    new Game(new WorldCollision(villageMap), true, 1800, 12345, undefined, {
      map: villageMap,
      humanPlayerIds: [],
      ambientArtillery: false,
    });
  const plan = (g: Game, p: Soldier) => planVillageMove(g, p, (a, b) => pathfind(a, b, g.map));

  it("keeps one defender in a contested flag's circle and puts the rest on posts round it", () => {
    // The railway bridge, out of doors: a flag in a hall is held from all its rooms.
    const g = village(),
      at = g.sectors.findIndex((s) => s.id === "F");
    const flag = g.sectors[at];
    Object.assign(flag, { owner: "blue", control: 1, contested: true });
    const soldiers = g.players.filter((p) => p.team === "blue" && p.weapon !== "machineGun").slice(0, 6);
    for (const p of soldiers) {
      p.objective = at;
      g.tick++;
      plan(g, p);
    }
    expect(soldiers.filter((p) => p.villagePlan?.capture)).toHaveLength(1);
  });

  it("only the men taking the flag stand in its circle on open ground", () => {
    const g = new Game(new WorldCollision(villageMap), true, 1800, 12345, undefined, {
      map: villageMap,
      humanPlayerIds: [],
      ambientArtillery: false,
    });
    // The ring of outer posts is laid out where the map has terrain.
    expect(supportRing.radii.every((r) => r > dominationRules.radius)).toBe(true);
    const flag = g.sectors[1];
    Object.assign(flag, { owner: "red", control: -1, contested: false });
    const soldiers = g.players.filter((p) => p.team === "blue").slice(0, 10);
    // A tick each: one tick's planning budget does not cover ten new posts.
    for (const p of soldiers) {
      p.objective = 1;
      g.tick++;
      plan(g, p);
    }
    const planned = soldiers.filter((p) => p.villagePlan);
    expect(planned.length).toBeGreaterThan(5);
    expect(g.map.terrain).toBeTruthy();
    for (const p of planned.filter(
      (q) => !q.villagePlan!.capture && q.villagePlan!.window === undefined && q.villagePlan!.goal.y === undefined,
    ))
      expect(dist(p.villagePlan!.goal, flag)).toBeGreaterThan(dominationRules.radius);
  });
});

describe("unstick", () => {
  it("steps a bot pressing into a wall off to the side once it has stood still a while, then lets it plan again", () => {
    const wall = { x: 2, z: 0, w: 1, d: 6, h: 3, kind: "building" as const };
    const g = open({ ...testYard, boxes: [wall] }, 1);
    const p = g.players[1];
    Object.assign(p, { x: 0.9, y: 0, z: 0, hp: 100 });
    p.path = [{ x: 6, z: 0 }];
    const push = (): Command => ({ ...idle(), x: 1, z: 0 });
    let c = push();
    for (let i = 0; i <= unstickRules.ticks; i++) {
      g.tick++;
      c = unstick(g, p, push());
    }
    // Straight on is the wall: the step goes round it.
    expect(Math.abs(c.z)).toBeGreaterThan(0.5);
    expect(p.path).toEqual([]);
    // The step carries on for a while even with no route.
    g.tick++;
    const next = unstick(g, p, idle());
    expect(next.z).toBeCloseTo(c.z);
  });

  it("steps a routeless defender off toward a firing step still far away, and leaves one at its step alone", async () => {
    const { trenchMap } = await import("./trench-map");
    const { firingPosition } = await import("./combat-rules");
    const g = new Game(new WorldCollision(trenchMap), true, 1800, 12345, undefined, {
      map: trenchMap,
      humanPlayerIds: [],
      ambientArtillery: false,
      zeroHour: false,
    });
    const p = g.players.find((q) => q.team === "red" && firingPosition(g, q))!;
    const station = firingPosition(g, p)!;
    // At the step with no route: that is his post.
    Object.assign(p, { x: station.x, z: station.z, path: [], target: -1, mode: "Firing step" });
    for (let i = 0; i <= unstickRules.ticks * 2; i++) {
      g.tick++;
      expect(unstick(g, p, idle())).toEqual(idle());
    }
    // Far from it with no route: he steps off rather than stand for good.
    Object.assign(p, { x: station.x + 30, z: station.z, path: [], target: -1, mode: "Firing step" });
    expect(dist(p, station)).toBeGreaterThan(unstickRules.stationFar);
    let c = idle();
    for (let i = 0; i <= unstickRules.ticks + 4; i++) {
      g.tick++;
      c = unstick(g, p, idle());
    }
    expect(Math.hypot(c.x, c.z)).toBeGreaterThan(0.5);
  });

  it("leaves a bot alone that is meant to stand still", () => {
    const g = open(undefined, 1);
    const p = g.players[1];
    p.path = [{ x: 6, z: 0 }];
    for (let i = 0; i <= unstickRules.ticks * 2; i++) {
      g.tick++;
      expect(unstick(g, p, idle())).toEqual(idle());
    }
  });
});
