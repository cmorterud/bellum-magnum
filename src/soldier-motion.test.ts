import { test, expect } from "vitest";
import * as pc from "playcanvas";
import { modelScene } from "../tools/model-scene";
import { deathFall, deathFallRules, throwBody } from "./soldier-presentation";
import { idle } from "./command";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { testYard } from "./map";

test("a human throw winds the body up with the grenade in hand, then comes through", () => {
  const { p, destroy } = modelScene("german");
  try {
    Object.assign(p, { throwAction: { startTick: 100, releaseTick: 106, smoke: false, released: false }, throwUntil: 121 });
    const windUp = throwBody(p, 105)!;
    expect(windUp.held).toBe(true);
    expect(windUp.twist).toBeLessThan(-20);
    expect(windUp.shoulder).toBeGreaterThan(160);
    p.throwAction!.released = true;
    const through = throwBody(p, 112)!;
    expect(through.held).toBe(false);
    expect(through.twist).toBeGreaterThan(0);
    expect(through.shoulder).toBeLessThan(90);
    expect(throwBody(p, 121)).toBeNull();
    // One thrown with no wind-up before it starts from the cocked pose.
    Object.assign(p, { throwAction: null, throwUntil: 215 });
    expect(throwBody(p, 200)!.shoulder).toBeGreaterThan(200);
    expect(throwBody(p, 214)!.weight).toBeLessThan(0.1);
  } finally {
    destroy();
  }
});

test("a death fall buckles away from the hit, and a distant body goes on to lie flat", () => {
  const fromFront = deathFall(deathFallRules.fallTicks, { x: 0, z: 7 });
  expect(fromFront.fallen).toBe(true);
  expect(fromFront.lying).toBe(false);
  expect(fromFront.pitch).toBeGreaterThan(20);
  expect(fromFront.knee).toBeLessThan(-80);
  expect(deathFall(deathFallRules.fallTicks, { x: 0, z: -7 }).pitch).toBeLessThan(-20);
  expect(Math.sign(deathFall(10, { x: 5, z: 0 }).twist)).toBe(1);
  expect(deathFall(4, { x: 0, z: 7 }).fallen).toBe(false);
  const flat = deathFall(deathFallRules.fallTicks + deathFallRules.lieTicks, { x: 0, z: 7 });
  expect(flat.lying).toBe(true);
  expect(Math.abs(flat.pitch)).toBeGreaterThan(70);
  // No known shooter: a forward slump, never NaN.
  expect(Number.isFinite(deathFall(8, { x: 0, z: 0 }).pitch)).toBe(true);
});

test("the torso leans with the aim while the rifle keeps the exact aim pitch", () => {
  const { r, p, destroy } = modelScene("french");
  try {
    const rig = r.soldiers[0];
    for (const pitch of [0.6, -0.5]) {
      Object.assign(p, { pitch, landedAt: -1000 });
      p.command = { ...idle(), aim: true, pitch };
      for (let tick = 100; tick < 160; tick++) r.animateSoldier(p, 0, 0, 1 / 60, tick);
      const torso = rig.upper.forward,
        barrel = rig.rifle.forward;
      const elevation = (v: pc.Vec3) => Math.asin(v.y / v.length());
      expect(Math.sign(elevation(torso))).toBe(Math.sign(pitch));
      expect(Math.abs(elevation(torso))).toBeGreaterThan(0.1);
      expect(Math.abs(elevation(barrel) - pitch)).toBeLessThan(0.1);
    }
  } finally {
    destroy();
  }
});

test("a dying soldier holds its ragdoll back until the fall has played", () => {
  const { r, p, destroy } = modelScene("german");
  try {
    const rig = r.soldiers[0];
    r.deathHits = new Map([[0, new pc.Vec3(0, 0, 7)]]);
    rig.fallReady = false;
    r.poseDeathFall(p, rig, 6, false);
    expect(rig.fallReady).toBe(false);
    expect(rig.body.getLocalPosition().y).toBeLessThan(0.94);
    r.poseDeathFall(p, rig, deathFallRules.fallTicks, false);
    expect(rig.fallReady).toBe(true);
    const settled = rig.body.getLocalPosition().clone();
    r.poseDeathFall(p, rig, deathFallRules.fallTicks + 30, false);
    expect(rig.body.getLocalPosition().equals(settled)).toBe(true);
  } finally {
    destroy();
  }
});

test("a bot winds up before he throws, looks where he means to throw it, and throws as hard as he meant", () => {
  const g = new Game(new WorldCollision(testYard), true, 1000, 7, undefined, { map: testYard, teamSize: 4, ambientArtillery: false }),
    bot = g.players.find((p) => !g.humanPlayerIds.includes(p.id) && p.hp > 0)!;
  Object.assign(bot, { grenades: 2, nextGrenade: 0, throwUntil: 0, throwAction: null, prone: false });
  let order = true;
  g.commandOverride = (_, p) => (p === bot ? { ...idle(), yaw: order ? 1 : 2.5, pitch: 0, grenade: order, throwSpeed: 9 } : idle());
  g.step(idle());
  order = false;
  expect(bot.throwAction).toMatchObject({ released: false, speed: 9 });
  expect(g.grenades).toHaveLength(0);
  for (let i = 0; i < 5; i++) g.step(idle());
  expect(g.grenades).toHaveLength(0);
  g.step(idle());
  expect(g.grenades).toHaveLength(1);
  const { vx, vy, vz } = g.grenades[0];
  expect(Math.hypot(vx, vy, vz)).toBeGreaterThan(8);
  expect(Math.hypot(vx, vy, vz)).toBeLessThan(9.5);
  expect(Math.atan2(vx, -vz)).toBeCloseTo(1, 1);
});
