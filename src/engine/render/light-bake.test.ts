import * as pc from "playcanvas";
import { afterEach, expect, it, vi } from "vitest";
import { askForBakeShaders, bakeSkyLight, bakeSkyLightSteps, drawnForGood, standInSky } from "./light-bake";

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

it("lends the scene a blank sky, and leaves one that has come alone", () => {
  const scene = { skybox: null, envAtlas: null } as { skybox: pc.Texture | null; envAtlas: pc.Texture | null },
    device = new pc.NullGraphicsDevice({ width: 1, height: 1 } as HTMLCanvasElement),
    app = { scene, graphicsDevice: device } as unknown as pc.AppBase;
  const clear = standInSky(app);
  expect(scene.skybox!.cubemap).toBe(true);
  expect(scene.envAtlas!.encoding).toBe("rgbp");
  clear();
  expect(scene).toEqual({ skybox: null, envAtlas: null });

  const late = standInSky(app),
    sky = (scene.skybox = texture()),
    atlas = (scene.envAtlas = texture());
  late();
  expect(scene.skybox).toBe(sky);
  expect(scene.envAtlas).toBe(atlas);
  // Nothing is lent where there is a sky already.
  standInSky(app)();
  expect(scene.skybox).toBe(sky);
});

const skyOn = (device: pc.GraphicsDevice) =>
  new pc.Texture(device, { cubemap: true, width: 64, height: 64, type: pc.TEXTURETYPE_RGBM, mipmaps: true });
/** A device that draws nothing, with an app round it for the engine's shader library. */
const nullDevice = () => {
  const canvas = { id: "light bake", width: 1, height: 1 } as HTMLCanvasElement,
    options = new pc.AppOptions();
  options.graphicsDevice = new pc.NullGraphicsDevice(canvas);
  new pc.AppBase(canvas).init(options);
  return options.graphicsDevice;
};

it("bakes a sky a draw at a time into the very places the engine does at once", () => {
  const drawn = (bake: (sky: pc.Texture) => void) => {
    const device = nullDevice(),
      places: string[] = [],
      viewport = vi.spyOn(device as unknown as { setViewport(): void }, "setViewport");
    vi.spyOn(device, "draw").mockImplementation(() => {
      const uv = device.scope.resolve("uvMod").value as number[],
        samples = device.scope.resolve("samplesTex").value as pc.Texture | null;
      places.push(JSON.stringify([viewport.mock.lastCall, uv, device.shader?.name, samples?.name]));
    });
    bake(skyOn(device));
    return places;
  };
  const host = { patientShaders: true };
  const once = drawn((sky) => void bakeSkyLight(host, sky));
  let steps = 0;
  const sliced = drawn((sky) => {
    for (const _ of bakeSkyLightSteps(host, sky)) steps++;
  });
  expect(once.length).toBeGreaterThan(13);
  expect(new Set(once).size).toBeGreaterThan(12);
  expect(sliced).toEqual(once);
  expect(steps).toBe(14);
});

it("throws half a sky light away when the battle ends", () => {
  const made: pc.Texture[] = [],
    destroy = vi.spyOn(pc.Texture.prototype, "destroy").mockImplementation(function (this: pc.Texture) {
      made.push(this);
    });
  const work = bakeSkyLightSteps({ patientShaders: true }, skyOn(nullDevice()));
  for (let i = 0; i < 5; i++) work.next();
  destroy.mockClear();
  made.length = 0;
  work.return(undefined as never);
  expect(made.map((t) => t.name)).toEqual(["lighting-source", "envAtlas"]);
});
