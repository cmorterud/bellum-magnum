import { expect, test } from "vitest";
import { groundHeight, hillHeight, industrialMap } from "./map";
import { rearFigures, rearPose, rearRules, rearVisible } from "./rear-figures";
import { springOffensiveMap } from "./spring-offensive-map";
import { trenchMap } from "./trench-map";
import { verdunMap } from "./verdun-map";

test("trench maps get rear sentries on their own firing steps and a ration party; others get none", () => {
  expect(rearFigures(industrialMap)).toEqual([]);
  for (const map of [trenchMap, springOffensiveMap, verdunMap]) {
    const figures = rearFigures(map);
    for (const team of ["blue", "red"] as const) {
      const mine = figures.filter((f) => f.team === team);
      const sentries = mine.filter((f) => f.kind === "sentry");
      expect(sentries.length).toBeGreaterThan(0);
      for (const s of sentries) {
        // On a firing step, or on a trench floor below the bank.
        if (map.terrain!.firingPositions?.length)
          expect(map.terrain!.firingPositions.some((p) => p.team === team && p.x === s.at.x && p.z === s.at.z)).toBe(true);
        else expect(groundHeight(s.at.x, s.at.z, map) - hillHeight(s.at.x, s.at.z, map)).toBeLessThan(map.terrain!.bankHeight - 1);
        // Rear-most: nearer its own spawn than the enemy's.
        const own = map.spawn[team],
          enemy = map.spawn[team === "blue" ? "red" : "blue"];
        expect(Math.hypot(s.at.x - own.x, s.at.z - own.z)).toBeLessThan(Math.hypot(s.at.x - enemy.x, s.at.z - enemy.z));
      }
    }
    for (const c of figures.filter((f) => f.kind === "carrier"))
      for (let t = 0; t < 120; t += 7) {
        const pose = rearPose(c, t);
        expect(Number.isFinite(pose.x) && Number.isFinite(pose.z)).toBe(true);
        expect(Math.abs(groundHeight(pose.x, pose.z, map) - groundHeight(c.at.x, c.at.z, map))).toBeLessThan(1.3);
      }
  }
});

test("the ration party walks in file, turns at the ends, and faces the way it walks", () => {
  const leader = { team: "blue" as const, kind: "carrier" as const, at: { x: 0, z: 0 }, to: { x: 10, z: 0 }, yaw: 0, offset: 0 };
  const second = { ...leader, offset: rearRules.gap };
  const out = rearPose(leader, 2),
    behind = rearPose(second, 2);
  expect(out.x).toBeCloseTo(2 * rearRules.pace);
  expect(out.x - behind.x).toBeCloseTo(rearRules.gap);
  // Walking +x faces yaw pi/2 (forward is (sin, -cos)); coming back faces -pi/2.
  expect(out.yaw).toBeCloseTo(Math.PI / 2);
  const back = rearPose(leader, (10 + 3) / rearRules.pace);
  expect(back.x).toBeCloseTo(7);
  expect(back.yaw).toBeCloseTo(-Math.PI / 2);
});

test("a figure is drawn only far from the eye and with no enemy close", () => {
  expect(rearVisible({ x: 0, z: 0 }, { x: 10, z: 0 }, [])).toBe(false);
  expect(rearVisible({ x: 0, z: 0 }, { x: 80, z: 0 }, [])).toBe(true);
  expect(rearVisible({ x: 0, z: 0 }, { x: 80, z: 0 }, [{ x: 20, z: 0 }])).toBe(false);
  expect(rearVisible({ x: 0, z: 0 }, { x: 80, z: 0 }, [{ x: 40, z: 0 }])).toBe(true);
});
