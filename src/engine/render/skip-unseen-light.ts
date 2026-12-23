import type * as pc from "playcanvas";
import { deviceChunks } from "./shader-chunks";

// The engine's lit shader does two dear things whose result it then multiplies
// by nothing. Neither is ever seen, so both are left out where that is so:
//
// - on a face turned from the sun it still reads the sun's shadow map (four to
//   nine reads a pixel, src/engine/render/shadow-filter.ts) and works out the
//   sun's glint;
// - on anything duller than a gloss of 0.8, which is nearly everything here, it
//   still reads the sharp sky picture the blurred ones replace.
//
// `?skipunseen=0` keeps the engine's own.

// The sun (any direct light): done as soon as the face is known to look away.
export function skipShadedLightChunk(engineChunk: string) {
  const lit = /(\n[\t ]*dAtten \*= getLightDiffuse\(litArgs_worldNormal, vec3\(0\.0\), dLightDirNormW\);)/;
  if (!lit.test(engineChunk)) return undefined;
  return engineChunk.replace(
    lit,
    `$1
		#if !defined(LIT_SHADOW_CATCHER)
			if (dAtten <= 0.0) return;
		#endif`,
  );
}

// The sky's reflection: the sharp picture counts for 1 - min(level, 1).
export function skipSharpSkyChunk(engineChunk: string) {
  const sharp = /vec3 sharp = (\{reflectionCubemapDecode\}\(textureCube\(\{LIT_ENV_CUBEMAP\}, dir\)\));/;
  if (!sharp.test(engineChunk)) return undefined;
  return engineChunk.replace(sharp, "vec3 sharp = vec3(0.0);\n\tif (level < 1.0) sharp = $1;");
}

// Installs both for every shader the device builds from now on.
export function installSkipUnseenLight(device: pc.GraphicsDevice) {
  const chunks = deviceChunks(device);
  let installed = 0;
  for (const [name, change] of [
    ["lightFunctionLightPS", skipShadedLightChunk],
    ["reflectionEnvHQPS", skipSharpSkyChunk],
  ] as const) {
    const engine = chunks?.get(name),
      chunk = engine && change(engine);
    if (!chunk) continue;
    chunks!.set(name, chunk);
    installed++;
  }
  return installed;
}
