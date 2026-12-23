import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";
import { gradingSource } from "./tone-curve";

// The contrast hooks onto one line of the engine's grade. An engine update
// that rewrites it would quietly turn dark places red again.
it("gives the compose pass the contrast that keeps a dark colour's hue", () => {
  const engine = readFileSync(join(dirname(createRequire(import.meta.url).resolve("playcanvas")), "playcanvas.mjs"), "utf8");
  const start = engine.indexOf("var compose_grading_default = `");
  expect(start).toBeGreaterThan(0);
  const grading = gradingSource(engine.slice(start, engine.indexOf("`;", start)))!;
  // One factor for all three channels, never near black.
  expect(grading).toMatch(/return color \* max\(.*, 0\.3\);/);
  expect(grading).not.toContain("mix(vec3(0.5)");
  expect(gradingSource("vec3 applyGrading(vec3 color) { return color; }")).toBeUndefined();
});
