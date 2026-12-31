import { describe, expect, it } from "vitest";
import { Entity, Vec3 } from "playcanvas";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import type { V3 } from "./engine/vec";
import { testYard, type MapDefinition } from "./map";
import { eyeHeightOf } from "./crouch";
import { weaponAim } from "./recoil";
import { infantryMuzzleVelocity } from "./weapon-stats";
import { firstPersonView, sighted, viewDirection, viewToWorld, weaponPullback } from "./player-view";

const map: MapDefinition = { ...testYard, boxes: [] };
function scene() {
  const g = new Game(new WorldCollision(map), false, 600, 12345, undefined, { map });
  g.players.splice(1);
  Object.assign(g.players[0], { x: 0, y: 0, z: 0, protectedUntil: 0 });
  return g;
}

describe("first-person sight and projectile alignment", () => {
  it("puts camera-local points in the actual camera basis through yaw, pitch, recoil and crouch", () => {
    const p = scene().players[0];
    for (const yaw of [-2.1, 0, 1.5])
      for (const pitch of [-0.8, 0, 0.7])
        for (const crouched of [false, true]) {
          Object.assign(p, { yaw, pitch, crouched, recoilPitch: 0.03, recoilYaw: -0.01 });
          const aim = weaponAim(p),
            dir = viewDirection(aim.yaw, aim.pitch);
          const camera = new Entity();
          camera.setPosition(p.x, p.y + eyeHeightOf(p), p.z);
          camera.lookAt(p.x + dir.x, p.y + eyeHeightOf(p) + dir.y, p.z + dir.z);
          const local = new Vec3(0.18, -0.0875, -1.02);
          const actual = camera.getWorldTransform().transformPoint(local);
          const calculated = viewToWorld(p, local);
          expect(actual.distance(new Vec3(calculated.x, calculated.y, calculated.z))).toBeLessThan(0.00001);
          camera.destroy();
        }
  });

  it("converges actual traveling rounds on the center sight ray at near and distant surfaces", () => {
    for (const weapon of ["rifle", "serviceRifle", "machineGun"] as const)
      for (const range of [3, 20, 55])
        for (const crouched of [false, true]) {
          const g = scene(),
            p = g.players[0];
          Object.assign(p, { weapon, crouched, yaw: 0.7, pitch: 0.2, recoilPitch: 0.025, recoilYaw: -0.009 });
          p.command = { ...idle(), firstPerson: true, aim: true };
          const aim = weaponAim(p),
            dir = viewDirection(aim.yaw, aim.pitch);
          const eye = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z };
          const plane = { x: eye.x + dir.x * range, y: eye.y + dir.y * range, z: eye.z + dir.z * range };
          const dot = (v: { x: number; y: number; z: number }) => v.x * dir.x + v.y * dir.y + v.z * dir.z;
          g.collision = {
            move: (v) => v,
            ray: (a, b) => {
              const t = (dot(plane) - dot(a)) / (dot(b) - dot(a));
              return t >= 0 && t < 1 ? t : 1;
            },
          };
          // A light machine gun wanders even aimed (src/lmg-rules.ts): take
          // the draw at the middle of its cone.
          if (weapon === "machineGun") g.random = () => 0;
          g.fire(p);
          const shot = g.projectiles[0];
          expect(shot).toBeDefined();
          const travel = (dot(plane) - dot(shot)) / dot({ x: shot.vx, y: shot.vy, z: shot.vz });
          expect(
            Math.hypot(shot.x + shot.vx * travel - plane.x, shot.y + shot.vy * travel - plane.y, shot.z + shot.vz * travel - plane.z),
          ).toBeLessThan(0.00001);
          expect(Math.hypot(shot.vx, shot.vy, shot.vz)).toBeCloseTo(infantryMuzzleVelocity);
        }
  });

  it("stops at close cover below the sight instead of spawning a round beyond the bank", () => {
    const selected = { ...map, boxes: [{ x: 0, z: -0.75, w: 2, d: 0.1, h: 1.61, kind: "barrier" as const }] };
    const g = new Game(new WorldCollision(selected), false, 600, 12345, undefined, { map: selected });
    g.players.splice(1);
    const p = g.players[0];
    Object.assign(p, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, weapon: "serviceRifle" });
    p.command = { ...idle(), firstPerson: true, aim: true };
    g.fire(p);
    expect(g.projectiles).toHaveLength(0);
    expect(g.events.some((e) => e.type === "impact" && !e.hit)).toBe(true);
  });

  it("uses sights from either preferred view, retains first person while throwing, and restores a death view", () => {
    const g = scene(),
      p = g.players[0];
    expect(firstPersonView(p)).toBe(false);
    p.command.aim = true;
    expect(sighted(p, g.tick)).toBe(true);
    p.command.aim = false;
    expect(firstPersonView(p)).toBe(false);
    g.step({ ...idle(), firstPerson: true, grenade: true });
    expect(firstPersonView(p)).toBe(true);
    expect(sighted(p, g.tick)).toBe(false);
    for (let i = 0; i < 6; i++) g.step({ ...idle(), firstPerson: true });
    const bomb = g.grenades[0];
    expect(Math.atan2(bomb.vy, Math.hypot(bomb.vx, bomb.vz))).toBeCloseTo(0.1);
    expect(bomb.y).toBeGreaterThan(p.y + eyeHeightOf(p));
    p.hp = 0;
    expect(firstPersonView(p)).toBe(false);
  });
});

// A parapet: earth 0.6-1.0 m ahead (+z forward is -z here), its top 1.55 m.
function parapetRay(top: number) {
  const min = { x: -5, y: -5, z: -1.0 },
    max = { x: 5, y: top, z: -0.6 };
  return (a: V3, b: V3) => {
    let t0 = 0,
      t1 = 1;
    for (const k of ["x", "y", "z"] as const) {
      const d = b[k] - a[k];
      if (Math.abs(d) < 1e-9) {
        if (a[k] < min[k] || a[k] > max[k]) return 1;
        continue;
      }
      let lo = (min[k] - a[k]) / d,
        hi = (max[k] - a[k]) / d;
      if (lo > hi) [lo, hi] = [hi, lo];
      t0 = Math.max(t0, lo);
      t1 = Math.min(t1, hi);
      if (t0 > t1) return 1;
    }
    return t0;
  };
}

describe("weapon pullback over a parapet", () => {
  const eye = { x: 0, y: 1.65, z: 0 },
    forward = { x: 0, y: 0, z: -1 };
  // In the sights the muzzle sits 1.1 m out, 8.75 cm under the eye's line.
  const muzzle = { x: 0, y: 1.65 - 0.0875, z: -1.1 };

  it("keeps the sights steady when the eye clears the lip the barrel meets", () => {
    for (const lipBelowEye of [0.03, 0.06, 0.105]) {
      const ray = parapetRay(1.65 - lipBelowEye);
      // From the hip the rifle still draws back off the bank...
      expect(weaponPullback(eye, muzzle, forward, ray, 0)).toBeGreaterThan(0.3);
      // ...but aimed over it, the muzzle lifts over the lip instead.
      expect(weaponPullback(eye, muzzle, forward, ray, 1)).toBe(0);
    }
  });

  it("still pulls the rifle back when the eye's own line meets cover", () => {
    const ray = parapetRay(1.7);
    expect(weaponPullback(eye, muzzle, forward, ray, 1)).toBeCloseTo(1.1 - 0.6 + 0.06, 2);
  });
});
