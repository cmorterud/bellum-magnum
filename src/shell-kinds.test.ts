import { describe, expect, it } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { artilleryRules, rangingRules, requestArtillery } from "./artillery";
import { groundHeight, testYard, type MapDefinition } from "./map";
import { navalShrapnelRules, shrapnelCone, shrapnelRules, shrapnelWeight, smokeShellRules } from "./shell-kinds";
import { mapCalls } from "./artillery-map";

// Shrapnel airbursts and smoke shells (src/shell-kinds.ts).
const open: MapDefinition = {
  ...testYard,
  width: 320,
  boxes: [],
  spawn: { blue: { x: -120, z: 0 }, red: { x: 120, z: 0 } },
  scoring: "eliminations",
};
// A bot caller lays true, so the salvo comes down on the mark.
function scene() {
  const g = new Game(new WorldCollision(open), true, 5000, 777, undefined, { map: open, teamSize: 8 });
  g.bots = false;
  g.humanPlayerIds.length = 0;
  for (const [i, p] of g.players.entries()) Object.assign(p, { x: 150, z: -60 + i * 3, y: groundHeight(150, -60 + i * 3, g.map) });
  const caller = g.players.find((p) => p.team === "blue")!;
  Object.assign(caller, { x: -60, z: 0, y: groundHeight(-60, 0, g.map), protectedUntil: 0 });
  g.artillery.readyAt.red = 1e9;
  g.tick = artilleryRules.initialDelay;
  return { g, caller };
}
// A bot's call opens with a high-explosive ranging round (tested in
// src/ranging-fire.test.ts); these tests watch the salvo alone.
function salvoOnly(g: Game) {
  const m = g.artillery.missions[0];
  m.impacts.shift();
  m.impactOffsets.shift();
  delete m.sighter;
}
function fly(g: Game, ticks = artilleryRules.warning + rangingRules.botLead + artilleryRules.barrageDuration + 60) {
  const events: Game["events"] = [];
  for (let i = 0; i < ticks; i++) {
    g.step(idle());
    events.push(...g.events);
  }
  return events;
}

describe("shrapnel", () => {
  it("throws its cone forward and down, not back or up", () => {
    const at = { x: 0, y: 9, z: 0 },
      dir = { x: 0.5, y: -0.866, z: 0 };
    expect(shrapnelWeight(at, dir, { x: 5, y: 0.5, z: 0 })).toBeGreaterThan(0.4);
    expect(shrapnelWeight(at, dir, { x: -6, y: 0.5, z: 0 })).toBe(0);
    expect(shrapnelWeight(at, dir, { x: 0, y: 14, z: 0 })).toBe(0);
    expect(shrapnelWeight(at, dir, { x: 40, y: 0, z: 0 })).toBe(0);
  });
  it("bursts in the air, digs no crater and cuts down men in the open", () => {
    const { g, caller } = scene();
    const victims = g.players.filter((p) => p.team === "red").slice(0, 6);
    victims.forEach((p, i) => Object.assign(p, { x: -12 + (i % 3) * 6, z: -4 + Math.floor(i / 3) * 8, protectedUntil: 0 }));
    for (const p of victims) p.y = groundHeight(p.x, p.z, g.map);
    expect(requestArtillery(g, caller, { x: -6, z: 0, shell: "shrapnel" })).toBe(true);
    salvoOnly(g);
    expect(g.artillery.missions[0].shell).toBe("shrapnel");
    const events = fly(g);
    const bursts = events.filter((e) => e.type === "shrapnelBurst");
    expect(bursts).toHaveLength(artilleryRules.shellCount);
    for (const b of bursts) {
      const above = b.at.y - groundHeight(b.at.x, b.at.z, g.map);
      expect(above).toBeGreaterThan(shrapnelRules.height - shrapnelRules.heightSpread);
      expect(above).toBeLessThan(shrapnelRules.height + shrapnelRules.heightSpread);
    }
    expect(events.some((e) => e.type === "artilleryImpact" || e.type === "destruction")).toBe(false);
    const hurt = victims.filter((p) => p.hp < 100);
    expect(hurt.length).toBeGreaterThanOrEqual(3);
    // A bot's salvo is laid off the mark as after one ranging round, so not every man under it dies.
    expect(victims.some((p) => p.hp <= 50)).toBe(true);
  });
  it("is stopped by a roof over the men", () => {
    const roofed: MapDefinition = { ...open, boxes: [{ x: -6, z: 0, baseY: 3, w: 40, h: 0.5, d: 40, kind: "concrete" }] };
    const g = new Game(new WorldCollision(roofed), true, 5000, 777, undefined, { map: roofed, teamSize: 8 });
    g.bots = false;
    g.humanPlayerIds.length = 0;
    for (const [i, p] of g.players.entries()) Object.assign(p, { x: 150, z: -60 + i * 3, y: groundHeight(150, -60 + i * 3, g.map) });
    const caller = g.players.find((p) => p.team === "blue")!;
    Object.assign(caller, { x: -60, z: 0, y: groundHeight(-60, 0, g.map) });
    const victim = g.players.find((p) => p.team === "red")!;
    Object.assign(victim, { x: -6, z: 0, y: groundHeight(-6, 0, g.map), protectedUntil: 0 });
    g.artillery.readyAt.red = 1e9;
    g.tick = artilleryRules.initialDelay;
    expect(requestArtillery(g, caller, { x: -6, z: 0, shell: "shrapnel" })).toBe(true);
    salvoOnly(g);
    fly(g);
    expect(victim.hp).toBe(100);
  });
});

describe("naval shrapnel", () => {
  it("bursts short of the mark and sprays flat along the ground, not down", () => {
    const naval = { ...open, navalGunfire: { team: "blue" as const, guns: [{ x: -200, y: 8, z: 0 }] } };
    const v = { vx: 30, vy: -60, vz: 0 };
    const field = shrapnelCone(naval, "red", { x: 0, y: 9, z: 0 }, v);
    expect(field.dir.y).toBeLessThan(-0.8);
    const ship = shrapnelCone(naval, "blue", { x: 0, y: 9, z: 0 }, v);
    expect(ship.at.x).toBeCloseTo(-navalShrapnelRules.lead);
    expect(ship.dir.x).toBeGreaterThan(0.98);
    expect(ship.dir.y).toBeCloseTo(-Math.sin((8 * Math.PI) / 180), 3);
    // A man right under the burst is spared; one on the ground ahead of it is hit.
    expect(shrapnelWeight(ship.at, ship.dir, { x: ship.at.x, y: 0.5, z: 0 })).toBe(0);
    expect(shrapnelWeight(ship.at, ship.dir, { x: 0, y: 0.5, z: 0 })).toBeGreaterThan(0.2);
  });
});

describe("smoke shells", () => {
  it("lay a long screen of clouds and hurt no one", () => {
    const { g, caller } = scene();
    const victim = g.players.find((p) => p.team === "red")!;
    Object.assign(victim, { x: -6, z: 0, y: groundHeight(-6, 0, g.map), protectedUntil: 0 });
    // Nobody else is left to put a bullet in him.
    for (const p of g.players) if (p !== victim && p !== caller) Object.assign(p, { hp: 0, respawnAt: Infinity });
    victim.ammo = victim.reserve = caller.ammo = caller.reserve = 0;
    expect(requestArtillery(g, caller, { x: -6, z: 0, shell: "smoke" })).toBe(true);
    salvoOnly(g);
    const events = fly(g);
    expect(g.smokeClouds).toHaveLength(artilleryRules.shellCount);
    for (const c of g.smokeClouds) expect(c.expiresAt - c.bornAt).toBe(smokeShellRules.lifetime);
    expect(events.filter((e) => e.type === "smokeShellImpact")).toHaveLength(artilleryRules.shellCount);
    expect(events.some((e) => e.type === "artilleryImpact" || e.type === "destruction")).toBe(false);
    expect(victim.hp).toBe(100);
  });
  it("are offered on the map and the glasses on every artillery map", () => {
    expect(mapCalls(open)).toEqual(expect.arrayContaining(["shell", "shrapnel", "smoke"]));
  });
});
