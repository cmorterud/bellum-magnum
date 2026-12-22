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

const pcf3WGSL = `
fn _bmShadowPCF3x3(shadowMap: texture_depth_2d, shadowMapSampler: sampler_comparison, shadowCoord: vec3f, shadowParams: vec3f) -> f32 {
	let z = shadowCoord.z;
	let uv = shadowCoord.xy * shadowParams.x;
	let texel = 1.0 / shadowParams.x;
	let whole = floor(uv + 0.5);
	let s = uv.x + 0.5 - whole.x;
	let t = uv.y + 0.5 - whole.y;
	let corner = (whole - vec2f(0.5)) * texel;
	let uw0 = 3.0 - 2.0 * s;
	let uw1 = 1.0 + 2.0 * s;
	let vw0 = 3.0 - 2.0 * t;
	let vw1 = 1.0 + 2.0 * t;
	let u0 = ((2.0 - s) / uw0 - 1.0) * texel + corner.x;
	let u1 = (s / uw1 + 1.0) * texel + corner.x;
	let v0 = ((2.0 - t) / vw0 - 1.0) * texel + corner.y;
	let v1 = (t / vw1 + 1.0) * texel + corner.y;
	var sum = uw0 * vw0 * textureSampleCompareLevel(shadowMap, shadowMapSampler, vec2f(u0, v0), z);
	sum += uw1 * vw0 * textureSampleCompareLevel(shadowMap, shadowMapSampler, vec2f(u1, v0), z);
	sum += uw0 * vw1 * textureSampleCompareLevel(shadowMap, shadowMapSampler, vec2f(u0, v1), z);
	sum += uw1 * vw1 * textureSampleCompareLevel(shadowMap, shadowMapSampler, vec2f(u1, v1), z);
	return sum / 16.0;
}
`;

// nearShadowFilterChunk for WebGPU.
export function nearShadowFilterWGSL(engineChunk: string, rules = shadowFilterRules) {
  const entry = "\treturn _getShadowPCF5x5(shadowMap, shadowMapSampler, shadowCoord, shadowParams.xyz);",
    directional = engineChunk.indexOf("fn getShadowPCF5x5("),
    at = engineChunk.indexOf(entry, directional);
  // The first call after the directional entry point must be its own.
  if (directional < 0 || at < 0 || engineChunk.slice(directional, at).includes("}")) return undefined;
  const choose = `	let bmDepth = 1.0 / pcPosition.w;
	let bmDither = fract(52.9829189 * fract(dot(pcPosition.xy, vec2f(0.06711056, 0.00583715))));
	if (bmDepth > ${rules.near.toFixed(1)} + bmDither * ${rules.seam.toFixed(1)}) {
		return _bmShadowPCF3x3(shadowMap, shadowMapSampler, shadowCoord, shadowParams.xyz);
	}
`;
  return pcf3WGSL + engineChunk.slice(0, at) + choose + engineChunk.slice(at);
}

// Installs the chunk for every shader the device builds from now on.
export function installNearShadowFilter(device: pc.GraphicsDevice) {
  const chunks = deviceChunks(device),
    engine = chunks?.map.get("shadowPCF5PS");
  const chunk = engine && (chunks!.language === "wgsl" ? nearShadowFilterWGSL(engine) : nearShadowFilterChunk(engine));
  if (!chunk) return false;
  chunks!.map.set("shadowPCF5PS", chunk);
  return true;
}
