import { expect, test } from "vitest";
import { mantleKind, mantlePose } from "./mantle-pose";

test("climbing up, both hands plant, the chest goes over and the right knee comes up onto the top", () => {
  expect(mantlePose("up", 0).weight).toBe(0);
  const pulling = mantlePose("up", 0.45),
    kneeing = mantlePose("up", 0.7),
    done = mantlePose("up", 1);
  expect(pulling.right).toBeGreaterThan(0.9);
  expect(pulling.left).toBeGreaterThan(0.9);
  expect(pulling.pitch).toBeLessThan(-35);
  expect(kneeing.legs[1].hip).toBeGreaterThan(80);
  // Hands come off before the end, and the pose has blended out by then.
  expect(done.right).toBe(0);
  expect(done.weight).toBe(0);
});

test("a vault swings both legs over to one side; climbing down holds the lip, then lands on bent knees", () => {
  const left = mantlePose("vault", 0.56, -1),
    right = mantlePose("vault", 0.56, 1);
  expect(Math.sign(left.roll)).toBe(-1);
  expect(Math.sign(right.roll)).toBe(1);
  expect(Math.abs(right.legs[0].hip - right.legs[1].hip)).toBeLessThan(25);
  expect(right.legs[0].hip).toBeGreaterThan(70);
  expect(mantlePose("down", 0.25).right).toBeGreaterThan(0.9);
  expect(mantlePose("down", 0.62).legs[0].knee).toBeLessThan(-80);
  expect(mantleKind({ vault: true, from: { y: 0 }, to: { y: 0 } })).toBe("vault");
  expect(mantleKind({ from: { y: 0 }, to: { y: 2.4 } })).toBe("up");
  expect(mantleKind({ from: { y: 2.4 }, to: { y: 0 } })).toBe("down");
  for (const kind of ["up", "down", "vault"] as const)
    for (let t = 0; t <= 1; t += 0.05)
      for (const v of Object.values(mantlePose(kind, t))) if (typeof v === "number") expect(Number.isFinite(v)).toBe(true);
});

test("he gathers himself on bent knees, springs off a straight leg and never hangs in the air with both legs straight", () => {
  for (const kind of ["up", "vault"] as const) {
    const gathered = mantlePose(kind, 0.12),
      sprung = mantlePose(kind, 0.3);
    expect(gathered.drop).toBeGreaterThan(0.1);
    expect(gathered.legs[0].knee).toBeLessThan(-40);
    expect(sprung.legs[kind === "up" ? 0 : 1].knee).toBeGreaterThan(-45);
    expect(sprung.pitch).toBeLessThan(-20);
  }
  for (let t = 0.3; t <= 0.94; t += 0.02) expect(Math.min(...mantlePose("vault", t).legs.map((l) => l.knee))).toBeLessThan(-30);
});
