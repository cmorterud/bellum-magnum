import type * as pc from "playcanvas";
import { deviceChunks } from "./shader-chunks";

// The sun's soft shadow filter (PCF5, nine depth-compare fetches a pixel) is
// the biggest per-pixel cost of the scene pass: on the T4 at a Retina-sized
// canvas (3200x1800) the pass took 7.4 ms with shadows, 6.3 with PCF3 and
// 2.8 without any (Dec 20, PR 614). Its extra softness over PCF3 (four
// fetches) is one shadow-map texel, which only shows up close: past
// `shadowFilterRules.near` metres a texel of the near cascades is a pixel or
// two across. So beyond that distance the filter takes PCF3's four fetches,
// with a dithered seam so no line shows, and the near ground keeps PCF5.
// `?pcfnear=0` keeps PCF5 everywhere.
export const shadowFilterRules = { near: 14, seam: 4 };

const pcf3 = `
float _bmShadowPCF3x3(SHADOWMAP_ACCEPT(shadowMap), vec3 shadowCoord, vec3 shadowParams) {
	float z = shadowCoord.z;
	vec2 uv = shadowCoord.xy * shadowParams.x;
	float shadowMapSizeInv = 1.0 / shadowParams.x;
	vec2 base_uv = floor(uv + 0.5);
	float s = (uv.x + 0.5 - base_uv.x);
	float t = (uv.y + 0.5 - base_uv.y);
	base_uv -= vec2(0.5);
	base_uv *= shadowMapSizeInv;
	float sum = 0.0;
	float uw0 = (3.0 - 2.0 * s);
	float uw1 = (1.0 + 2.0 * s);
	float u0 = (2.0 - s) / uw0 - 1.0;
	float u1 = s / uw1 + 1.0;
	float vw0 = (3.0 - 2.0 * t);
	float vw1 = (1.0 + 2.0 * t);
	float v0 = (2.0 - t) / vw0 - 1.0;
	float v1 = t / vw1 + 1.0;
	u0 = u0 * shadowMapSizeInv + base_uv.x;
	v0 = v0 * shadowMapSizeInv + base_uv.y;
	u1 = u1 * shadowMapSizeInv + base_uv.x;
	v1 = v1 * shadowMapSizeInv + base_uv.y;
	sum += uw0 * vw0 * textureShadow(shadowMap, vec3(u0, v0, z));
	sum += uw1 * vw0 * textureShadow(shadowMap, vec3(u1, v0, z));
	sum += uw0 * vw1 * textureShadow(shadowMap, vec3(u0, v1, z));
	sum += uw1 * vw1 * textureShadow(shadowMap, vec3(u1, v1, z));
	sum *= 1.0f / 16.0;
	return sum;
}
`;

// The engine's PCF5 chunk with its directional entry point choosing the
// filter by view depth. Spot lights keep the full filter.
export function nearShadowFilterChunk(engineChunk: string, rules = shadowFilterRules) {
  const entry =
    /float getShadowPCF5x5\(SHADOWMAP_ACCEPT\(shadowMap\), vec3 shadowCoord, vec4 shadowParams\) \{\s*return _getShadowPCF5x5\(SHADOWMAP_PASS\(shadowMap\), shadowCoord, shadowParams\.xyz\);\s*\}/;
  if (!entry.test(engineChunk)) return undefined;
  const near = rules.near.toFixed(1),
    seam = rules.seam.toFixed(1);
  return (
    pcf3 +
    engineChunk.replace(
      entry,
      `float getShadowPCF5x5(SHADOWMAP_ACCEPT(shadowMap), vec3 shadowCoord, vec4 shadowParams) {
	float bmDepth = 1.0 / gl_FragCoord.w;
	float bmDither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
	if (bmDepth > ${near} + bmDither * ${seam}) return _bmShadowPCF3x3(SHADOWMAP_PASS(shadowMap), shadowCoord, shadowParams.xyz);
	return _getShadowPCF5x5(SHADOWMAP_PASS(shadowMap), shadowCoord, shadowParams.xyz);
}`,
    )
  );
}

// Installs the chunk for every shader the device builds from now on.
export function installNearShadowFilter(device: pc.GraphicsDevice) {
  const chunks = deviceChunks(device),
    engine = chunks?.get("shadowPCF5PS"),
    built = engine && nearShadowFilterChunk(engine),
    shape = typeof location === "undefined" ? "" : (new URLSearchParams(location.search).get("pcfshape") ?? "");
  let chunk = built;
  if (!chunk) return false;
  if (shape.includes("e")) chunk = engine!;
  if (shape.includes("o"))
    chunk = built!
      .replace(pcf3, one)
      .replace(
        /if \(bmDepth >[^\n]*\n[^\n]*\n/,
        (m) => `return bmOne(SHADOWMAP_PASS(shadowMap), shadowCoord, shadowParams.x, ${m.slice(4, m.indexOf(") return"))});\n`,
      );
  if (shape.includes("l"))
    chunk = chunk
      .replaceAll("textureShadow(shadowMap, ", "textureLod(shadowMap, ")
      .replace(/(textureLod\(shadowMap, (?:vec3\([^)]*\)|at))\)/g, "$1, 0.0)");
  chunks!.set("shadowPCF5PS", chunk);
  return true;
}

const one = `
float bmOne(SHADOWMAP_ACCEPT(shadowMap), vec3 shadowCoord, float size, bool far) {
	vec2 uv = shadowCoord.xy * size;
	vec2 base = floor(uv + 0.5);
	vec2 st = uv + 0.5 - base;
	base = (base - 0.5) / size;
	vec3 wx, wy, ox, oy;
	if (far) {
		wx = vec3(3.0 - 2.0 * st.x, 1.0 + 2.0 * st.x, 0.0);
		wy = vec3(3.0 - 2.0 * st.y, 1.0 + 2.0 * st.y, 0.0);
		ox = vec3((2.0 - st.x) / wx.x - 1.0, st.x / wx.y + 1.0, 0.0);
		oy = vec3((2.0 - st.y) / wy.x - 1.0, st.y / wy.y + 1.0, 0.0);
	} else {
		wx = vec3(4.0 - 3.0 * st.x, 7.0, 1.0 + 3.0 * st.x);
		wy = vec3(4.0 - 3.0 * st.y, 7.0, 1.0 + 3.0 * st.y);
		ox = vec3((3.0 - 2.0 * st.x) / wx.x - 2.0, (3.0 + st.x) / 7.0, st.x / wx.z + 2.0);
		oy = vec3((3.0 - 2.0 * st.y) / wy.x - 2.0, (3.0 + st.y) / 7.0, st.y / wy.z + 2.0);
	}
	int n = far ? 2 : 3;
	float sum = 0.0;
	for (int j = 0; j < n; j++)
		for (int i = 0; i < n; i++) {
			vec3 at = vec3(base + vec2(ox[i], oy[j]) / size, shadowCoord.z);
			sum += wx[i] * wy[j] * textureShadow(shadowMap, at);
		}
	return far ? sum / 16.0 : clamp(sum / 144.0, 0.0, 1.0);
}
`;
