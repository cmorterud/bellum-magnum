import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";
import { fogMarch, marchSource, marchSteps } from "./fog-march";

const engine = readFileSync(join(dirname(createRequire(import.meta.url).resolve("playcanvas")), "playcanvas.mjs"), "utf8");
const start = engine.indexOf("var volumetricFog_default = `"),
  source = engine.slice(start, engine.indexOf("`;", start));

// An engine update that rewrites the line would quietly bring the full count back.
it("finds the line of the engine's shader that sets the steps", () => {
  expect(start).toBeGreaterThan(0);
  const changed = marchSource(source)!;
  expect(changed).toContain("ceil(uFogScatterParams.y * sqrt(rayLength / uFogParams.w))");
  expect(changed.match(/float stepCount/g)).toHaveLength(1);
  // The distance is known by then, and the length of a step follows the new count.
  expect(changed.indexOf("float rayLength")).toBeLessThan(changed.indexOf("float stepCount"));
  expect(changed.indexOf("float stepCount")).toBeLessThan(changed.indexOf("float dt = rayLength / stepCount"));
});

it("leaves an unknown shader alone", () => {
  expect(marchSource("void main() { gl_FragColor = vec4(1.0); }")).toBeUndefined();
});

it("keeps every step for the far field and never a longer one nearer by", () => {
  const steps = 20,
    longest = 130,
    farStep = longest / steps;
  expect(marchSteps(longest, longest, steps)).toBe(steps);
  let before = 0;
  for (let length = 0.5; length <= longest; length += 0.5) {
    const n = marchSteps(length, longest, steps);
    expect(n).toBeGreaterThanOrEqual(Math.max(before, fogMarch.least));
    expect(n).toBeLessThanOrEqual(steps);
    expect(length / n).toBeLessThanOrEqual(farStep + 1e-9);
    before = n;
  }
  // The ground a few metres ahead is most of the picture.
  expect(marchSteps(10, longest, steps)).toBe(6);
  expect(marchSteps(10, longest, 2)).toBe(2);
});
