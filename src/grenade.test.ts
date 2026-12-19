import { describe, expect, it } from "vitest";
import { Game } from "./simulation";
import { grenadeBlastRadius, grenadeFuseTicks } from "./combat-rules";
import { WorldCollision } from "./collision-world";
import type { Grenade, Event } from "./sim-types";
import { idle, type Command } from "./command";
import { industrialMap, type MapDefinition } from "./map";
// The classic, narrower Ypres layout these coordinates were written for.
import { classicTrenchMap as trenchMap } from "./classic-trench-map";
import { PlaytestLog, eventTimeline } from "./playtest";
import { grenadesFor } from "./soldier-classes";
// A rifleman's grenades: the scenes below put riflemen in the field.
const full = grenadesFor("rifleman");

const map: MapDefinition = {
  ...industrialMap,
  scoring: "eliminations",
  boxes: [],
  spawn: { blue: { x: 0, z: 0 }, red: { x: 20, z: 0 } },
};
function scene(selected = map) {
  const world = new WorldCollision(selected);
  const game = new Game({ ray: (a, b) => world.ray(a, b), move: (p) => p }, false, 600, 12345, undefined, { wounds: false, map: selected });
  game.botSettings.engagementRange = 0;
  Object.assign(game.players[0], { x: 0, y: 0, z: 0, protectedUntil: 0 });
  return game;
}
function advance(game: Game, ticks: number) {
  const events: Event[] = [];
  for (let i = 0; i < ticks; i++) {
    game.step(idle());
    events.push(...game.events);
  }
  return events;
}
function throwAndRelease(game: Game, command: Command) {
  game.step(command);
  for (let i = 0; i < 6; i++) game.step({ ...idle(), yaw: command.yaw, pitch: command.pitch, crouch: command.crouch });
}
function soldier(game: Game, x: number, team: "blue" | "red" = "red") {
  const p = {
    ...game.players[0],
    id: game.players.length,
    team,
    x,
    y: 0,
    z: 0,
    nextThink: 1e9,
    protectedUntil: 0,
  };
  game.players.push(p);
  return p;
}
function bomb(game: Game, at = { x: 0, y: 0.15, z: 0 }) {
  const grenade: Grenade = {
    ...at,
    id: ++game.grenadeSequence,
    actor: 0,
    team: "blue",
    vx: 0,
    vy: 0,
    vz: 0,
    bornAt: game.tick,
    explodeAt: game.tick + 1,
  };
  game.grenades.push(grenade);
  return grenade;
}

describe("grenades", () => {
  it("gives every soldier his class's grenades per spawn and replenishes inventory and throw state on respawn", () => {
    const game = new Game(new WorldCollision(map), true, 600, 12345, undefined, { wounds: false, map, teamSize: 25 });
    expect(game.players).toHaveLength(50);
    expect(game.players.every((p) => p.grenades === grenadesFor(p.loadout))).toBe(true);
    const p = game.players[0];
    p.grenades = 0;
    p.throwUntil = 400;
    p.nextGrenade = 400;
    game.respawn(p);
    expect(p.grenades).toBe(grenadesFor(p.loadout));
    expect(p.throwUntil).toBe(0);
    expect(p.nextGrenade).toBe(game.tick);
  });

  it("throws along the aimed yaw in a perceptible arc, bounces, and explodes exactly three seconds after release", () => {
    const game = scene();
    throwAndRelease(game, { ...idle(), grenade: true, yaw: Math.PI / 2, fire: true });
    const grenade = game.grenades[0];
    const start = { ...grenade };
    expect(game.players[0].grenades).toBe(full - 1);
    expect(game.players[0].ammo).toBe(30);
    expect(grenade.vx).toBeGreaterThan(10);
    expect(grenade.vy).toBeGreaterThan(1);
    expect(grenade.vy).toBeLessThan(3);
    expect(Math.abs(grenade.vz)).toBeLessThan(1e-6);
    expect(game.players[0].protectedUntil).toBe(0);
    advance(game, 6);
    expect(grenade.y).toBeGreaterThan(start.y);
    expect(grenade.y).toBeLessThan(start.y + 0.3);
    const events = advance(game, 9);
    expect(grenade.vy).toBeLessThan(0);
    events.push(...advance(game, 30));
    events.push(...advance(game, grenadeFuseTicks - 46));
    expect(game.grenades).toHaveLength(1);
    expect(events.some((e) => e.type === "grenadeBounce")).toBe(true);
    expect(events.some((e) => e.type === "grenadeExplosion")).toBe(false);
    game.step(idle());
    expect(game.grenades).toHaveLength(0);
    const explosion = game.events.find((e) => e.type === "grenadeExplosion");
    expect(explosion?.tick).toBe(start.bornAt + grenadeFuseTicks);
    expect(explosion?.type === "grenadeExplosion" && explosion.radius).toBe(grenadeBlastRadius);
  });

  it("limits throws to inventory/cooldown and ignores throws while dead or mantling", () => {
    const game = scene();
    throwAndRelease(game, { ...idle(), grenade: true });
    throwAndRelease(game, { ...idle(), grenade: true });
    expect(game.players[0].grenades).toBe(full - 1);
    for (let i = 0; i < full - 1; i++) {
      advance(game, 24);
      throwAndRelease(game, { ...idle(), grenade: true });
    }
    expect(game.players[0].grenades).toBe(0);
    expect(game.grenadeSequence).toBe(full);
    const p = game.players[0];
    p.grenades = 3;
    p.hp = 0;
    p.respawnAt = 1000;
    throwAndRelease(game, { ...idle(), grenade: true });
    expect(p.grenades).toBe(3);
    p.hp = 100;
    p.mantle = {
      from: { x: 0, y: 0, z: 0 },
      to: { x: 0, y: 1, z: 1 },
      edge: { x: 0, y: 1, z: 0.5 },
      yaw: 0,
      startTick: game.tick,
      endTick: game.tick + 36,
    };
    throwAndRelease(game, { ...idle(), grenade: true });
    expect(p.grenades).toBe(3);
  });

  it("sweeps against a thin wall rather than passing through it", () => {
    const selected: MapDefinition = {
      ...map,
      boxes: [{ x: 2, z: 0, w: 0.05, d: 10, h: 12, kind: "barrier" }],
    };
    const game = scene(selected);
    throwAndRelease(game, { ...idle(), grenade: true, yaw: Math.PI / 2 });
    const grenade = game.grenades[0];
    const events = advance(game, 10);
    expect(grenade.x).toBeLessThan(1.86);
    expect(grenade.vx).toBeLessThan(0);
    expect(events.some((e) => e.type === "grenadeBounce")).toBe(true);
  });

  it("releases outside a close timber panel and rebounds rather than getting stuck inside it", () => {
    const selected: MapDefinition = {
      ...map,
      boxes: [{ x: 0, z: 0, w: 0.16, d: 10, h: 4, kind: "barrier" }],
    };
    const game = scene(selected);
    game.players[0].x = -0.25;
    throwAndRelease(game, { ...idle(), grenade: true, yaw: Math.PI / 2 });
    const grenade = game.grenades[0];
    expect(grenade.x).toBeLessThan(-0.2);
    advance(game, 10);
    expect(grenade.x).toBeLessThan(-0.5);
    expect(grenade.vx).toBeLessThan(0);
  });

  it("applies radial falloff, kills once, credits enemy eliminations, protects allies and spawn protection", () => {
    const game = scene();
    game.players[0].x = -20;
    const near = soldier(game, 1),
      far = soldier(game, 5),
      outside = soldier(game, 8);
    const ally = soldier(game, 1, "blue"),
      protectedEnemy = soldier(game, 1);
    protectedEnemy.protectedUntil = 60;
    bomb(game);
    bomb(game);
    game.step(idle());
    expect(near.hp).toBe(0);
    expect(near.deaths).toBe(1);
    expect(far.hp).toBeGreaterThan(0);
    expect(far.hp).toBeLessThan(100);
    expect(outside.hp).toBe(100);
    expect(ally.hp).toBe(100);
    expect(protectedEnemy.hp).toBe(100);
    expect(game.players[0].kills).toBe(1);
    expect(game.scores.blue).toBe(1);
  });

  it("allows self damage without awarding a kill or elimination point", () => {
    const game = scene();
    bomb(game);
    game.step(idle());
    expect(game.players[0].hp).toBe(0);
    expect(game.players[0].kills).toBe(0);
    expect(game.players[0].deaths).toBe(1);
    expect(game.scores).toEqual({ blue: 0, red: 0 });
  });

  it("can lob from a front firing step into the opposing trench and damage a soldier below the parapet", () => {
    const game = scene(trenchMap);
    Object.assign(game.players[0], { x: -19, y: 0.85, z: -1 });
    const enemy = soldier(game, 23);
    enemy.z = -1;
    throwAndRelease(game, { ...idle(), yaw: Math.PI / 2, pitch: 0.6, grenade: true });
    const events = advance(game, grenadeFuseTicks);
    const explosion = events.find((e) => e.type === "grenadeExplosion");
    expect(enemy.hp, JSON.stringify(explosion)).toBeLessThan(100);
    expect(game.players[0].hp).toBe(100);
  });

  it("blocks blast damage through solid cover and trench banks but reaches occupants of the same trench", () => {
    const selected: MapDefinition = {
      ...map,
      boxes: [{ x: 2, z: 0, w: 0.4, d: 10, h: 4, kind: "barrier" }],
    };
    const game = scene(selected);
    game.players[0].x = -20;
    const enemy = soldier(game, 4);
    bomb(game);
    game.step(idle());
    expect(enemy.hp).toBe(100);
    const trench = scene(trenchMap);
    trench.players[0].x = -67;
    const behindBank = soldier(trench, 21);
    behindBank.z = -1;
    bomb(trench, { x: 16, y: 2.55, z: -1 });
    trench.step(idle());
    expect(behindBank.hp).toBe(100);
    bomb(trench, { x: 22, y: 0.15, z: -1 });
    trench.step(idle());
    expect(behindBank.hp).toBe(0);
  });

  it("keeps a released grenade alive after its thrower dies, logs it, and clears active ordnance at match end", () => {
    const game = scene();
    throwAndRelease(game, { ...idle(), grenade: true });
    const log = new PlaytestLog();
    log.recordTick(game, { ...idle(), grenade: true }, 0);
    const snapshot = game.snapshot();
    expect(snapshot.grenades).toHaveLength(1);
    snapshot.grenades[0].x = 999;
    expect(game.grenades[0].x).not.toBe(999);
    game.players[0].hp = 0;
    game.players[0].respawnAt = 1000;
    for (let i = 0; i < grenadeFuseTicks; i++) {
      game.step(idle());
      log.recordTick(game, idle(), (i + 1) / 30);
    }
    expect(log.summary().grenadesThrown).toBe(1);
    expect(log.summary().grenadeExplosions).toBe(1);
    expect(eventTimeline(log.events)).toContain("grenadeExplosion");
    const short = scene();
    short.duration = 5;
    short.step({ ...idle(), grenade: true });
    advance(short, 4);
    expect(short.phase).toBe("ended");
    expect(short.grenades).toHaveLength(0);
    expect(new Game(new WorldCollision(), false).grenades).toHaveLength(0);
  });
});

it("detonates a real thrown grenade inside either enemy trench and records damage even after its thrower dies", () => {
  for (const side of [-1, 1]) {
    const world = new WorldCollision(trenchMap);
    const g = new Game(
      { ray: (a, b) => world.ray(a, b), move: (p) => ({ x: p.x, z: p.z }) },
      false,
      600,
      12345,
      { engagementRange: 0 },
      { map: trenchMap },
    );
    const p = g.players[0];
    Object.assign(p, {
      x: side * 18,
      z: -1,
      y: 0.85,
      team: side < 0 ? "blue" : "red",
      protectedUntil: 0,
    });
    const q = {
      ...structuredClone(p),
      id: 1,
      team: (side < 0 ? "red" : "blue") as "blue" | "red",
      x: -side * 23,
      y: 0,
      nextThink: 1e9,
    };
    g.players.push(q);
    throwAndRelease(g, { ...idle(), yaw: (-side * Math.PI) / 2, pitch: 0.7, grenade: true });
    const thrown = { ...g.grenades[0] };
    expect(thrown).toBeDefined();
    p.hp = 0;
    p.respawnAt = 1000;
    const events: Event[] = [];
    for (let i = 0; i < 90; i++) {
      g.step(idle());
      events.push(...g.events);
    }
    const burst = events.find((e) => e.type === "grenadeExplosion");
    expect(burst?.tick).toBe(thrown.explodeAt);
    expect(burst?.type === "grenadeExplosion" && burst.hits.some((h) => h.target === q.id), JSON.stringify(burst)).toBe(true);
    expect(q.hp).toBeLessThan(100);
    expect(g.grenades).toHaveLength(0);
  }
});

it("prepares a human throw before releasing, consumes once at release, and starts the fuse there", () => {
  const g = scene(),
    p = g.players[0];
  p.ammo = 15;
  g.step({ ...idle(), grenade: true, fire: true, reload: true, mantle: true });
  expect(p.throwAction).toMatchObject({ startTick: 1, releaseTick: 7, released: false });
  expect(g.grenades).toHaveLength(0);
  expect(p.grenades).toBe(full);
  expect(p.ammo).toBe(15);
  expect(p.reloadAt).toBe(0);
  expect(p.hop).toBeNull();
  advance(g, 5);
  expect(g.grenades).toHaveLength(0);
  g.step({ ...idle(), yaw: Math.PI / 2 });
  expect(p.throwAction?.released).toBe(true);
  expect(p.grenades).toBe(full - 1);
  expect(g.grenades[0]).toMatchObject({ bornAt: 7, explodeAt: 97 });
  expect(g.grenades[0].vx).toBeGreaterThan(19);
  advance(g, 14);
  expect(p.grenades).toBe(full - 1);
  g.step(idle());
  expect(p.throwAction).toBeNull();
});

it("cancels an unreleased grenade on death or match end without leaving live ordnance", () => {
  const g = scene(),
    p = g.players[0];
  g.step({ ...idle(), grenade: true });
  p.hp = 0;
  p.respawnAt = 100;
  advance(g, 10);
  expect(p.throwAction).toBeNull();
  expect(p.grenades).toBe(full);
  expect(g.grenades).toHaveLength(0);
  g.respawn(p);
  expect(p.throwAction).toBeNull();
  const ended = scene();
  ended.duration = 4;
  ended.step({ ...idle(), grenade: true });
  advance(ended, 3);
  expect(ended.players[0].throwAction).toBeNull();
  expect(ended.grenades).toHaveLength(0);
});
