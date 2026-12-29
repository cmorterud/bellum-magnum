// How soldiers (and the vehicles that share their material atlas) wear the
// battlefield: soil worked into hems, cuffs, knees and boots, and dust on
// every upward face (helmet crowns, shoulders, pack tops), both in the map's
// own earth. The soil's pattern is the atlas alpha (src/model-surfaces.ts);
// the colour and amount come from here, so one atlas serves every map.
// Render-only: nothing here touches the simulation.
import type { MapDefinition } from "./map";
import { comicLook, novelLook } from "./art-look";
import { mudLook } from "./uniform-mud";

export interface ModelWear {
  /** Linear RGB of the soil worked into cloth and leather. */
  soil: [number, number, number];
  /** Linear RGB of the dust settled on top faces. */
  dust: [number, number, number];
  /** 0..1: how strongly the atlas grime shows. */
  soilAmount: number;
  /** 0..1: how much dust lies on a face pointing straight up. */
  dustAmount: number;
}

const linear = (hex: string): [number, number, number] => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [16, 8, 0].map((shift) => (((n >> shift) & 255) / 255) ** 2.2) as [number, number, number];
};
const lighten = (c: [number, number, number], by: number): [number, number, number] =>
  c.map((v) => v + (1 - v) * by) as [number, number, number];

// Indoor and parade-ground battles: a little general grime, hardly any dust.
const clean = "#4d4334";

export function modelWear(map: Pick<MapDefinition, "id">): ModelWear {
  const look = mudLook(map);
  const soil = linear(look?.color ?? clean);
  // Pale chalk, sand and plaster read as dust more than as mud.
  const pale = (soil[0] + soil[1] + soil[2]) / 3 > 0.2;
  return {
    soil,
    dust: lighten(soil, pale ? 0.25 : 0.4),
    soilAmount: look ? 0.8 : 0.4,
    dustAmount: look ? (pale ? 0.22 : 0.16) : 0.06,
  };
}

/** How light the print makes cloth. Inked as a comic, a man is lighter: he has an outline to stand clear by. */
const clothLight = novelLook() ? 1.7 : comicLook() ? 1.25 : 0.88;

/** The poster's dye for cloth, for every shader that draws some: uniforms here, cloaks in cloak-shader.ts. */
export const printClothPS = `uniform float wearPrint;
// Printed as a poster (src/print-inks.ts), a man stands clear of the land he is
// on: his army's cloth in its own strong hue, field grey as slate blue, and a
// shade darker than the ground.
vec3 printCloth(vec3 c) {
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  float grey = smoothstep(-0.02, 0.06, (c.g - c.r) / max(l, 0.001)) * step(c.b, c.g * 1.1);
  vec3 hue = mix(l + (c - l) * 1.5, l * vec3(0.66, 1.02, 1.32), grey);
  return mix(c, max(hue, vec3(0.0)) * ${clothLight.toFixed(2)}, wearPrint);
}`;

/**
 * The engine's diffuse chunk plus wear. The atlas alpha is 1 - grime; dust
 * follows the vertex normal (world space, so a soldier lying down loses it
 * from his back and gains it on his side), broken up by the texture's own shade.
 */
export const modelWearDiffusePS = `
uniform vec3 material_diffuse;
uniform vec3 wearSoil;
uniform vec3 wearDust;
uniform vec2 wearAmount;
${printClothPS}
void getAlbedo() {
  dAlbedo = material_diffuse.rgb;
  float grime = 0.0;
  float grain = 1.0;
  #ifdef STD_DIFFUSE_TEXTURE
    vec4 texel = texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_UV}, {STD_TEXTURE_BIAS});
    vec3 albedoTexture = {STD_DIFFUSE_TEXTURE_DECODE}(texel).rgb;
    dAlbedo *= albedoTexture;
    grime = (1.0 - texel.a) * wearAmount.x;
    grain = albedoTexture.r;
  #endif
  #ifdef STD_DIFFUSE_VERTEX
    dAlbedo *= saturate(vVertexColor.{STD_DIFFUSE_VERTEX_CHANNEL});
  #endif
  if (wearPrint > 0.0) dAlbedo = printCloth(dAlbedo);
  dAlbedo = mix(dAlbedo, wearSoil * (0.55 + 0.6 * grain), grime);
  float up = smoothstep(0.7, 1.0, dVertexNormalW.y) * wearAmount.y;
  dAlbedo = mix(dAlbedo, wearDust * (0.7 + 0.4 * grain), up * smoothstep(0.55, 0.85, grain + 0.1));
}
`;
