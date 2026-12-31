import { test, expect } from "vitest";
import * as pc from "playcanvas";
import { weaponDesign } from "./weapon-design";
import { modelScene } from "../tools/model-scene";
import { skeleton, viewGripFrame, viewHandGeometry, type ViewHandPose } from "./view-hand";
import { gripHandGeometry } from "./hand-geometry";
import { sleeveGeometry, sleeveRadius, wristGeometry } from "./view-sleeve";
import { idle } from "./command";
import { weaponProfile, weaponProfiles } from "./weapons";

const triangles = (mesh: pc.Mesh) => {
  const indices: number[] = [];
  mesh.getIndices(indices);
  return indices.length / 3;
};

const poses: ViewHandPose[] = ["grip", "trigger", "pinch", "press", "beckon", "grenade", "plant", "cradle", "fist"];

test("each close-up hand pose is one closed skin, life size, and faces outward", () => {
  const seen = new Set<string>();
  for (const pose of poses)
    for (const side of ["left", "right"] as const) {
      const { positions, normals, indices, uvs, colors } = viewHandGeometry(side, pose);
      expect([...positions, ...normals, ...colors].every(Number.isFinite)).toBe(true);
      expect(uvs.every((v) => v >= 0 && v <= 1)).toBe(true);
      expect(colors.length / 4).toBe(positions.length / 3);
      // Closed: every edge is walked once each way. Outward: the volume is positive.
      const edges = new Map<string, number>();
      let volume = 0;
      for (let i = 0; i < indices.length; i += 3) {
        const [a, b, c] = indices.slice(i, i + 3);
        for (const [m, n] of [
          [a, b],
          [b, c],
          [c, a],
        ])
          edges.set(m < n ? `${m},${n}` : `${n},${m}`, (edges.get(m < n ? `${m},${n}` : `${n},${m}`) ?? 0) + (m < n ? 1 : -1));
        const [p, q, r] = [a, b, c].map((v) => positions.slice(v * 3, v * 3 + 3));
        volume += (p[0] * (q[1] * r[2] - q[2] * r[1]) + p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
      }
      expect([...edges.values()].every((n) => n === 0)).toBe(true);
      // A man's hand and wrist hold about half a litre.
      expect(volume).toBeGreaterThan(0.0003);
      expect(volume).toBeLessThan(0.0007);
      seen.add(positions.slice(0, 3000).join());
    }
  expect(seen.size).toBe(poses.length * 2);
});

test("the hand keeps a man's proportions", () => {
  const { positions } = viewHandGeometry("right", "plant"),
    // Width of the skin between two distances from the wrist, without the thumb.
    across = (from: number, to: number) => {
      const xs: number[] = [];
      for (let i = 0; i < positions.length; i += 3) if (-positions[i + 2] > from && -positions[i + 2] < to) xs.push(positions[i]);
      return Math.max(...xs) - Math.min(...xs);
    };
  const length = -Math.min(...positions.filter((_, i) => i % 3 === 2));
  expect(length).toBeGreaterThan(0.185);
  expect(length).toBeLessThan(0.205);
  // Across the knuckles, clear of the thumb's tip, 8.5 to 9.5 cm; the wrist two thirds of that.
  expect(across(0.108, 0.112)).toBeGreaterThan(0.075);
  expect(across(0.108, 0.112)).toBeLessThan(0.095);
  expect(across(-0.004, 0.004)).toBeGreaterThan(0.054);
  expect(across(-0.004, 0.004)).toBeLessThan(0.066);
  // The thumb ends beside the first finger's first bone, no farther.
  const { digits } = skeleton("plant");
  expect(digits[4][2].b[2]).toBeGreaterThan(digits[0][0].b[2]);
  // The wrist fills the hand's own end, whichever way it bends.
  const wrist = wristGeometry(0.36).positions;
  expect(Math.max(...wrist.filter((_, i) => i % 3 === 0))).toBeLessThan(sleeveRadius("british", 0.03) - 0.006);
});

test("other soldiers' hands are life size", () => {
  for (const side of ["left", "right"] as const) {
    const { positions, normals } = gripHandGeometry(side);
    const size = [0, 1, 2].map((k) => {
      const v = positions.filter((_, i) => i % 3 === k);
      return Math.max(...v) - Math.min(...v);
    });
    // A closed hand, wrist to knuckles, is under 15 cm any way it is measured.
    expect(Math.max(...size)).toBeLessThan(0.15);
    for (let i = 0; i < normals.length; i += 3) expect(Math.hypot(...normals.slice(i, i + 3))).toBeCloseTo(1);
  }
});

test("a grip frame is a turn, and the left hand mirrors the right", () => {
  for (const pose of poses) {
    const { x, y, z } = viewGripFrame("right", pose);
    const det = x[0] * (y[1] * z[2] - y[2] * z[1]) - x[1] * (y[0] * z[2] - y[2] * z[0]) + x[2] * (y[0] * z[1] - y[1] * z[0]);
    expect(det).toBeCloseTo(1);
  }
  const [l, r] = [viewGripFrame("left", "fist").wrist, viewGripFrame("right", "fist").wrist];
  expect(l[0]).toBeCloseTo(-r[0]);
  expect(l[1]).toBeCloseTo(r[1]);
});

test("cuffs stay in proportion: a few millimetres proud of the sleeve, no wider than the elbow", () => {
  for (const cut of ["german", "french", "british", "ottoman"] as const) {
    const cuff = sleeveRadius(cut, 0.03),
      above = sleeveRadius(cut, 0.12);
    expect(cuff - above).toBeLessThan(0.005);
    expect(cuff).toBeLessThan(sleeveRadius(cut, 0.34));
    // About 9 cm across: the old cuffs were 16 to 18.
    expect(cuff * 2).toBeLessThan(0.1);
  }
  expect(sleeveRadius("anzac", 0.03) * 2).toBeLessThan(0.06);
  const { positions, normals } = sleeveGeometry("german", 0.36);
  for (let i = 0; i < normals.length; i += 3) expect(Math.hypot(...normals.slice(i, i + 3))).toBeCloseTo(1);
  for (let i = 0; i < positions.length; i += 3) expect(Math.hypot(positions[i], positions[i + 2])).toBeLessThan(0.065);
});

test.each(["french", "german"] as const)(
  "%s first-person arms get their own hands and sleeves; the trigger hand follows the action",
  (faction) => {
    const { r, p, destroy } = modelScene(faction);
    try {
      r.createFirstPersonRig();
      const view = r.firstPersonRig,
        world = r.soldiers[0];
      for (const arm of view.arms) {
        expect(arm.elbow.findByName("wrist")).toBeTruthy();
        expect(arm.elbow.findByName("sleeve cuff")).toBeNull();
      }
      expect(world.arms[1].elbow.findByName("wrist")).toBeNull();
      // The bomb in the body's hand is not carried over into the view.
      expect(world.arms[1].elbow.findByName("held grenade")).toBeTruthy();
      expect(view.arms[1].elbow.findByName("held grenade")).toBeNull();
      const sleeve = (rig: { arms: { shoulder: pc.Entity }[] }) =>
        triangles((rig.arms[1].shoulder.findByName("upper arm") as pc.Entity).render!.meshInstances[0].mesh!);
      expect(sleeve(view)).toBeGreaterThan(sleeve(world) * 1.5);
      const poseAt = (tick: number) => {
        r.animateSoldier(p, 0, 0, 1 / 60, tick);
        r.drawFirstPerson(p, tick, 1 / 60);
        return view.hands[1].pose;
      };
      Object.assign(p, { landedAt: -1000, lastShotAt: -1000, reloadAt: 0 });
      p.command = { ...idle(), firstPerson: true };
      expect(poseAt(100)).toBe("trigger");
      p.lastShotAt = 100 - Math.round((weaponProfile(p).shotTicks * 16) / 36);
      expect(poseAt(100)).toBe("pinch");
      // The fingers are on the knob itself while the bolt is worked.
      const knob = view.rifle
        .getWorldTransform()
        .transformPoint(view.bolt.getLocalTransform().transformPoint(new pc.Vec3(...weaponDesign(p)!.boltGrip)));
      expect(view.hands[1].frame.getPosition().distance(knob)).toBeLessThan(0.002);
      Object.assign(p, { lastShotAt: -1000, reloadAt: 200 + Math.round(weaponProfiles.serviceRifle.reloadTicks / 2) });
      expect(poseAt(200)).toBe("press");
      p.reloadAt = 0;
      Object.assign(p, { throwAction: { startTick: 300, releaseTick: 306, smoke: false, released: false }, throwUntil: 321 });
      expect(poseAt(303)).toBe("grenade");
    } finally {
      destroy();
    }
  },
  // The first builds every model: 3 to 4 s on a normal CI machine, longer on a slow one.
  30_000,
);

test("the buttons on a cuff face out from it", () => {
  for (const cut of ["german", "french", "british", "ottoman"] as const)
    for (const side of ["left", "right"] as const) {
      const { positions: P, normals: N, indices } = sleeveGeometry(cut, 0.36, side);
      // The last to be put on is one button.
      for (let t = indices.length - 3 * 14 * 5; t < indices.length; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => P.slice(indices[t + k] * 3, indices[t + k] * 3 + 3)),
          [u, v] = [b.map((x, r) => x - a[r]), c.map((x, r) => x - a[r])],
          face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
          normal = N.slice(indices[t] * 3, indices[t] * 3 + 3);
        expect(face[0] * normal[0] + face[1] * normal[1] + face[2] * normal[2]).toBeGreaterThan(0);
      }
    }
});
