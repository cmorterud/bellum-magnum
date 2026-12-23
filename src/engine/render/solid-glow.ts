// Light that also covers what is behind it. Fire drawn by adding light alone
// washes out against a bright sky: the orange lands on cream and comes out as
// a pale pink disc. Here a glow's brightness is added and its opacity takes
// away the background, each on its own, so the same quad can be a solid hot
// core (opacity 1) or pure light (opacity 0), and one draw holds both.
import * as pc from "playcanvas";
import { deviceChunks, setMaterialChunk } from "./shader-chunks";

// The engine's premultiplied output dims the colour by the opacity as well.
const outputAlpha = `
	gl_FragColor.a = litArgs_opacity;
`;

// The tone curve turns a very bright orange toward white all at once, which
// is salmon pink. Real fire goes yellow first as it gets hotter, so heat past
// full brightness climbs in green, then blue. Signal red (hardly any green)
// is left red.
const heat = `
	float bmHeat = max(dEmission.r, max(dEmission.g, dEmission.b));
	float bmFire = smoothstep(0.025, 0.08, dEmission.g / max(bmHeat, 0.0001)) * step(dEmission.b, dEmission.r);
	// Thin flame over a pale sky mixes to salmon: orange gets more yellow, less blue.
	float bmThin = bmFire * (1.0 - smoothstep(0.15, 0.4, dEmission.g / max(bmHeat, 0.0001)));
	dEmission *= mix(vec3(1.0), vec3(1.0, 1.7, 0.4), bmThin);
	bmHeat = max(dEmission.r, max(dEmission.g, dEmission.b));
	if (bmHeat > 1.0) {
		vec3 bmHue = dEmission / bmHeat;
		float bmOver = bmHeat - 1.0;
		vec3 bmHot = vec3(bmHue.r, mix(bmHue.g, max(bmHue.g, 0.9), 1.0 - exp(-bmOver * 0.45)), mix(bmHue.b, max(bmHue.b, 0.7), 1.0 - exp(-bmOver * 0.13)));
		dEmission = mix(dEmission, bmHot * (1.0 + 1.8 * (1.0 - exp(-bmOver * 0.35))), bmFire);
	}
}
`;
/** The engine's emission chunk with that heat ramp at its end, or undefined when it can't be found. */
export function heatedEmission(engine: string | undefined) {
  const end = engine?.lastIndexOf("}") ?? -1;
  return end > 0 && engine!.includes("dEmission") ? engine!.slice(0, end) + heat : undefined;
}

/** Makes an unlit glow material solid: opacity is `map`'s red channel times the vertex alpha. */
export function solidGlow(material: pc.StandardMaterial, map: pc.Texture, device: pc.GraphicsDevice) {
  material.opacityMap = map;
  material.opacityMapChannel = "r";
  material.opacityVertexColor = true;
  material.opacityVertexColorChannel = "a";
  material.blendType = pc.BLEND_PREMULTIPLIED;
  setMaterialChunk(material, "outputAlphaPS", outputAlpha);
  const emission = heatedEmission(deviceChunks(device)?.get("emissivePS"));
  if (emission) setMaterialChunk(material, "emissivePS", emission);
}
