import { expect, test } from "vitest";
import * as pc from "playcanvas";
import { modelScene } from "../tools/model-scene";
import { downedFallDrop, downedFallRules, downedPose, haul, haulTicks, limpTicks, rescuerPose } from "./downed-pose";
import { deathFrame, deathTimeline } from "./death-sequence";
import { redeployTicks } from "./offensive";
import { idle } from "./command";
import { jointPose } from "./render/casualties";

type Scene = ReturnType<typeof modelScene>;
const headOf = ({ r }: Scene) => (r.people[0].findByName("head") as pc.Entity).getPosition().y - r.people[0].getPosition().y;
const down = (since: number) => ({
  since,
  bleedUntil: since + 750,
  wound: { kind: "bullet", weapon: "Rifle", source: 1, tick: since, damage: 85 },
  team: null,
  giveUp: 0,
});
// Puts the soldier down at tick 100 and gives the head's height each tick after.
function goDown(scene: Scene, ticks: number, prone = false) {
  const { r, p } = scene,
    rig = r.soldiers[0];
  r.deathHits = new Map([[0, new pc.Vec3(0, 0, 7)]]);
  rig.downedFrom = { ...jointPose(rig), since: 100, prone };
  Object.assign(p, { hp: 20, prone: false, crouched: false, downed: down(100) });
  const heads: number[] = [];
  for (let tick = 100; tick <= 100 + ticks; tick++) {
    r.animateSoldier(p, 0, 0, 1 / 30, tick);
    r.poseCasualtyCare({ players: [p] }, p, rig, tick, 1 / 30);
    heads.push(headOf(scene));
  }
  return heads;
}
const rises = (heads: number[]) => Math.max(...heads.slice(1).map((h, i) => h - heads[i]));

test("a wounded man goes down from where he stood, without a jump, onto the ground", () => {
  const scene = modelScene("british");
  try {
    const { r, p } = scene;
    p.command = idle();
    for (let tick = 60; tick < 100; tick++) r.animateSoldier(p, 0, 0, 1 / 30, tick);
    const before = headOf(scene),
      heads = goDown(scene, downedFallRules.ticks + 10);
    expect(Math.abs(heads[0] - before)).toBeLessThan(0.02);
    expect(rises(heads)).toBeLessThan(0.04);
    // No tick drops him further than a fall of that length could.
    expect(Math.max(...heads.slice(1).map((h, i) => heads[i] - h))).toBeLessThan(0.25);
    expect(heads.at(-1)!).toBeLessThan(0.8);
  } finally {
    scene.destroy();
  }
});

test("a prone man hit rolls onto his back without sitting up", () => {
  const scene = modelScene("british");
  try {
    const { r, p } = scene,
      rig = r.soldiers[0];
    Object.assign(p, { prone: true, crouched: true, proneAt: 0, command: idle() });
    r.animateSoldier(p, 0, 0, 1 / 30, 99);
    r.poseCasualtyCare({ players: [p] }, p, rig, 99, 1 / 30);
    expect(Math.max(...goDown(scene, downedFallRules.ticks, true))).toBeLessThan(0.85);
  } finally {
    scene.destroy();
  }
});

for (const lieDown of [false, true])
  test(`out of health on the ground he goes limp and never gets up (${lieDown ? "far" : "near"})`, () => {
    const scene = modelScene("german");
    try {
      const { r, p } = scene,
        rig = r.soldiers[0];
      p.command = idle();
      const lying = goDown(scene, 60).at(-1)!;
      Object.assign(p, { hp: 0, downed: null });
      Object.assign(rig, { lowPose: "back", deathFrom: undefined, fallReady: false, settled: false });
      const heads = [lying];
      for (let age = 0; age <= limpTicks.fall + limpTicks.lie; age++) {
        r.poseDeathFall(p, rig, age, lieDown);
        heads.push(headOf(scene));
        if (age < limpTicks.fall) expect(rig.fallReady).toBe(false);
      }
      expect(Math.abs(heads[1] - lying)).toBeLessThan(0.01);
      expect(Math.max(...heads)).toBeLessThan(lying + 0.05);
      // On his back, the pack under him.
      expect(heads.at(-1)!).toBeLessThan(0.45);
      expect(rig.fallReady).toBe(true);
      expect(rig.settled).toBe(true);
    } finally {
      scene.destroy();
    }
  });

test("a man killed crouching doesn't straighten up to fall", () => {
  const scene = modelScene("german");
  try {
    const { r, p } = scene,
      rig = r.soldiers[0];
    Object.assign(p, { crouched: true, command: idle() });
    for (let tick = 60; tick < 100; tick++) r.animateSoldier(p, 0, 0, 1 / 30, tick);
    const hips = rig.body.getLocalPosition().y;
    expect(hips).toBeLessThan(0.8);
    r.deathHits = new Map([[0, new pc.Vec3(0, 0, 7)]]);
    for (let age = 0; age <= 16; age++) {
      r.poseDeathFall(p, rig, age, false);
      expect(rig.body.getLocalPosition().y).toBeLessThanOrEqual(hips + 1e-6);
    }
  } finally {
    scene.destroy();
  }
});

test("the eye goes down with the body and, dying, sinks onto the back inside the redeploy", () => {
  expect(downedFallDrop(-1)).toBe(0);
  expect(downedFallDrop(downedFallRules.ticks)).toBeCloseTo(1);
  for (let age = 1; age <= 40; age++) expect(downedFallDrop(age)).toBeGreaterThanOrEqual(downedFallDrop(age - 1));
  expect(deathTimeline("limp", true).lift).toBeLessThanOrEqual(redeployTicks);
  expect(Math.abs(deathFrame("limp", 40, 1, true).roll)).toBeLessThan(30);
  expect(deathFrame("limp", 40, 1, true).pitch).toBeGreaterThan(0.3);
});

test("a fallen man's skin, built once standing, fits him lying down: no limb twists round its bone", () => {
  const scene = modelScene("german");
  try {
    const { r, p } = scene,
      rig = r.soldiers[0];
    const corpse = () => {
      const pose = r.ragdollPose(p),
        points: number[] = [],
        bones: number[] = [];
      r.casualtyTemplates.clear();
      const mesh = r.casualtyMesh(p, pose) as pc.Mesh;
      mesh.getPositions(points);
      mesh.getVertexStream(pc.SEMANTIC_BLENDINDICES, bones);
      const parts = pose.parts as { name: string; position: pc.Vec3; rotation: pc.Quat }[];
      return { points, bones, parts, frames: parts.map((q) => new pc.Mat4().setTRS(q.position, q.rotation, pc.Vec3.ONE)) };
    };
    p.command = idle();
    r.animateSoldier(p, 0, 0, 1 / 30, 50);
    const standing = corpse();
    r.deathHits = new Map();
    rig.lowPose = "back";
    for (let age = 0; age <= limpTicks.fall; age++) r.poseDeathFall(p, rig, age, false);
    const lying = corpse();
    const carry = standing.frames.map((frame, i) => lying.frames[i].clone().mul(frame.clone().invert()));
    let worst = 0;
    for (let i = 0; i < standing.points.length; i += 3) {
      const bone = standing.bones[(i / 3) * 4];
      // The left hand is modelled on the weapon, so it moves between the two.
      if (standing.parts[bone].name === "left forearm") continue;
      const at = carry[bone].transformPoint(new pc.Vec3(standing.points[i], standing.points[i + 1], standing.points[i + 2]));
      worst = Math.max(worst, at.distance(new pc.Vec3(lying.points[i], lying.points[i + 1], lying.points[i + 2])));
    }
    expect(worst).toBeLessThan(0.001);
  } finally {
    scene.destroy();
  }
});

test("a man is dragged in heaves: he comes on as his rescuer leans back, then waits for the next", () => {
  const p = { id: 1, pitch: 0, command: idle(), lastShotAt: -100, downed: down(0) } as unknown as Parameters<typeof downedPose>[0];
  const rescuer = { tending: { target: 1, since: 0, progress: 0, dragging: true } } as Parameters<typeof rescuerPose>[0];
  const ticks = Array.from({ length: haulTicks }, (_, i) => 100 * haulTicks + i),
    pulled = ticks.reduce((a, b) => (haul(b) > haul(a) ? b : a)),
    slack = ticks.reduce((a, b) => (haul(b) < haul(a) ? b : a));
  const drawn = (tick: number) => downedPose(p, tick, 0, true).bodyZ!;
  expect(drawn(pulled) - drawn(slack)).toBeGreaterThan(0.1);
  // Over a whole heave he is where the game has him.
  expect(Math.abs(ticks.reduce((sum, t) => sum + drawn(t), 0) / haulTicks)).toBeLessThan(0.03);
  expect(rescuerPose(rescuer, pulled)!.bodyPitch).toBeGreaterThan(rescuerPose(rescuer, slack)!.bodyPitch + 15);
});
