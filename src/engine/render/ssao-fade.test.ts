import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";
import * as pc from "playcanvas";
import { fadedSsaoSource, ssaoFade } from "./ssao-fade";

// The fade hooks onto one line of the engine's occlusion shader. An engine
// update that rewrites it would quietly bring the far-off noise back.
it("finds the line of the engine's occlusion shader the fade hooks onto", () => {
  const engine = readFileSync(join(dirname(createRequire(import.meta.url).resolve("playcanvas")), "playcanvas.mjs"), "utf8");
  const start = engine.indexOf("var ssao_default = `"),
    source = engine.slice(start, engine.indexOf("`;", start));
  expect(start).toBeGreaterThan(0);
  const faded = fadedSsaoSource(source)!;
  expect(faded).toContain(`smoothstep(${ssaoFade.start.toFixed(1)}, ${ssaoFade.end.toFixed(1)}, abs(origin.z))`);
  // The fade comes after the power curve, just before the colour is written.
  expect(faded.indexOf("smoothstep")).toBeLessThan(faded.lastIndexOf("gl_FragColor"));
  // Past the fade it stops before the eight readings.
  expect(faded.indexOf(`abs(origin.z) >= ${ssaoFade.end.toFixed(1)}`)).toBeGreaterThan(0);
  expect(faded.indexOf("return;", faded.indexOf("void main"))).toBeLessThan(
    faded.indexOf("= scalableAmbientObscurance(uv, origin, normal)"),
  );
  const proto = pc as unknown as Record<string, unknown>;
  expect(typeof (proto.ShaderUtils as Record<string, unknown>).createShader).toBe("function");
  expect(typeof (proto.ShaderUtils as Record<string, unknown>).addScreenDepthChunkDefines).toBe("function");
  expect(typeof (proto.ShaderChunks as Record<string, unknown>).get).toBe("function");
});

it("leaves an unknown shader alone", () => {
  expect(fadedSsaoSource("void main() { gl_FragColor = vec4(1.0); }")).toBeUndefined();
});

it("keeps occlusion for the trench at hand and drops it past the fighting distance", () => {
  expect(ssaoFade.start).toBeGreaterThanOrEqual(25);
  expect(ssaoFade.end).toBeLessThanOrEqual(80);
  expect(ssaoFade.end).toBeGreaterThan(ssaoFade.start);
});
