import { describe, expect, it } from "vitest";
import { mantleLanding, groundHeight } from "./map";
import { Game } from "./simulation";
import { TestCollision } from "./collision-world";
import { mantleBodyYaw, mantleLookLimit, mantlePosition, mantleFootLift } from "./movement";
import { idle } from "./command";
import { wrapAngle } from "./engine/vec";
import { decodeSoldier, soldierSnapshot } from "./coop/soldier-snapshot";
// The classic, narrower Ypres layout these coordinates were written for.
import { classicTrenchMap as trenchMap } from "./classic-trench-map";

function scene() {
  const game = new Game(
    new TestCollision(trenchMap),
    false,
    300,
    12345,
    undefined,
    { map: trenchMap },
  );
  Object.assign(game.players[0], { x: -18.5, y: 0, z: -27, yaw: Math.PI / 2 });
  return { game, p: game.players[0] };
}

describe("terrain mantle", () => {
  it("climbs out, suppresses firing, lands on the bank, and logs both phases", () => {
    const { game, p } = scene();
    const events = [], startingAmmo = p.ammo;
    game.step({ ...idle(), yaw: Math.PI / 2, mantle: true, fire: true });
    events.push(...game.events);
    expect(p.mantle).not.toBeNull();
    expect(p.ammo).toBe(startingAmmo);
    expect(p.y).toBe(0);
    const endTick = p.mantle!.endTick;
    while (game.tick < endTick) {
      game.step({ ...idle(), fire: true });
      events.push(...game.events);
      expect(
        p.y + (p.mantle ? mantleFootLift(p.mantle, game.tick) : 0),
      ).toBeGreaterThanOrEqual(groundHeight(p.x, p.z, trenchMap) - 0.001);
    }
    expect(p.mantle).toBeNull();
    expect(p.x).toBeGreaterThan(-18);
    expect(p.y).toBeCloseTo(2.4);
    expect(
      events.filter((e) => e.type === "mantle").map((e) => e.phase),
    ).toEqual(["start", "end"]);
    expect(
      events.filter((e) => e.type === "fire" && e.tick < endTick),
    ).toHaveLength(0);
  });

  it("walks back off the bank during mantle cooldown and resets falling on respawn", () => {
    const { game, p } = scene();
    game.step({ ...idle(), yaw: Math.PI / 2, mantle: true });
    while (p.mantle) game.step(idle());
    const landed = game.tick, cooldown = p.nextMantle,
      events = [];
    for (let i = 0; i < 35; i++) {
      game.step({ ...idle(), x: -1, yaw: -Math.PI / 2 });
      events.push(...game.events);
    }
    const start = events.find((e) => e.type === "fall" && e.phase === "start");
    // A short cooldown: the next climb is ready a fifth of a second after landing.
    expect(start).toBeDefined();
    expect(cooldown - landed).toBeLessThanOrEqual(6);
    expect(events.some((e) => e.type === "fall" && e.phase === "land")).toBe(
      true,
    );
    expect(events.some((e) => e.type === "mantle")).toBe(false);
    expect(p.mantle).toBeNull();
    expect(p.fall).toBeNull();
    expect(p.x).toBeLessThan(-18);
    expect(p.y).toBe(0);
    Object.assign(p, { x: -17.9, y: 2.4, vx: 0, vz: 0 });
    for (let i = 0; i < 8; i++) game.step({ ...idle(), x: -1 });
    expect(p.fall).not.toBeNull();
    game.respawn(p);
    expect(p.fall).toBeNull();
    expect(p.mantle).toBeNull();
    expect(p.y).toBe(groundHeight(p.x, p.z, trenchMap));
  });

  it("rejects distant banks, solid cover, and an obstructed head/torso sweep", () => {
    expect(
      mantleLanding({ x: -21, z: -27 }, { x: 1, z: 0 }, trenchMap),
    ).toBeNull();
    const map = {
      ...trenchMap,
      boxes: [
        ...trenchMap.boxes,
        { x: -17, z: -27, w: 2, d: 2, h: 1, kind: "sandbag" as const },
      ],
    };
    expect(mantleLanding({ x: -18.5, z: -27 }, { x: 1, z: 0 }, map)).toBeNull();
    const { game, p } = scene();
    game.collision.ray = () => 0.5;
    game.step({ ...idle(), yaw: Math.PI / 2, mantle: true });
    expect(p.mantle).toBeNull();
    expect(p.x).toBe(-18.5);
    expect(game.events.some((e) => e.type === "mantle")).toBe(false);
  });

  it("climbs quickly and keeps moving through every key, with no stops", () => {
    const { game, p } = scene();
    game.step({ ...idle(), yaw: Math.PI / 2, mantle: true });
    const m = p.mantle!;
    // A 2.4 m trench wall: about three quarters of a second, not 1.2 s.
    expect(m.endTick - m.startTick).toBeLessThanOrEqual(24);
    const speeds: number[] = [];
    for (let tick = m.startTick + 0.5; tick < m.endTick; tick += 0.5) {
      const a = mantlePosition(m, tick - 0.25), b = mantlePosition(m, tick + 0.25);
      speeds.push(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * 60);
    }
    // The old path eased to a dead stop at each of its keys.
    expect(Math.min(...speeds.slice(2))).toBeGreaterThan(1);
  });

  it("carries a run-up into the climb and out onto the bank", () => {
    const { game, p } = scene();
    Object.assign(p, { vx: 4.5, vz: 0 });
    game.step({ ...idle(), x: 1, yaw: Math.PI / 2, mantle: true });
    const m = p.mantle!;
    expect(m.entry!.x).toBeCloseTo(4.5);
    // Still moving on the next tick, not parked at the foot of the wall.
    game.step({ ...idle(), x: 1, yaw: Math.PI / 2 });
    expect(p.x).toBeGreaterThan(-18.5 + 0.1);
    while (p.mantle) game.step({ ...idle(), x: 1, yaw: Math.PI / 2 });
    expect(p.vx).toBeGreaterThan(3);
    const x = p.x;
    game.step({ ...idle(), x: 1, yaw: Math.PI / 2 });
    expect((p.x - x) * 30).toBeGreaterThan(3);
    // Keys released at the top, the carry dies within a step.
    const still = scene();
    still.game.step({ ...idle(), yaw: Math.PI / 2, mantle: true });
    while (still.p.mantle) still.game.step(idle());
    expect(still.p.vx).toBeLessThan(1.5);
  });

  it("lets the eye look around mid-climb without snapping at either end", () => {
    const { game, p } = scene();
    // Climbing the way the keys point, while looking off to one side.
    game.step({ ...idle(), x: 1, yaw: Math.PI / 2 + 0.4, mantle: true });
    const m = p.mantle!;
    expect(m.yaw).toBeCloseTo(Math.PI / 2);
    // The view stays where the player looked, not swung onto the climb's heading.
    expect(p.yaw).toBeCloseTo(Math.PI / 2 + 0.4);
    game.step({ ...idle(), yaw: Math.PI / 2 - 0.5 });
    expect(p.yaw).toBeCloseTo(Math.PI / 2 - 0.5);
    // Held within reach of the heading (winding kept).
    game.step({ ...idle(), yaw: Math.PI / 2 + 4 * Math.PI + 3 });
    expect(wrapAngle(p.yaw - m.yaw)).toBeCloseTo(mantleLookLimit);
    expect(p.yaw).toBeGreaterThan(4 * Math.PI);
    while (p.mantle) game.step({ ...idle(), yaw: Math.PI / 2 + 0.3 });
    expect(p.yaw).toBeCloseTo(Math.PI / 2 + 0.3);
    // The body turns onto the climb and back to the look, never in one frame.
    let last = mantleBodyYaw(m, 1, m.startTick);
    expect(last).toBeCloseTo(1);
    for (let tick = m.startTick; tick <= m.endTick; tick += 0.25) {
      const yaw = mantleBodyYaw(m, 1, tick);
      expect(Math.abs(yaw - last)).toBeLessThan(0.12);
      last = yaw;
    }
    expect(last).toBeCloseTo(1);
  });

  it("sends the carried pace to a co-op guest with the climb", () => {
    const { game, p } = scene();
    Object.assign(p, { vx: 4 });
    game.step({ ...idle(), x: 1, yaw: Math.PI / 2, mantle: true });
    const seen = decodeSoldier(JSON.parse(JSON.stringify(soldierSnapshot(p, game.tick))));
    expect(seen.mantle).toEqual(p.mantle);
    expect(mantlePosition(seen.mantle!, game.tick + 5)).toEqual(mantlePosition(p.mantle!, game.tick + 5));
  });
});

