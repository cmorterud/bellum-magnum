import * as pc from "playcanvas";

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
