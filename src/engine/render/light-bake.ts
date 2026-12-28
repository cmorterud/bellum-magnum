import * as pc from "playcanvas";
import type { Work } from "../sliced-work";

// The light the sky throws into shade is drawn once into a texture and read
// all battle. While `patient` is on, a draw whose shader is still compiling is
// skipped for that frame (src/rendering.ts). That is right for a picture that
// is drawn again next frame, but a skipped bake stays black: every shadow in
// Chrome lost its sky light that way (December 2026). So a bake waits for its shaders.

export interface Patience {
  patientShaders: boolean;
}

/** Runs draws that are never made again, waiting for any shader they need. */
export function drawnForGood<T>(host: Patience, draw: () => T): T {
  const patient = host.patientShaders;
  host.patientShaders = false;
  try {
    return draw();
  } finally {
    host.patientShaders = patient;
  }
}

/** The ambient light and reflections of a sky. `sky` stays the caller's. */
export function bakeSkyLight(host: Patience, sky: pc.Texture): pc.Texture {
  return drawnForGood(host, () => bake(sky));
}

function bake(sky: pc.Texture) {
  const source = pc.EnvLighting.generateLightingSource(sky),
    atlas = pc.EnvLighting.generateAtlas(source);
  source.destroy();
  return atlas;
}

/**
 * The same a draw at a time, for a sky baked in mid-battle: all of it at once
 * was 43 to 84 ms of the graphics chip's time in one picture (Tesla T4,
 * 2026-12-28). The steps are those of the engine's EnvLighting.generateAtlas.
 */
export function* bakeSkyLightSteps(host: Patience, sky: pc.Texture): Work<pc.Texture> {
  const source = drawnForGood(host, () => pc.EnvLighting.generateLightingSource(sky));
  let atlas: pc.Texture | undefined,
    whole = false;
  try {
    yield;
    const target = (atlas = new pc.Texture(sky.device, {
      name: "envAtlas",
      width: 512,
      height: 512,
      format: pc.PIXELFORMAT_RGBA8,
      type: pc.TEXTURETYPE_RGBP,
      projection: pc.TEXTUREPROJECTION_EQUIRECT,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
      mipmaps: false,
    }));
    for (const step of atlasSteps()) {
      drawnForGood(host, () => pc.reprojectTexture(source, target, step));
      yield;
    }
    whole = true;
    return target;
  } finally {
    source.destroy();
    // Given up half way, for another sky.
    if (!whole) atlas?.destroy();
  }
}

/** What goes where in a 512 pixel atlas: the sky's own levels, its reflections from sharp to dull, the light in shade. */
export function atlasSteps() {
  const rect = (x: number, y: number, w: number, h: number) => ({ rect: new pc.Vec4(x, y, w, h), seamPixels: 1 });
  const steps: NonNullable<Parameters<typeof pc.reprojectTexture>[2]>[] = [];
  for (let i = 0, x = 0; i < 6; i++) {
    steps.push({ numSamples: 1, ...rect(x, x, 512 >> i, 256 >> i) });
    x += 256 >> i;
  }
  for (let i = 1, y = 256; i < 7; i++) {
    const height = 256 >> i;
    steps.push({
      numSamples: 1024,
      distribution: "ggx",
      specularPower: Math.max(1, 2048 >> (i * 2)),
      ...rect(0, y, 512 >> i, height),
    });
    y += height;
  }
  steps.push({ numSamples: 2048, distribution: "lambert", ...rect(128, 384, 64, 32) });
  return steps;
}

const asked = new WeakSet<pc.GraphicsDevice>();
/**
 * Sets the driver compiling the bake's shaders behind the page, so the wait in
 * `bakeSkyLight` is short. Draws nothing worth keeping, so it only runs while
 * unfinished shaders are skipped. `sky` is of the kind that will be baked.
 */
export function askForBakeShaders(host: Patience, device: pc.GraphicsDevice, sky: () => pc.Texture) {
  const behind = !!(device as unknown as { extParallelShaderCompile?: unknown }).extParallelShaderCompile;
  if (!behind || !host.patientShaders || asked.has(device)) return;
  asked.add(device);
  const blank = sky();
  bake(blank).destroy();
  blank.destroy();
}

/**
 * Lets the scene's materials ask for the shaders they will have under a sky that is still being made.
 * Returns how to take the blank one away again; nothing may be drawn with it.
 */
export function standInSky(app: pc.AppBase) {
  const { scene, graphicsDevice: device } = app;
  if (scene.skybox || scene.envAtlas) return () => {};
  const blank = (cubemap: boolean) =>
    new pc.Texture(device, {
      name: "sky to come",
      width: 4,
      height: 4,
      mipmaps: false,
      cubemap,
      // As the sky (render/sky-light.ts) and the engine's atlas of its light are kept.
      ...(cubemap ? { format: pc.PIXELFORMAT_SRGBA8 } : { format: pc.PIXELFORMAT_RGBA8, type: pc.TEXTURETYPE_RGBP }),
    });
  const sky = (scene.skybox = blank(true)),
    atlas = (scene.envAtlas = blank(false));
  return () => {
    if (scene.skybox === sky) scene.skybox = null as unknown as pc.Texture;
    if (scene.envAtlas === atlas) scene.envAtlas = null as unknown as pc.Texture;
    sky.destroy();
    atlas.destroy();
  };
}
