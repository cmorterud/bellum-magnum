import { describe, it, expect } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import type { Projectile } from "./sim-types";
import { idle, type Command } from "./command";
import { CrouchToggle, eyeHeightOf, hitCentres, proneAmount, proneRules } from "./crouch";
import { groundHeight, industrialMap, moveOnMap, type MapDefinition } from "./map";
import { trenchMap } from "./trench-map";
import { HitHistory } from "./lag-compensation";
import { decodeSoldier, soldierSnapshot } from "./coop/soldier-snapshot";
import { readClientMessage } from "./coop/protocol";
import { loadControls } from "./controls";
import { reactionCoverCommand, braceCommand } from "./combat-reaction";

const open: MapDefinition = { ...industrialMap, boxes: [] };
function scene(map = open, humanPlayerIds = [0]) {
  const g = new Game(new WorldCollision(map), false, 5000, 12345, undefined, { map, assaults: false, humanPlayerIds });
  Object.assign(g.players[0], { x: 0, z: 0, y: 0, protectedUntil: 0 });
  return g;
}
const down = (extra: Partial<Command> = {}) => ({ ...idle(), crouch: true, prone: true, ...extra });
function lieDown(g: Game, ticks = proneRules.changeTicks + 1, extra: Partial<Command> = {}) {
  for (let i = 0; i < ticks; i++) g.step(down(extra));
}
const round = (y: number): Projectile => ({
  id: 1,
  actor: 1,
  team: "red",
  x: -10,
  y,
  z: 0,
  vx: 32,
  vy: 0,
  vz: 0,
  remaining: 60,
  bornAt: 0,
});
function enemy(g: Game) {
  const p = {
    ...g.players[0],
    id: g.players.length,
    team: "red" as const,
    x: 20,
    z: 0,
    y: 0,
    nextThink: 1e9,
    protectedUntil: 0,
    ammo: 0,
    reserve: 0,
  };
  g.players.push(p);
  g.botSettings.engagementRange = 0;
  return p;
}

describe("prone stance", () => {
  it("goes down over half a second, then lies with a low eye and counts as crouched", () => {
    const g = scene(),
      p = g.players[0];
    g.step(down());
    expect(p.prone).toBe(true);
    expect(p.crouched).toBe(true);
    expect(g.events).toContainEqual(expect.objectContaining({ type: "stance", prone: true }));
    expect(proneAmount(p, g.tick)).toBeLessThan(0.2);
    lieDown(g);
    expect(proneAmount(p, g.tick)).toBe(1);
    expect(eyeHeightOf(p)).toBeCloseTo(0.35);
  });
  it("crawls well below crouching speed and can't sprint", () => {
    const travelled = (c: Partial<Command>) => {
      const g = scene();
      lieDown(g);
      const p = g.players[0],
        from = p.x;
      for (let i = 0; i < 90; i++) g.step(down({ x: 1, ...c }));
      return (p.x - from) / 3;
    };
    expect(travelled({})).toBeCloseTo(proneRules.speed, 1);
    expect(travelled({ sprint: true })).toBeCloseTo(travelled({}), 4);
  });
  it("can't fire while going down, and fires once settled", () => {
    const g = scene(),
      p = g.players[0];
    g.step(down({ fire: true }));
    expect(g.events.some((e) => e.type === "fire")).toBe(false);
    lieDown(g);
    g.step(down({ fire: true }));
    expect(g.events.some((e) => e.type === "fire")).toBe(true);
    expect(p.prone).toBe(true);
  });
  it("gets up through a crouch when released, but not while low wire is overhead", () => {
    const wire = { id: "wire", x: 0, z: -3, w: 2.4, d: 4, h: 0.3, kind: "wire" as const, baseY: 0.7 };
    const map: MapDefinition = { ...open, boxes: [wire], buildings: [] };
    const g = scene(map),
      p = g.players[0];
    // The support walk the terrain maps use (Game's own walk on flat maps ignores stance).
    g.collision = { move: (q, d) => moveOnMap(q, d, map), ray: (a, b) => new WorldCollision(map).ray(a, b) };
    // Standing and crouched, the wire stops the soldier; flat, he passes under.
    const reach = (c: Partial<Command>, ticks: number) => {
      Object.assign(p, { x: 0, z: 0.5, vx: 0, vz: 0 });
      for (let i = 0; i < ticks; i++) g.step({ ...idle(), z: -1, ...c });
      return p.z;
    };
    expect(reach({}, 60)).toBeGreaterThan(-1.2);
    expect(reach({ crouch: true }, 60)).toBeGreaterThan(-1.2);
    expect(reach({ crouch: true, prone: true }, 120)).toBeLessThan(-2);
    // Under the wire, letting go of prone keeps him down.
    lieDown(g, 1, { prone: false, crouch: false });
    for (let i = 0; i < 30; i++) g.step(idle());
    expect(p.prone).toBe(true);
    for (let i = 0; i < 200 && p.z > -5.5; i++) g.step({ ...idle(), z: -1 });
    for (let i = 0; i < 40; i++) g.step(idle());
    expect(p.prone).toBe(false);
    expect(p.crouched).toBe(false);
  });
  it("leaves the support walk room only for a prone crown", () => {
    const box = { id: "low", x: 0, z: 1, w: 4, d: 1, h: 0.3, kind: "wire" as const, baseY: 0.7 };
    const map: MapDefinition = { ...open, boxes: [box], buildings: [] };
    const at = { x: 0, z: 0, y: 0 };
    expect(moveOnMap({ ...at, crouched: true }, { x: 0, z: 1 }, map).z).toBeLessThan(0.6);
    expect(moveOnMap({ ...at, crouched: true, prone: true }, { x: 0, z: 1 }, map).z).toBeCloseTo(1);
  });
  it("lays the hit spheres along the body: rounds over the back miss, low rounds strike", () => {
    const hit = (y: number, prone: boolean) => {
      const g = scene();
      enemy(g);
      if (prone) lieDown(g);
      g.projectiles = [round(y)];
      for (let i = 0; i < 14; i++) g.step(prone ? down() : { ...idle(), crouch: true });
      return g.players[0].hp;
    };
    expect(hit(0.9, false)).toBeLessThan(100);
    expect(hit(0.9, true)).toBe(100);
    expect(hit(0.2, true)).toBeLessThan(100);
    const p = { x: 0, y: 0, z: 0, yaw: 0, crouched: true, prone: true };
    const centres = hitCentres(p);
    expect(centres[0].z).toBeCloseTo(-proneRules.hits[0][0]);
    expect(centres.at(-1)!.z).toBeGreaterThan(0.9);
  });
  it("calls a round to the face a head hit, and one along the legs a leg hit", () => {
    const zone = (yaw: number) => {
      const g = scene();
      enemy(g);
      g.players[0].yaw = yaw;
      lieDown(g, proneRules.changeTicks + 1, { yaw });
      g.projectiles = [round(0.22)];
      let zone: string | undefined;
      for (let i = 0; i < 14; i++) {
        g.step(down({ yaw }));
        for (const e of g.events) if (e.type === "damage") zone ??= e.zone;
      }
      return zone;
    };
    // Facing the shooter (who is to the west), then lying away from him.
    expect(zone(-Math.PI / 2)).toBe("head");
    expect(zone(Math.PI / 2)).toBe("legs");
  });
  it("is rewound for co-op hits and carried in snapshots and client input", () => {
    const g = scene(),
      p = g.players[0];
    lieDown(g);
    const history = new HitHistory();
    history.record(g.tick, g.players);
    expect(history.at(g.tick)![0]).toMatchObject({ prone: true, yaw: p.yaw });
    const pose = decodeSoldier(JSON.parse(JSON.stringify(soldierSnapshot(p, g.tick))));
    expect(pose.prone).toBe(true);
    expect(pose.proneAt).toBe(p.proneAt);
    const message = readClientMessage(JSON.stringify({ type: "input", round: 1, sequence: 1, command: { ...idle(), prone: true } }));
    expect(JSON.stringify(message)).toContain('"prone":true');
  });
  it("resets on death and respawn", () => {
    const g = scene(),
      p = g.players[0];
    lieDown(g);
    g.respawn(p);
    expect(p.prone).toBe(false);
    expect(p.crouched).toBe(false);
  });
});

describe("prone controls", () => {
  it("toggles prone, kneels from prone with crouch, and gets up with Space", () => {
    const input = new CrouchToggle();
    input.pressProne();
    expect(input).toMatchObject({ prone: true, active: false });
    input.pressProne(true);
    expect(input.prone).toBe(true);
    input.press();
    expect(input).toMatchObject({ prone: false, active: true });
    input.pressProne();
    input.pressProne();
    expect(input).toMatchObject({ prone: false, active: false });
    input.pressProne();
    input.rise();
    expect(input).toMatchObject({ prone: false, active: false });
  });
  it("gives an older saved layout a free key for prone", () => {
    const saved = { ...loadControls().bindings } as Record<string, string>;
    delete saved.prone;
    const settings = loadControls({ getItem: () => JSON.stringify({ bindings: saved }) });
    expect(settings.bindings.prone).toBe("KeyX");
  });
});

describe("bots going to ground", () => {
  it("drop flat under a near blast in the open, hold still, and get up afterwards", () => {
    // No man's land on the trench front: open ground with nothing between.
    const g = scene(trenchMap, []),
      p = g.players[0];
    Object.assign(p, { x: 0, z: 2, y: groundHeight(0, 2, trenchMap) });
    p.combatReaction = {
      kind: "blast",
      tick: g.tick,
      strength: 0.9,
      from: { x: 5, y: groundHeight(5, 2, trenchMap) + 0.3, z: 2 },
      pauseUntil: g.tick + 3,
      braceUntil: g.tick + 20,
    };
    g.tick += 4 + (p.id % 6);
    expect(reactionCoverCommand(g, p)).toBeNull();
    expect(p.groundUntil).toBeGreaterThan(g.tick);
    const c = braceCommand(g, p, { ...idle(), x: 1, sprint: true });
    expect(c).toMatchObject({ prone: true, crouch: true, x: 0, z: 0, sprint: false });
    // Indoors (the fort, an airship) a bot keeps to crouching.
    const fort = scene(open, []),
      q = fort.players[0];
    q.combatReaction = { ...p.combatReaction!, tick: fort.tick };
    fort.tick += 4 + (q.id % 6);
    reactionCoverCommand(fort, q);
    expect(q.groundUntil ?? 0).toBeLessThanOrEqual(fort.tick);
    g.tick = p.groundUntil!;
    expect(braceCommand(g, p, { ...idle(), x: 1 }).prone).toBeFalsy();
  });
});
