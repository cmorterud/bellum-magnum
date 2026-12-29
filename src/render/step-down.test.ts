import * as pc from "playcanvas";
import { expect, it } from "vitest";
import { basicComputer } from "../basic-computer";
import type { Quality } from "../graphics-quality";
import { lookFor } from "../map-look";
import { battlefields } from "../battlefields";
import { Renderer } from "../rendering";

// What the engine makes another shader of every material for: the sun's shadow
// type, whether it has more than one cascade, and how the camera's frame is
// put together. A step down in a battle that changed any of them left the
// player without sky, ground or men until the last shader was compiled.
function world() {
  const device = new pc.NullGraphicsDevice(undefined as unknown as HTMLCanvasElement),
    light = { numCascades: 0, shadowType: -1, shadowDistance: 0, shadowResolution: 0 },
    map = battlefields.find((m) => m.id === "verdun")!,
    frame = {
      rendering: { samples: 0, toneMapping: -1 },
      taa: { enabled: false },
      grading: { enabled: false },
      vignette: { intensity: 0 },
      ssao: { type: "", scale: 0, blurEnabled: false },
      bloom: { intensity: 0 },
      volumetricFog: {},
      update() {},
      destroy() {},
    };
  const renderer = Object.assign(Object.create(Renderer.prototype), {
    map,
    look: lookFor(map),
    materials: new Map(),
    sun: { light },
    camera: { camera: {} },
    app: { graphicsDevice: device, resizeCanvas() {}, on() {} },
    frame,
    eased: false,
  }) as Renderer;
  const shaders = () => ({
    shadowType: light.shadowType,
    cascaded: light.numCascades > 1,
    framed: renderer.frame === (frame as unknown),
    samples: frame.rendering.samples,
    tone: frame.rendering.toneMapping,
    taa: frame.taa.enabled,
    occlusion: [frame.ssao.type, frame.ssao.blurEnabled],
    bloom: frame.bloom.intensity > 0,
    grading: frame.grading.enabled,
    vignette: frame.vignette.intensity > 0,
  });
  return { renderer, light, device, frame, shaders };
}

it.each<[Quality, Quality[]]>([
  ["high", ["medium", "low"]],
  ["medium", ["low"]],
])("steps down from %s in a battle without another shader for the scene", (from, steps) => {
  const { renderer, light, device, frame, shaders } = world();
  renderer.setQuality(from);
  const before = shaders();
  expect(before.framed).toBe(true);
  let reach = light.shadowDistance;
  for (const step of steps) {
    renderer.stepDown(step);
    expect(shaders()).toEqual(before);
    // It does get cheaper.
    expect(light.shadowDistance).toBeLessThan(reach);
    reach = light.shadowDistance;
  }
  expect(device.maxPixelRatio).toBeLessThan(1);
  expect(frame.ssao.scale).toBeLessThan(0.5);
  // The level itself, picked by hand or loaded with, is as it was.
  renderer.setQuality("low");
  expect(renderer.eased).toBe(false);
  expect(renderer.frame).toBeUndefined();
  expect(light.numCascades).toBe(1);
});

it("draws Low lighter on a basic computer only", () => {
  const { renderer, light, device, frame } = world(),
    screen = device as unknown as { samples: number; maxSamples: number };
  screen.maxSamples = 4;
  const low = () => {
    renderer.setQuality("low");
    return { shadows: light.shadowDistance, samples: screen.samples, pixels: device.maxPixelRatio, steps: !!renderer.dynamicResolution };
  };
  expect(low()).toEqual({ shadows: 55, samples: 4, pixels: 1, steps: false });
  basicComputer.on = true;
  try {
    expect(low()).toEqual({ shadows: 40, samples: 2, pixels: 0.7, steps: true });
    Object.assign(renderer, { frame });
    renderer.setQuality("medium");
    expect(light.shadowDistance).toBe(90);
    expect(device.maxPixelRatio).toBe(1);
  } finally {
    basicComputer.on = false;
  }
});

it("draws the only shadows every other frame on a basic computer, and at once when the view turns", () => {
  const { renderer, light, device } = world(),
    node = new pc.GraphNode(),
    camera = new pc.Camera(device),
    sun = light as typeof light & { castShadows: boolean; _light: unknown; shadowUpdateOverrides?: number[] | null };
  Object.assign(sun, { castShadows: true, _light: { _shadowCascadeDistances: [40] }, shadowResolution: 1024 });
  camera.farClip = 200;
  Object.assign(renderer, { cascadeViews: [], drawCount: 0, frameDt: 1 / 30, smoothFrameDt: 1 / 30 });
  Object.assign(renderer.camera, { camera: { camera }, getWorldTransform: () => node.getWorldTransform() });
  const frame = () => {
    renderer.drawCount++;
    renderer.scheduleShadowCascades();
    return sun.shadowUpdateOverrides?.[0] === pc.SHADOWUPDATE_THISFRAME;
  };
  light.numCascades = 1;
  renderer.quality = "low";
  frame();
  expect(sun.shadowUpdateOverrides ?? null).toBeNull();
  basicComputer.on = true;
  try {
    expect(frame()).toBe(true);
    expect([frame(), frame(), frame(), frame()]).toEqual([false, true, false, true]);
    node.setEulerAngles(0, 60, 0);
    expect(frame()).toBe(true);
  } finally {
    basicComputer.on = false;
  }
});
