// Cheaper light for a graphics chip too slow for the full one, which spends most
// of a frame working out the colour of each pixel: a basic computer that starts
// at Low (src/basic-computer.ts). Chosen before anything compiles, for as long
// as the page is open; `?plain=0` keeps the full light.
//
// - The sky's reflection is read once instead of two or three times, at the
//   nearest of its blurred sizes.
// - The inks are laid on the finished colour (print-look.ts), which was then
//   made linear again only for the shader's last line to undo it.
// - Materials may leave out relief, shine and close-up wear (src/render/materials.ts).
import type * as pc from "playcanvas";
import { deviceChunks, setMaterialChunk } from "./shader-chunks";

export const plainLight = { on: false };

const names = ["reflectionEnvHQPS", "reflectionEnvPS"];
// The whole of the engine's function, up to the brace at the start of a line.
const body = /(vec3 calcReflection\(vec3 reflDir, float gloss\) \{)[\s\S]*?\n\}/;

/** The sky's reflection in one read, or undefined when the engine's source no longer has the function. */
export const oneReadSky = (chunk: string) =>
  body.test(chunk)
    ? chunk.replace(
        body,
        `$1
	vec3 dir = cubeMapProject(reflDir) * vec3(-1.0, 1.0, 1.0);
	float level = floor(saturate(1.0 - gloss) * 5.0 + 0.5);
	return processEnvironment({reflectionDecode}(texture2D({LIT_ENV_ATLAS}, mapRoughnessUv(toSphericalUv(dir), level))));
}`,
      )
    : undefined;
const noSky = (chunk: string) => chunk.replace(body, "$1\n\treturn vec3(0.0);\n}");

const inked =
  /  if \(bmPrint\.x > 1\.5\) \{([\s\S]*?)    vec3 plain = pow\(([^;]*)\);([\s\S]*?)    color = pow\((max\(mix\([^;]*?vec3\(0\.0\)\)), vec3\(2\.2\)\);\n  \}/;
const last = "return pow(color + 0.0000001, vec3(1.0 / 2.2));";
/** The tone map and the shader's last line, with the way to linear and back left out. The picture is the same. */
export function screenColour(toneMap: string, gamma: string) {
  if (!inked.test(toneMap) || !gamma.includes(last)) return undefined;
  return {
    toneMap: toneMap.replace(
      inked,
      `  #if (GAMMA == SRGB)
  vec3 plain = pow($2);
  color = plain;
  if (bmPrint.x > 1.5) {$1$3    color = $4;
  }
  bmOnScreen = true;
  #endif`,
    ),
    gamma: `bool bmOnScreen = false;\n${gamma.replace(last, `if (bmOnScreen) return color;\n\t\t${last}`)}`,
  };
}

/** Call once the tone map is in place, before anything compiles. */
export function installPlainLight(device: pc.GraphicsDevice) {
  plainLight.on = true;
  const chunks = deviceChunks(device);
  for (const name of names) {
    const chunk = oneReadSky(chunks?.get(name) ?? "");
    if (chunk) chunks!.set(name, chunk);
  }
  const colour = screenColour(chunks?.get("tonemappingNeutralPS") ?? "", chunks?.get("gammaPS") ?? "");
  if (!colour) return;
  chunks!.set("tonemappingNeutralPS", colour.toneMap);
  chunks!.set("gammaPS", colour.gamma);
}

/** A surface that throws back none of the sky. */
export function dullSurface(device: pc.GraphicsDevice, material: pc.Material) {
  const chunks = deviceChunks(device);
  for (const name of names) {
    const chunk = chunks?.get(name);
    if (chunk) setMaterialChunk(material, name, noSky(chunk));
  }
}
