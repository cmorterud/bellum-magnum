import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { heatedEmission } from "./solid-glow";

const engineChunk = readFileSync(
  "node_modules/playcanvas/build/playcanvas/src/scene/shader-lib/glsl/chunks/standard/frag/emissive.js",
  "utf8",
).match(/`([^]*)`/)?.[1];

it("still finds where the engine's own emission ends", () => {
  // An engine update that reshapes this chunk would quietly turn fire pink again.
  const heated = heatedEmission(engineChunk);
  expect(heated).toContain("bmHeat");
  expect(heated!.match(/{/g)!.length).toBe(heated!.match(/}/g)!.length);
});

it("leaves the engine's emission alone when it can't be read", () => {
  expect(heatedEmission(undefined)).toBeUndefined();
  expect(heatedEmission("void other() {}")).toBeUndefined();
});
