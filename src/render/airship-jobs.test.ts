import { describe, expect, it } from "vitest";
import { bombPlaces } from "../zeppelin-interior";
import { undersideLevel } from "../zeppelin-underside";
import { zeppelinHull } from "../zeppelin-map";
import { bombAt, jobLook, meeting, trim } from "./airship-jobs";

describe("what the jobs do to the airship", () => {
  it("hangs level until a job is done, then keeps a lean and climbs", () => {
    expect(trim(undefined, undefined)).toMatchObject({ pitch: 0, lift: 0 });
    expect(Math.abs(trim(undefined, undefined).roll)).toBe(0);
    expect(Math.abs(trim(0, undefined).roll)).toBeLessThan(0.01);
    expect(Math.abs(trim(60, undefined).roll)).toBeCloseTo(jobLook.stays, 3);
    expect(trim(60, 60).lift).toBeCloseTo(jobLook.leap);
    expect(Math.abs(trim(60, 60).pitch)).toBeLessThan(0.01);
  });

  it("empties a rack from the doors backwards, every bomb through them", () => {
    bombPlaces.forEach((from, i) => {
      expect(bombAt(i, 0)).toEqual(from);
      let last = from.y;
      for (let t = 0; t < 20; t += 1 / 30) {
        const at = bombAt(i, t);
        if (!at) break;
        expect(at.y).toBeLessThanOrEqual(last + 1e-9);
        last = at.y;
      }
      expect(bombAt(i, 20)).toBeUndefined();
    });
    const last = bombPlaces.length - 1;
    expect(bombAt(last, 0.2)!.z).not.toBe(bombPlaces[last].z);
    expect(bombAt(0, 0.2)).toEqual(bombPlaces[0]);
  });

  it("brings the next airship in from ahead without a jump, bow to bow at the end", () => {
    let last = meeting(0);
    for (let ram = 0.001; ram <= 1; ram += 0.001) {
      const at = meeting(ram);
      expect(Math.hypot(at.x - last.x, at.y - last.y, at.z - last.z)).toBeLessThan(2);
      last = at;
    }
    const end = meeting(1),
      yaw = (end.yaw * Math.PI) / 180,
      nose = { x: end.x + Math.cos(yaw) * zeppelinHull.half, z: end.z - Math.sin(yaw) * zeppelinHull.half };
    expect(Math.hypot(nose.x - zeppelinHull.half, nose.z)).toBeLessThan(8);
    // Filling the windows of the control car, not over its roof.
    expect(meeting(0.7).y + zeppelinHull.axis).toBeLessThan(-undersideLevel + 6);
    // And she sinks with ours, never through it.
    expect(meeting(1, 40, 10).y).toBeLessThan(meeting(1, 5).y);
    expect(meeting(1, 5).x).toBeGreaterThan(end.x);
  });
});
