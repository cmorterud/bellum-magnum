import { expect, it } from "vitest";
import { scopeGlint, glintRules } from "./render/effects";

const lens = { x: 0, y: 1.6, z: 0 };
it("a scope pointed at the camera glints, one pointed away does not", () => {
  const eye = { x: 0, y: 1.6, z: -100 },
    at = scopeGlint(eye, lens, { x: 0, y: 0, z: -1 }, false, 0)!;
  expect(at.k).toBeGreaterThan(2);
  expect(at.size).toBeGreaterThan(0.6);
  expect(scopeGlint(eye, lens, { x: 1, y: 0, z: 0 }, false, 0)).toBeNull();
  // Up close the man is seen, not a glint.
  expect(scopeGlint({ x: 0, y: 1.6, z: -5 }, lens, { x: 0, y: 0, z: -1 }, false, 0)).toBeNull();
  // Dimmer at night.
  expect(scopeGlint(eye, lens, { x: 0, y: 0, z: -1 }, true, 0)!.k).toBeCloseTo(at.k * glintRules.night, 5);
});
