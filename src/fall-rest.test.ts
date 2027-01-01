import "./physics-ready.fixture";
import { describe, expect, it } from "vitest";
import * as pc from "playcanvas";
import { modelScene } from "../tools/model-scene";
import { createPhysicsWorld } from "./physics";
import { testYard } from "./map";
import { RagdollPhysics } from "./ragdoll";
import { deathImpulse, type DeathStyle } from "./death-style";
import { fallMotion } from "./render/casualties";
import { newCloak, settleCloak } from "./cloak-motion";
import { cloakLink } from "./cloak-geometry";
import { cloakLooks } from "./cloak-look";

const link = cloakLink(cloakLooks.german);

// Each way to fall, struck from eight sides, standing and running: where the body comes to rest.
function falls(style: DeathStyle, speed: number, count = 8) {
  const { r, p, destroy } = modelScene("german"),
    world = createPhysicsWorld(),
    shape = world.createShape({ type: "box", halfExtents: new pc.Vec3(40, 0.1, 40) }),
    floor = world.createBody({
      type: "static",
      mass: 0,
      shape,
      position: new pc.Vec3(0, -0.1, 0),
      rotation: new pc.Quat(),
      entity: null,
    });
  world.addBody(floor, pc.BODYGROUP_STATIC, pc.BODYGROUP_USER_1);
  const physics = new RagdollPhysics(world, { ...testYard, boxes: [] }),
    rig = r.soldiers[0],
    out: { hips: number; hem: number; stirring: number; length: number; ran: number }[] = [];
  try {
    for (let i = 0; i < count; i++) {
      p.id = 0;
      const a = (i * Math.PI * 2) / count + 0.2,
        hit = new pc.Vec3(Math.sin(a), 0, Math.cos(a)).mulScalar(7);
      Object.assign(p, { hp: 100, x: 0, y: 0, z: 0, vx: 0, vz: -speed, yaw: 0 });
      Object.assign(p.command, { sprint: speed > 5 });
      r.deathHits = new Map();
      r.ray = () => 1;
      Object.assign(rig, {
        settled: false,
        fallReady: undefined,
        deathFrom: undefined,
        deathStyle: undefined,
        runRoom: undefined,
        lowPose: undefined,
        x: 0,
        z: 0,
      });
      let z = 0;
      for (let t = 0; t < 30 + i * 2; t++) {
        z -= speed / 30;
        r.people[0].setPosition(0, 0, z);
        r.animateSoldier(p, 0, z, 1 / 30, t + 100);
      }
      Object.assign(p, { z, hp: 0 });
      r.deathHits.set(0, hit);
      Object.assign(rig, { deathStyle: style, fallReady: false });
      let age = 0;
      for (; !rig.fallReady; age++) r.poseDeathFall(p, rig, age, false);
      const pose = r.ragdollPose(p),
        { velocity, spin } = fallMotion(r, p, rig),
        shove = deathImpulse(rig.deathStyle!, hit, 0),
        doll = physics.create(pose.parts, velocity, spin);
      doll.hit(new pc.Vec3(shove.x, shove.y, shove.z), pose.parts[1].position.clone().add(new pc.Vec3(0.08, 0.08, 0)));
      const cloak = newCloak(),
        matrix = new Float32Array(16),
        legs = new Float32Array(18),
        bone = new pc.Mat4(),
        axes = (name: string) => {
          const at = doll.parts.findIndex((q) => q.name === name);
          return bone.setTRS(doll.positions[at], doll.rotations[at], pc.Vec3.ONE).data;
        };
      let hem = 0,
        stirring = 0;
      for (let step = 0; step < 360; step++) {
        physics.step(1 / 60);
        doll.read();
        // His cloak, as src/render/cloaks.ts moves it.
        matrix.set(axes("torso"));
        for (let k = 0; k < 3; k++) matrix[12 + k] -= matrix[4 + k] * 0.22 + matrix[8 + k] * 0.045;
        ["left thigh", "left calf", "right thigh", "right calf"].forEach((name, leg) => {
          const m = axes(name),
            o = (leg >> 1) * 9;
          for (let k = 0; k < 3; k++) {
            if (!(leg & 1)) legs[o + k] = m[12 + k] + m[4 + k] * 0.21;
            legs[o + 3 + (leg & 1) * 3 + k] = m[12 + k] - m[4 + k] * 0.21;
          }
        });
        const lift = Math.max(0, matrix[9]) * 0.12;
        settleCloak(cloak, matrix, link, { windX: 0, windZ: 0, ground: 0, legs, groundAt: () => lift }, 1 / 60);
        const now = Math.max(cloak.at[7], cloak.at[16]);
        if (step > 330) stirring = Math.max(stirring, Math.abs(now - hem));
        hem = now;
      }
      const at = (name: string) => doll.positions[doll.parts.findIndex((q) => q.name === name)];
      out.push({
        hips: at("pelvis").y,
        hem,
        stirring,
        // Head to the farther foot: 1.7 m laid out straight, under a metre folded up.
        length: Math.max(at("head").distance(at("left foot")), at("head").distance(at("right foot"))),
        ran: z - at("pelvis").z,
      });
      doll.destroy();
    }
  } finally {
    physics.destroy();
    destroy();
  }
  return out;
}

describe("where a killed man comes to rest", () => {
  it.each(["fall", "crumple", "spin", "sag", "doubled"] as const)("lies down from standing, never folded on his knees: %s", (style) => {
    for (const { hips, length, hem, stirring } of falls(style, 0, 4)) {
      // His cloak comes down over him and stays there, where it stood up like a tent and flapped.
      expect(hem).toBeLessThan(0.65);
      expect(stirring).toBeLessThan(0.03);
      expect(hips).toBeLessThan(0.35);
      expect(length).toBeGreaterThan(1.1);
    }
  });

  it("carries a running man on the way he was going, and lays him out flat", () => {
    for (const { hips, length, ran, hem } of falls("pitched", 7, 6)) {
      expect(hem).toBeLessThan(0.45);
      expect(hips).toBeLessThan(0.3);
      expect(length).toBeGreaterThan(1.3);
      expect(ran).toBeGreaterThan(2);
      expect(ran).toBeLessThan(8);
    }
  });
});
