import { expect, test } from "vitest";
import { readBvh } from "../tools/mocap/bvh";
import { strideCycle, updateFootContact, type FootContact } from "./foot-placement";
import { recordedStrides } from "./recorded-strides";
import { gaitChannels, readClip, recordedGait, type GaitClip } from "./recorded-gait";

test("a recording's joints are placed by its offsets and turns", () => {
  const take = readBvh(
    [
      "HIERARCHY",
      "ROOT Hips",
      "{",
      "OFFSET 0 0 0",
      "CHANNELS 6 Xposition Yposition Zposition Yrotation Xrotation Zrotation",
      "JOINT Knee",
      "{",
      "OFFSET 0 -10 0",
      "CHANNELS 3 Yrotation Xrotation Zrotation",
      "End Site",
      "{",
      "OFFSET 0 -5 0",
      "}",
      "}",
      "}",
      "MOTION",
      "Frames: 2",
      "Frame Time: 0.0166667",
      "1 90 2 0 0 0 0 0 0",
      "1 90 2 90 90 0 0 -90 0",
    ].join("\n"),
  );
  expect(take.at(0, "Knee")).toEqual([1, 80, 2]);
  expect(take.at(0, "KneeEnd")).toEqual([1, 75, 2]);
  // Hips pitched back a quarter turn, then turned a quarter: the thigh lies along -x, the shin hangs straight again.
  const [x, y, z] = take.at(1, "Knee");
  expect(x).toBeCloseTo(-9, 3);
  expect(y).toBeCloseTo(90, 3);
  expect(z).toBeCloseTo(2, 3);
  expect(take.at(1, "KneeEnd")[1]).toBeCloseTo(85, 3);
});

const made = (name: string, speed: number, length: number, duty: number): GaitClip => ({
  name,
  speed,
  length,
  duty,
  land: duty / 2,
  width: 0.25,
  rows: Array.from({ length: 32 }, (_, i) => {
    const cycle = i / 32,
      s = Math.max(0, (cycle - duty) / (1 - duty));
    return gaitChannels.map((c) => (c === "progress" ? s * s * (3 - 2 * s) : c === "raise" ? 0.1 * Math.sin(Math.PI * s) : 0));
  }),
});
const clips = [made("walk", 1.6, 1.6, 0.6), made("run", 5, 3, 0.36)];

test("a pace between two recordings takes a stride between theirs", () => {
  const leg = 0.82;
  const mid = { ...recordedGait(clips, 3.3 * leg, 0) };
  expect(mid.length).toBeCloseTo(2.3 * leg, 2);
  expect(mid.duty).toBeCloseTo(0.48, 2);
  // Faster than anybody was recorded: longer strides, and quicker ones too.
  const fast = recordedGait(clips, 8 * leg, 0);
  expect(fast.length).toBeGreaterThan(3 * leg);
  expect(fast.length).toBeLessThan(((3 * 8) / 5) * leg);
});

test("a planted boot does not slide under a recorded stride, and swings on to where the next plant lands", () => {
  const speed = 4.1,
    dt = 1 / 60;
  let contact: FootContact | undefined,
    phase = 0,
    z = 0,
    slid = 0,
    jump = 0;
  for (let i = 0; i < 240; i++) {
    const gait = recordedGait(clips, speed, phase);
    const stride = { weight: 1, length: gait.length, duty: gait.duty, land: gait.land, width: gait.width, progress: gait.progress };
    const was = contact && { ...contact };
    contact = updateFootContact(
      contact,
      { x: 0, z, rootY: 0, yaw: 0, phase, motion: 1, sprint: 0, crouch: 0, forward: 1, sideways: 0, side: -1, revision: 0, dt, stride },
      null,
    )!.contact;
    if (was?.stance && contact.stance) slid += Math.abs(contact.z - was.z);
    if (was) jump = Math.max(jump, Math.abs(contact.z - was.z));
    z -= speed * dt;
    phase = (phase + (speed * dt * Math.PI * 2) / gait.length) % (Math.PI * 2);
  }
  expect(slid).toBeLessThan(0.02);
  // At most about two and a half times his own pace, never a leap.
  expect(jump).toBeLessThan(speed * dt * 3.2);
});

test("with no recording the stride is the drawn one", () => {
  const own = strideCycle(1, 1, 0, 0, 1, 0, 0);
  expect(own.width).toBe(1);
  expect(own.land).toBeCloseTo(own.stride / 2);
});

test("the recorded people walk and run as people do", () => {
  const slowest = recordedStrides[0],
    run = recordedStrides[5];
  // A walker always has a boot down and a runner has neither for a while.
  expect(slowest.duty).toBeGreaterThan(0.55);
  expect(run.duty).toBeLessThan(0.4);
  for (const [i, clip] of recordedStrides.entries()) {
    if (i) {
      expect(clip.speed).toBeGreaterThan(recordedStrides[i - 1].speed);
      expect(clip.length).toBeGreaterThan(recordedStrides[i - 1].length);
    }
    // Flat and still in the middle of its time on the ground, whatever the pace.
    const middle = clip.duty * Math.PI * 0.9;
    expect(Math.abs(readClip(clip, "progress", middle))).toBeLessThan(0.01);
    expect(Math.abs(readClip(clip, "raise", middle))).toBeLessThan(0.02);
    // Over his left leg he is to the left of the middle or on it, and the boot lands heel first.
    expect(readClip(clip, "pitch", 0)).toBeGreaterThan(15);
  }
});
