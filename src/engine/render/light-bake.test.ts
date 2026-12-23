import * as pc from "playcanvas";
import { afterEach, expect, it, vi } from "vitest";
import { askForBakeShaders, bakeSkyLight, drawnForGood } from "./light-bake";

const texture = () => ({ destroy: vi.fn() }) as unknown as pc.Texture;
afterEach(() => vi.restoreAllMocks());

it("waits for the shaders of a sky light that is drawn only once", () => {
  const host = { patientShaders: true },
    seen: boolean[] = [],
    source = texture(),
    atlas = texture();
  vi.spyOn(pc.EnvLighting, "generateLightingSource").mockImplementation(() => (seen.push(host.patientShaders), source));
  vi.spyOn(pc.EnvLighting, "generateAtlas").mockImplementation(() => (seen.push(host.patientShaders), atlas));
  expect(bakeSkyLight(host, texture())).toBe(atlas);
  expect(seen).toEqual([false, false]);
  expect(source.destroy).toHaveBeenCalled();
  expect(host.patientShaders).toBe(true);
});

it("goes back to skipping unfinished shaders even when a draw throws", () => {
  const host = { patientShaders: true };
  expect(() =>
    drawnForGood(host, () => {
      throw Error("lost");
    }),
  ).toThrow("lost");
  expect(host.patientShaders).toBe(true);
});

it("asks for the shaders early, once, and only where the driver compiles behind the page", () => {
  const source = vi.spyOn(pc.EnvLighting, "generateLightingSource").mockImplementation(texture);
  vi.spyOn(pc.EnvLighting, "generateAtlas").mockImplementation(texture);
  const host = { patientShaders: true },
    chrome = { extParallelShaderCompile: {} } as unknown as pc.GraphicsDevice;
  askForBakeShaders(host, {} as pc.GraphicsDevice, texture);
  askForBakeShaders({ patientShaders: false }, chrome, texture);
  expect(source).not.toHaveBeenCalled();
  askForBakeShaders(host, chrome, texture);
  askForBakeShaders(host, chrome, texture);
  expect(source).toHaveBeenCalledTimes(1);
});
