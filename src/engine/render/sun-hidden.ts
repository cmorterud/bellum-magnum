import * as pc from "playcanvas";

// The print and the comic draw the sun as a flat disc in the last pass, over
// whatever has no depth: a shell's smoke, a column of earth. This says how much
// of the sky behind a pixel is covered, by what the sky alone would have been
// there. Only what darkens it counts, so thin cloud and flashes leave the sun.
// A cloud of smoke as pale as the sky is the veil's (smoke-veil.ts).

/** The share of the sky's light that must be lost before the sun begins to go, and where it is gone. */
export const sunHidden = { from: 0.22, gone: 0.42 };

/** Needs `sceneTexture` and the eye's own axes (applyPrint). `lens` is the pixel, a metre out. */
export const sunHiddenGLSL = `
uniform samplerCube bmSky;
uniform float skyboxIntensity;
uniform mat3 cubeMapRotationMatrix;
float bmSunHidden(vec2 uv, vec2 lens) {
  vec3 way = (bmPrintAhead + bmPrintRight * lens.x + bmPrintUp * lens.y) * cubeMapRotationMatrix;
  vec3 bare = textureLod(bmSky, way * vec3(-1.0, 1.0, 1.0), 0.0).rgb * skyboxIntensity;
  vec3 left = texture2DLod(sceneTexture, uv, 0.0).rgb / max(bare, vec3(1e-3));
  // Brown earth takes the blue first.
  return smoothstep(${sunHidden.from.toFixed(2)}, ${sunHidden.gone.toFixed(2)}, 1.0 - min(left.r, min(left.g, left.b)));
}
`;

const blanks = new WeakMap<pc.GraphicsDevice, pc.Texture>();
/** Before a sky is made there is none to compare with, but the shader must hold a texture. */
export function skyToCompare(device: pc.GraphicsDevice, sky: pc.Texture | null | undefined) {
  if (sky?.cubemap) return sky;
  let blank = blanks.get(device);
  if (!blank) {
    blank = new pc.Texture(device, {
      name: "no sky",
      cubemap: true,
      width: 1,
      height: 1,
      format: pc.PIXELFORMAT_SRGBA8,
      mipmaps: false,
      levels: [Array.from({ length: 6 }, () => new Uint8Array(4))],
    });
    blanks.set(device, blank);
  }
  return blank;
}
