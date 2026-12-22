import { describe, expect, it } from "vitest";
import * as pc from "playcanvas";
import { stepViewWeight, viewWeight, viewWeightRules, type ViewWeightInput } from "./view-weight";
import { modelScene } from "../tools/model-scene";
import { idle } from "./command";
import { armLengths } from "./weapons";

const still: ViewWeightInput = { yaw: 0, pitch: 0, vx: 0, vz: 0, airborne: false, landedAt: -1000, tick: 0, ads: 0 };
const dt = 1 / 60;
function run(frames: (i: number) => Partial<ViewWeightInput>, count: number, state = viewWeight()) {
  return Array.from({ length: count }, (_, i) => stepViewWeight(state, { ...still, tick: i, ...frames(i) }, dt));
}
describe("first-person weight", () => {
  it("rests at zero, starts at rest and doesn't lurch on a respawn cut", () => {
    const poses = run(() => ({}), 30);
    for (const pose of poses) expect(Object.values(pose).every((v) => v === 0)).toBe(true);
    const state = viewWeight();
    run(() => ({ yaw: 0 }), 5, state);
    expect(stepViewWeight(state, { ...still, yaw: 2.5 }, dt)).toMatchObject({ yaw: 0, x: 0 });
  });
  it("trails a fast turn, swings back past centre when it stops, then settles", () => {
    const turn = 3,
      poses = run((i) => ({ yaw: Math.min(i, 18) * turn * dt }), 180);
    const during = poses[17];
    expect(during.yaw).toBeGreaterThan(1); // a turn to the right leaves the weapon pointing back left
    expect(during.yaw).toBeLessThanOrEqual(viewWeightRules.maxTurnLag * 1.3);
    expect(during.x).toBeLessThan(0);
    expect(Math.min(...poses.slice(18, 60).map((p) => p.yaw))).toBeLessThan(-0.1);
    expect(Math.abs(poses.at(-1)!.yaw)).toBeLessThan(0.05);
  });
  it("carries the weapon forward and dips it when a run stops", () => {
    // The simulation eases velocity toward the command by 24 % a tick (30 Hz).
    let v = 6.2;
    const poses = run((i) => {
      if (i >= 30 && i % 2 === 0) v *= 0.76;
      return { vz: -(i < 30 ? 6.2 : v) };
    }, 240);
    const carry = Math.min(...poses.slice(30, 70).map((p) => p.z));
    expect(carry).toBeLessThan(-0.015);
    expect(carry).toBeGreaterThanOrEqual(-viewWeightRules.maxSurge * 1.3);
    expect(Math.min(...poses.slice(30, 70).map((p) => p.pitch))).toBeLessThan(-1);
    expect(Math.abs(poses.at(-1)!.z)).toBeLessThan(0.002);
  });
  it("dips the eye and weapon on landing, harder after a longer drop, and keeps the sights true", () => {
    const land = (air: number, ads = 0) => run((i) => ({ airborne: i < air, landedAt: i >= air ? air : -1000, ads }), air + 90);
    const hop = land(12),
      drop = land(40);
    const lowest = (poses: ReturnType<typeof land>, key: "eye" | "y") => Math.min(...poses.map((p) => p[key]));
    expect(lowest(hop, "eye")).toBeLessThan(-0.01);
    expect(lowest(drop, "eye")).toBeLessThan(lowest(hop, "eye"));
    expect(lowest(drop, "y")).toBeLessThan(-0.02);
    expect(Math.abs(drop.at(-1)!.eye)).toBeLessThan(0.003);
    const aimed = land(40, 1);
    for (const pose of aimed)
      expect([pose.x, pose.y, pose.z, pose.pitch, pose.yaw, pose.roll].every((v) => Math.abs(v) < 1e-12)).toBe(true);
    expect(lowest(aimed, "eye")).toBeLessThan(-0.01);
  });
});

describe("first-person mantle hands", () => {
  it("plants both hands on the ledge with the rifle out of view, then gives the rifle back its left hand", () => {
    const { r, p, g, destroy } = modelScene("british");
    try {
      r.createFirstPersonRig();
      const rig = r.firstPersonRig,
        rest = rig.supportHand.getLocalPosition().clone();
      Object.assign(p, {
        command: { ...idle(), firstPerson: true },
        mantle: {
          from: { x: 0, y: 0, z: 0 },
          to: { x: 0, y: 1.1, z: -0.9 },
          edge: { x: 0, y: 1.1, z: -0.6 },
          yaw: 0,
          startTick: 100,
          endTick: 130,
        },
      });
      r.drawFirstPerson(p, 112, dt);
      expect(rig.root.enabled).toBe(true);
      expect(rig.rifle.getLocalPosition().y).toBeLessThan(-2);
      const wrists = [0, 1].map((i) => rig.arms[i].elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -armLengths.forearm, 0)));
      // Ahead and either side of the eye, low in the frame but inside it.
      for (const [i, w] of wrists.entries()) {
        const eye = w.clone().sub(r.camera.getPosition());
        expect(eye.z).toBeLessThan(-0.4);
        expect(eye.x * (i ? 1 : -1)).toBeGreaterThan(0.08);
        expect(-eye.y / -eye.z).toBeGreaterThan(0.15);
        expect(-eye.y / -eye.z).toBeLessThan(Math.tan((35 * Math.PI) / 180));
      }
      for (const [i, w] of wrists.entries()) expect(rig.hands[i].skin.getPosition().distance(w)).toBeLessThan(1e-4);
      p.mantle = null;
      r.animateSoldier(p, 0, 0, dt, 140);
      r.drawFirstPerson(p, 140, dt);
      expect(rig.supportHand.getLocalPosition().distance(rest)).toBeLessThan(1e-6);
      expect(rig.rifle.getLocalPosition().y).toBeGreaterThan(-1);
      void g;
    } finally {
      destroy();
    }
  });
});
