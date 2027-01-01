import { test, expect } from "vitest";
import { footCycle, footSupport, updateFootContact, advanceStandTurn, strideDip } from "./foot-placement";
import { modelScene } from "../tools/model-scene";
import { testYard, groundHeight, type MapDefinition } from "./map";
import { idle } from "./command";
const flat: MapDefinition = { ...testYard, boxes: [], width: 40, depth: 40 };
const slope: MapDefinition = {
  ...flat,
  terrain: {
    bankHeight: 0,
    cellSize: 1,
    columns: 40,
    rows: 40,
    heights: new Float32Array(1600),
    rectangles: [],
    ramps: [],
    lining: [],
    craters: [],
    elevation: {
      originX: -20,
      originZ: -20,
      spacing: 1,
      columns: 41,
      rows: 41,
      values: Float32Array.from({ length: 41 * 41 }, (_, i) => ((i % 41) - 20) * 0.12 + Math.floor(i / 41) * 0.03),
    },
  },
};

test("five-point sole supports fit flat terrain and bounded slopes, rejecting the side of deep trenches", () => {
  expect(footSupport(flat, 0, 0, 0, 0)).toEqual({ height: 0.1125, pitch: -0, roll: 0 });
  const y = groundHeight(0, 0, slope),
    s = footSupport(slope, 0, 0, 0, y)!;
  expect(s).toBeTruthy();
  expect(s.roll).toBeGreaterThan(0.1);
  expect(Math.abs(s.pitch)).toBeLessThan(0.1);
  expect(footSupport(slope, 0, 0, 0, y + 2)).toBeNull();
  for (const phase of [0, 1, 2, 3, 4, 5]) {
    const gait = footCycle(phase, 1, 0, 0);
    expect(gait.lift).toBeGreaterThanOrEqual(0);
    expect(gait.lift).toBeLessThan(0.1);
  }
});

test("stance anchors stay fixed in world space while the body travels, then release for swing or changed earth", () => {
  const input = {
    x: 0,
    z: 0,
    rootY: 0,
    yaw: 0,
    phase: 0.1,
    motion: 1,
    sprint: 0,
    crouch: 0,
    forward: 1,
    sideways: 0,
    side: -1,
    revision: 0,
  };
  const a = updateFootContact(undefined, input, flat)!;
  const x = a.contact.x,
    z = a.contact.z;
  const b = updateFootContact(a.contact, { ...input, z: -0.12, phase: 0.9 }, flat)!;
  expect(b.contact.x).toBe(x);
  expect(b.contact.z).toBe(z);
  const c = updateFootContact(b.contact, { ...input, z: -0.12, phase: 4.5 }, flat)!;
  expect(c.contact.stance).toBe(false);
  expect(c.contact.y).toBeGreaterThan(0.1125);
  const d = updateFootContact(c.contact, { ...input, z: -0.12, phase: 0.2, revision: 1 }, flat)!;
  expect(d.contact.revision).toBe(1);
  expect(d.contact.z).not.toBe(z);
});

test.each(["french", "german"] as const)(
  "%s actual legs plant on flat/sloped terrain through crouching without changing simulation or bone lengths",
  (faction) => {
    const { r, p, destroy } = modelScene(faction);
    try {
      for (const map of [flat, slope]) {
        r.map = map;
        Object.assign(p, { x: 0, z: 0, y: groundHeight(0, 0, map), crouched: false });
        r.people[0].setPosition(p.x, p.y, p.z);
        r.soldiers[0].feet = undefined;
        for (const crouched of [false, true, false]) {
          p.crouched = crouched;
          p.command = { ...idle(), crouch: crouched };
          const before = structuredClone(p);
          for (let i = 0; i < 60; i++) r.animateSoldier(p, 0, 0, 1 / 60, 100 + i / 2);
          const rig = r.soldiers[0];
          expect(rig.feetActive).toBe(true);
          for (const leg of rig.legs) {
            const ankle = leg.ankle.getPosition(),
              support = groundHeight(ankle.x, ankle.z, map);
            expect(ankle.y - support).toBeGreaterThan(0.105);
            // A kneeling man's rear boot stands on its toes.
            expect(ankle.y - support).toBeLessThan(crouched ? 0.175 : 0.16);
            expect(leg.hip.getPosition().distance(leg.knee.getPosition())).toBeCloseTo(0.42, 5);
            expect(leg.knee.getPosition().distance(ankle)).toBeCloseTo(0.4, 5);
            expect([...leg.ankle.getWorldTransform().data].every(Number.isFinite)).toBe(true);
          }
          expect(p).toEqual(before);
        }
      }
    } finally {
      destroy();
    }
  },
);

test("terrain IK releases airborne/teleport contacts and is skipped for distant bots", () => {
  const { r, p, destroy } = modelScene();
  try {
    r.map = flat;
    r.people[0].setPosition(0, 0, 0);
    r.animateSoldier(p, 0, 0, 1 / 60, 100);
    expect(r.soldiers[0].feetActive).toBe(true);
    p.fall = { startTick: 100, velocity: -2 };
    r.animateSoldier(p, 0, 0, 1 / 60, 101);
    expect(r.soldiers[0].feet).toBeUndefined();
    p.fall = null;
    r.people[0].setPosition(3, 0, 0);
    r.animateSoldier(p, 3, 0, 1 / 60, 102);
    expect(r.soldiers[0].feet).toBeUndefined();
    p.id = 1;
    r.people[1] = r.people[0];
    r.soldiers[1] = r.soldiers[0];
    r.camera.setPosition(0, 1, 100);
    r.animateSoldier(p, 3, 0, 1 / 60, 103);
    expect(r.soldiers[1].feetActive).toBe(false);
  } finally {
    destroy();
  }
});

test("actual stance boots stay anchored across repeated forward, backward and side steps", () => {
  const { r, p, destroy } = modelScene();
  try {
    r.map = flat;
    const rig = r.soldiers[0];
    for (const [dx, dz] of [
      [0, -0.075],
      [0, 0.075],
      [0.075, 0],
    ]) {
      rig.feet = undefined;
      rig.motion = 0;
      rig.x = rig.z = 0;
      rig.phase = 0;
      r.people[0].setPosition(0, 0, 0);
      let held = 0;
      const previous: any[] = [];
      for (let i = 0; i < 100; i++) {
        r.people[0].setPosition(dx * i, 0, dz * i);
        r.animateSoldier(p, dx * i, dz * i, 1 / 60, 100 + i / 2);
        for (let j = 0; j < 2; j++) {
          const contact = rig.feet[j],
            ankle = rig.legs[j].ankle.getPosition().clone(),
            old = previous[j];
          if (i > 20 && contact?.stance && old?.stance && Math.hypot(contact.x - old.x, contact.z - old.z) < 0.001) {
            expect(Math.hypot(ankle.x - old.ankle.x, ankle.z - old.ankle.z)).toBeLessThan(0.035);
            held++;
          }
          previous[j] = contact ? { ...contact, ankle } : undefined;
        }
      }
      expect(held).toBeGreaterThan(10);
    }
  } finally {
    destroy();
  }
});

// Walks the real rig along a speed profile and measures how far each boot
// moves while the gait says it is planted (slip), plus standing steps taken.
type Leg = { speed: number; heading: number; yaw: number; sprint?: boolean; crouch?: boolean };
function walk(profile: Leg[], far: boolean) {
  const { r, p, destroy } = modelScene();
  try {
    r.map = { ...flat, width: 400, depth: 400 };
    if (far) {
      p.id = 5;
      r.people[5] = r.people[0];
      r.soldiers[5] = r.soldiers[0];
    }
    const rig = r.soldiers[0],
      last: any[] = [];
    let x = 0,
      z = 0,
      slip = 0,
      travel = 0,
      steps = 0;
    profile.forEach((s, i) => {
      x += (Math.sin(s.heading) * s.speed) / 60;
      z -= (Math.cos(s.heading) * s.speed) / 60;
      travel += s.speed / 60;
      Object.assign(p, { yaw: s.yaw, crouched: !!s.crouch, command: { ...idle(), sprint: !!s.sprint, crouch: !!s.crouch } });
      r.people[0].setPosition(x, 0, z);
      r.people[0].setEulerAngles(0, (-s.yaw * 180) / Math.PI, 0);
      r.camera.setPosition(x, 1.6, z + (far ? 60 : 0));
      r.animateSoldier(p, x, z, 1 / 60, 100 + i / 2);
      for (let j = 0; j < 2; j++) {
        const c = rig.feet[j],
          a = rig.legs[j].ankle.getPosition().clone();
        if (i > 30 && c.stance && last[j]?.stance) slip += Math.hypot(a.x - last[j].a.x, a.z - last[j].a.z);
        if (c.step !== undefined && last[j]?.step === undefined) steps++;
        last[j] = { a, stance: c.stance, step: c.step };
      }
    });
    return {
      slip,
      travel,
      steps,
      rig: {
        feet: rig.feet.map((f: any) => ({ ...f })),
        roll: rig.body.getLocalEulerAngles().z,
        hips: rig.hips.getLocalEulerAngles().y,
        feetActive: rig.feetActive,
      },
    };
  } finally {
    destroy();
  }
}
const frames = (n: number, f: (i: number) => Leg) => Array.from({ length: n }, (_, i) => f(i));

test.each([false, true])("planted boots hold still at every speed, strafing, crouched and backing (far=%s)", (far) => {
  for (const leg of [
    { speed: 1, heading: 0, yaw: 0 },
    { speed: 2.25, heading: 0, yaw: 0, crouch: true },
    { speed: 4.5, heading: 0, yaw: 0 },
    { speed: 7, heading: 0, yaw: 0, sprint: true },
    { speed: 4.5, heading: Math.PI / 2, yaw: 0 },
    { speed: 4.5, heading: Math.PI, yaw: 0 },
  ]) {
    const run = walk(
      frames(240, () => leg),
      far,
    );
    expect(run.rig.feetActive).toBe(!far);
    // Under 1 cm of slip per metre walked (it was 13 cm near and over 1 m far).
    expect(run.slip / run.travel).toBeLessThan(0.01);
  }
  const accel = walk(
    frames(240, (i) => ({ speed: Math.min(7, i / 30), heading: 0, yaw: 0, sprint: i > 120 })),
    far,
  );
  expect(accel.slip / accel.travel).toBeLessThan(0.01);
});

test("stopping takes at most one settle step per foot and leaves both boots under the hips", () => {
  const run = walk(
    frames(240, (i) => ({ speed: i < 120 ? 4.5 : 4.5 * 0.872 ** (i - 120), heading: 0, yaw: 0 })),
    false,
  );
  expect(run.steps).toBeGreaterThan(0);
  expect(run.steps).toBeLessThanOrEqual(2);
  const [left, right] = run.rig.feet;
  expect(Math.hypot(right.x - left.x, right.z - left.z)).toBeCloseTo(0.29, 1);
  expect(left.stance && right.stance).toBe(true);
});

test("small aim turns keep the boots planted; past 35 degrees the soldier steps round", () => {
  // Short enough that he keeps his weight on the same leg (src/stance.ts).
  const stood = walk(
    frames(95, () => ({ speed: 0, heading: 0, yaw: 0 })),
    false,
  );
  const small = walk(
    frames(95, (i) => ({ speed: 0, heading: 0, yaw: i < 30 ? 0 : 0.45 })),
    false,
  );
  expect(small.steps).toBe(0);
  expect(small.rig.feet.map((f: any) => f.yaw)).toEqual(stood.rig.feet.map((f: any) => f.yaw));
  // His toes are turned out, one either way.
  const toes = (from: number, feet: any[]) => feet.map((f) => Math.atan2(Math.sin(f.yaw - from), Math.cos(f.yaw - from)));
  const splayed = (from: number, feet: any[]) => {
    const [left, right] = toes(from, feet);
    expect(left).toBeLessThan(0.05);
    expect(right).toBeGreaterThan(-0.05);
    expect(right - left).toBeLessThan(0.8);
  };
  splayed(0, small.rig.feet);
  expect(small.rig.hips).toBeCloseTo((0.45 * 180) / Math.PI, 0);
  const quarter = walk(
    frames(150, (i) => ({ speed: 0, heading: 0, yaw: i < 30 ? 0 : (Math.min(1, (i - 30) / 20) * Math.PI) / 2 })),
    false,
  );
  expect(quarter.steps).toBeGreaterThanOrEqual(2);
  expect(quarter.steps).toBeLessThanOrEqual(4);
  splayed(Math.PI / 2, quarter.rig.feet);
  // A flick round takes several steps, both boots turning the same way.
  const flick = walk(
    frames(180, (i) => ({ speed: 0, heading: 0, yaw: i < 30 ? 0 : Math.PI })),
    false,
  );
  expect(flick.steps).toBeGreaterThanOrEqual(4);
  splayed(Math.PI, flick.rig.feet);
});

test("a sprinter banks into a turn and runs upright on the straight", () => {
  const straight = walk(
    frames(180, () => ({ speed: 7, heading: 0, yaw: 0, sprint: true })),
    false,
  );
  expect(Math.abs(straight.rig.roll)).toBeLessThan(0.5);
  // Heading increases clockwise (a right turn); the body rolls right (negative z).
  const right = walk(
    frames(180, (i) => ({ speed: 7, heading: i / 60, yaw: i / 60, sprint: true })),
    false,
  );
  const left = walk(
    frames(180, (i) => ({ speed: 7, heading: -i / 60, yaw: -i / 60, sprint: true })),
    false,
  );
  expect(right.rig.roll).toBeLessThan(-6);
  expect(left.rig.roll).toBeGreaterThan(6);
  expect(Math.abs(right.rig.roll)).toBeLessThanOrEqual(11.5);
});

test("stand turn holds the legs, then follows the aim and never twists past 60 degrees", () => {
  const s = { legYaw: 0, turning: false };
  advanceStandTurn(s, 0.5, true, 1 / 60);
  expect(s.legYaw).toBe(0);
  advanceStandTurn(s, 0.7, true, 1 / 60);
  expect(s.turning).toBe(true);
  expect(s.legYaw).toBeGreaterThan(0);
  for (let i = 0; i < 60; i++) advanceStandTurn(s, 0.7, true, 1 / 60);
  expect(s.legYaw).toBeCloseTo(0.7, 1);
  expect(s.turning).toBe(false);
  advanceStandTurn(s, 0.7 + Math.PI * 0.9, true, 1 / 60);
  expect(Math.abs(s.legYaw - (0.7 + Math.PI * 0.9))).toBeLessThanOrEqual(Math.PI / 3 + 1e-9);
  advanceStandTurn(s, 2, false, 1 / 60);
  expect(s.legYaw).toBe(2);
  expect(strideDip(0, 0.8)).toBeCloseTo(0.0005, 3);
  expect(strideDip(0.65, 0.8)).toBeGreaterThan(0.06);
});

test("a man who sets off while still turning round swings that boot on from where it is", () => {
  const standing = {
    x: 0,
    z: 0,
    rootY: 0,
    yaw: 0,
    phase: 0,
    motion: 0,
    sprint: 0,
    crouch: 0,
    forward: 1,
    sideways: 0,
    side: -1,
    revision: 0,
    dt: 1 / 60,
  };
  // Every point of the stride he can set off at: from a turn, and from a turn after an earlier stride.
  for (const before of [false, true])
    for (let phase = 0; phase < Math.PI * 2; phase += 0.1) {
      let foot = updateFootContact(undefined, standing, flat)!.contact;
      if (before)
        for (let t = 0; t < 6; t += 0.2) foot = updateFootContact(foot, { ...standing, motion: 0.5, phase: t, z: -t * 0.2 }, flat)!.contact;
      const at = before ? { x: 3, z: 3 } : { x: 0, z: 0 };
      if (before) foot = updateFootContact({ ...foot, ...at, stance: true, step: undefined }, { ...standing, ...at }, flat)!.contact;
      for (let i = 0; i < 4; i++) foot = updateFootContact(foot, { ...standing, ...at, facing: 1.5, turnTo: 1.5 }, flat)!.contact;
      expect(foot.step).toBeDefined();
      foot = updateFootContact(foot, { ...standing, ...at, motion: 0.3, phase }, flat)!.contact;
      expect(Math.hypot(foot.x - at.x, foot.z - at.z)).toBeLessThan(1);
    }
});
