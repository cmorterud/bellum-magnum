import { expect, test } from "vitest";
import { idleFidget, idleRules, wallBeside, type FidgetKind } from "./idle-life";

test("a soldier at ease fidgets only after a few still seconds, with every kind and plenty of rest between", () => {
  expect(idleFidget(3, idleRules.after - 0.1)).toBeNull();
  const seen = new Set<FidgetKind>();
  let busy = 0,
    samples = 0;
  for (let id = 0; id < 40; id++)
    for (let t = idleRules.after; t < 60; t += 0.1) {
      const f = idleFidget(id, t);
      samples++;
      if (!f) continue;
      busy++;
      seen.add(f.kind);
      expect(f.weight).toBeGreaterThan(0);
      expect(f.weight).toBeLessThanOrEqual(1);
    }
  expect([...seen].sort()).toEqual(["bolt", "glance", "helmet", "weight"]);
  // Fidgeting is occasional: well under half the idle time.
  expect(busy / samples).toBeGreaterThan(0.1);
  expect(busy / samples).toBeLessThan(0.4);
});

test("neighbours don't fidget in step", () => {
  let same = 0;
  for (let t = idleRules.after; t < 40; t += 0.5)
    if (!!idleFidget(1, t) === !!idleFidget(2, t) && idleFidget(1, t)?.kind === idleFidget(2, t)?.kind) same++;
  expect(same).toBeLessThan(60);
});

test("a trench wall close by is found in the soldier's own frame", () => {
  // A wall rising 2.4 m east of x = 0.5.
  const ground = (x: number) => (x > 0.5 ? 2.4 : 0);
  // Facing east (yaw pi/2): the wall is ahead.
  const ahead = wallBeside(0, 0, 0, Math.PI / 2, ground)!;
  expect(ahead.forward).toBeGreaterThan(0.9);
  // Facing north (yaw 0): the wall is to the right.
  const right = wallBeside(0, 0, 0, 0, ground)!;
  expect(right.right).toBeGreaterThan(0.9);
  // Too far from the wall, or on top of it: nothing to lean on.
  expect(wallBeside(-1, 0, 0, 0, ground)).toBeNull();
  expect(wallBeside(1, 0, 2.4, 0, ground)).toBeNull();
});
