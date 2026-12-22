import { describe, expect, it } from "vitest";
import { classicTrenchMap } from "./classic-trench-map";
import { WorldCollision } from "./collision-world";
import { idle, type Command } from "./command";
import { decodeSoldier, localSoldierSnapshot, soldierSnapshot } from "./coop/soldier-snapshot";
import { walkStep } from "./coop/prediction";
import { dashRules } from "./dash";
import { dashPose, slideLean } from "./dash-pose";
import { groundHeight, industrialMap, type MapDefinition } from "./map";
import { Game } from "./simulation";
import type { Event } from "./sim-types";

const open: MapDefinition = { ...industrialMap, boxes: [] };
function scene(map = open, at = { x: 0, z: 0 }) {
  const g = new Game(new WorldCollision(map), false, 5000, 12345, undefined, { map, assaults: false, humanPlayerIds: [0] });
  Object.assign(g.players[0], { ...at, y: groundHeight(at.x, at.z, map), protectedUntil: 0 });
  return g;
}
const run = (extra: Partial<Command> = {}): Command => ({ ...idle(), x: 1, yaw: Math.PI / 2, sprint: true, ...extra });
const steps = (g: Game, n: number, c: Command) => {
  const events: Event[] = [];
  for (let i = 0; i < n; i++) {
    g.step(structuredClone(c));
    events.push(...g.events);
  }
  return events;
};

describe("slides", () => {
  it("throws a sprinting player into a slide, then leaves him crouched", () => {
    const g = scene(),
      p = g.players[0];
    steps(g, 30, run());
    const x = p.x;
    const events = steps(g, 1, run({ crouch: true }));
    expect(p.dash?.kind).toBe("slide");
    expect(p.crouched).toBe(true);
    expect(events).toContainEqual(expect.objectContaining({ type: "dash", kind: "slide", actor: 0 }));
    expect(p.vx).toBeGreaterThan(8);
    steps(g, dashRules.slideTicks, run({ crouch: true }));
    expect(p.dash).toBeUndefined();
    expect(p.crouched).toBe(true);
    expect(p.x - x).toBeGreaterThan(4);
    expect(p.x - x).toBeLessThan(6.5);
    // Resting: standing up and going down again at once only crouches.
    steps(g, 3, run());
    steps(g, 1, run({ crouch: true }));
    expect(p.dash).toBeUndefined();
  });

  it("only crouches from a walk, or with the sights up", () => {
    const g = scene(),
      p = g.players[0];
    steps(g, 30, run({ sprint: false }));
    steps(g, 1, run({ sprint: false, crouch: true }));
    expect(p.crouched && !p.dash).toBe(true);
  });

  it("lets him fire on the way and springs out of it with Space", () => {
    const g = scene(),
      p = g.players[0];
    steps(g, 30, run());
    steps(g, 4, run({ crouch: true }));
    const ammo = p.ammo;
    steps(g, 1, run({ crouch: true, fire: true }));
    expect(p.ammo).toBe(ammo - 1);
    expect(p.dash).toBeDefined();
    steps(g, 1, run({ mantle: true }));
    expect(p.dash).toBeUndefined();
    expect(p.hop).not.toBeNull();
    expect(p.crouched).toBe(false);
  });

  it("stops against a wall", () => {
    const wall = { ...open, boxes: [{ x: 9, z: 0, w: 1, d: 12, h: 3, kind: "stone" }] } as unknown as MapDefinition;
    const g = scene(wall),
      p = g.players[0];
    steps(g, 30, run());
    steps(g, dashRules.slideTicks - 4, run({ crouch: true }));
    expect(p.x).toBeLessThan(8.5);
    expect(p.dash).toBeUndefined();
  });

  it("is a player's move: bots keep their plain crouch", () => {
    const g = scene();
    g.players.push({ ...structuredClone(g.players[0]), id: g.players.length, x: 0, z: 6 });
    const bot = g.players.at(-1)!;
    g.commandOverride = () => run({ crouch: g.tick > 40 });
    steps(g, 60, idle());
    expect(bot.dash).toBeUndefined();
  });
});

describe("dives", () => {
  it("throws him flat through the air onto his belly", () => {
    const g = scene(),
      p = g.players[0];
    steps(g, 30, run());
    const x = p.x,
      floor = p.y;
    steps(g, 1, run({ crouch: true, prone: true }));
    expect(p.dash?.kind).toBe("dive");
    let peak = 0;
    for (let i = 0; i < 12; i++) {
      steps(g, 1, run({ crouch: true, prone: true }));
      peak = Math.max(peak, p.y - floor);
      expect(p.prone).toBe(true);
    }
    expect(peak).toBeGreaterThan(0.25);
    steps(g, 20, run({ crouch: true, prone: true }));
    expect(p.dash).toBeUndefined();
    expect(p.prone).toBe(true);
    expect(p.y).toBeCloseTo(floor, 3);
    expect(p.x - x).toBeGreaterThan(3.5);
  });

  it("carries over the lip and down into a trench", () => {
    const g = scene(classicTrenchMap, { x: -34, z: -27 }),
      p = g.players[0];
    let x = -34;
    // The first lip east of here: open ground dropping by a trench's depth.
    while (groundHeight(x, -27, classicTrenchMap) - groundHeight(x + 1.5, -27, classicTrenchMap) < 0.9 && x < 30) x += 0.25;
    expect(x).toBeLessThan(30);
    Object.assign(p, { x: x - 6, y: groundHeight(x - 6, -27, classicTrenchMap) });
    const top = groundHeight(x, -27, classicTrenchMap);
    for (let i = 0; i < 60 && p.x < x - 1.5; i++) steps(g, 1, run());
    steps(g, 45, run({ crouch: true, prone: true }));
    expect(p.prone).toBe(true);
    expect(p.dash).toBeUndefined();
    expect(p.y).toBeLessThan(top - 0.8);
  });
});

describe("dashes online", () => {
  it("are walked by the page exactly as the room walks them", () => {
    for (const prone of [false, true]) {
      const g = scene(),
        p = g.players[0];
      steps(g, 30, run());
      const page = decodeSoldier(
        JSON.parse(JSON.stringify(soldierSnapshot(p, g.tick))),
        JSON.parse(JSON.stringify(localSoldierSnapshot(p))),
      );
      const movement = { tick: g.tick, map: g.map, collision: g.collision, rain: g.rain, rainSince: g.rainSince };
      for (let i = 0; i < 45; i++) {
        const c = run({ crouch: true, prone, z: 0.4 });
        g.step(structuredClone(c));
        walkStep(movement, page, c);
        expect(Math.hypot(page.x - p.x, page.y - p.y, page.z - p.z)).toBeLessThan(1e-6);
        expect(page.dash?.kind).toBe(p.dash?.kind);
      }
      expect(p.dash).toBeUndefined();
    }
  });
});

describe("dash pose", () => {
  it("rides low with a boot out, and eases into the crouch it ends in", () => {
    const p = { dash: { kind: "slide" as const, startTick: 0, until: 24, x: 1, z: 0 }, pitch: 0, id: 0, mountedGun: undefined };
    const mid = dashPose(p, 10)!,
      end = dashPose(p, dashRules.slideTicks)!;
    expect(mid.bodyY).toBeLessThan(0.3);
    expect(mid.legs[0].knee).toBeGreaterThan(-20);
    expect(end.bodyY).toBeCloseTo(0.39, 2);
    expect(slideLean(p, 10)).toBe(1);
    expect(slideLean(p, 24)).toBe(0);
    expect(dashPose({ ...p, dash: undefined }, 10)).toBeNull();
  });
});
