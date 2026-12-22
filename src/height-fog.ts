import { visualSwitch } from "./visual-switches";
import * as pc from "playcanvas";
import type { MapLook } from "./map-look";
import { deviceChunks, type ChunkPair } from "./engine/render/shader-chunks";

// Height fog with sun in-scatter (visual upgrades idea 2), on every level.
//
// The engine's linear fog depends only on distance, so a ridge 20 m up fogged
// as much as the trench at its foot, and haze looked the same toward and away
// from the sun. This replaces the fog chunk's fragment path:
//
// - Height: the fog's distance is shortened by how high the ray runs above
//   `ref` (exp(-falloff * height)), so mist lies in the low ground and pools in
//   trenches while ridges, treetops and the sky line stay crisp. Past 60% of
//   the fog's end the relief fades out and everything still reaches full fog
//   at the end, so nothing pops at the far clip and backdrops still melt into
//   the sky.
// - Sun: looking toward the sun, the fog colour warms toward the sky's glow
//   colour (a forward-scattering lobe); away from it, it keeps the horizon.
//
// The fragment's world position comes from gl_FragCoord and the camera's
// inverse view-projection (uniforms set every frame), so every shader that
// includes the fog chunk works, not only StandardMaterial. Vertex fog is left
// as the engine had it. Cost: about 30 ALU per fogged pixel, no textures.
// Switched by a uniform (bmFog.x), so a map without it compiles nothing
// different; `?heightfog=0` keeps the engine chunk for profiling. Presentation only: bots' sight is untouched.

export interface HeightFog {
  falloff: number;
  ref: number;
  glow: number;
}

// Maps tune with MapLook.heightFog; these defaults suit open ground at dawn.
export const heightFogDefault: HeightFog = { falloff: 0.07, ref: 0, glow: 0.45 };

export function heightFogFor(look: MapLook, night: boolean, enabled = heightFogEnabled()): HeightFog | undefined {
  if (!enabled || look.heightFog === null) return undefined;
  const fog = { ...heightFogDefault, ...(look.heightFog ?? {}) };
  // A night sky has no sun to scatter.
  if (night) fog.glow = 0;
  return fog;
}

export const heightFogEnabled = () => visualSwitch("heightfog");

const fogGLSL = `
float dBlendModeFogFactor = 1.0;
#if (FOG != NONE)
	uniform vec3 fog_color;
	#if (FOG == LINEAR)
		uniform float fog_start;
		uniform float fog_end;
	#else
		uniform float fog_density;
	#endif
#endif
#ifdef VERTEXSHADER
	float getFogFactor(float depth) {
		float fogFactor = 0.0;
		#if (FOG == LINEAR)
			fogFactor = (fog_end - depth) / (fog_end - fog_start);
		#elif (FOG == EXP)
			fogFactor = exp(-depth * fog_density);
		#elif (FOG == EXP2)
			fogFactor = exp(-depth * depth * fog_density * fog_density);
		#endif
		return clamp(fogFactor, 0.0, 1.0);
	}
	vec3 addFog(vec3 color, float depth) {
		#if (FOG != NONE)
			return mix(fog_color * dBlendModeFogFactor, color, getFogFactor(depth));
		#endif
		return color;
	}
#else
	// x: on, y: falloff per metre, z: reference height, w: sun glow.
	uniform vec4 bmFog;
	uniform vec3 bmFogSun;
	uniform vec3 bmFogGlow;
	uniform vec3 bmFogEye;
	uniform vec2 bmFogViewport;
	uniform mat4 bmFogInvViewProj;
	vec3 bmFogWorld() {
		vec4 ndc = vec4(gl_FragCoord.xy / bmFogViewport * 2.0 - 1.0, gl_FragCoord.z * 2.0 - 1.0, 1.0);
		vec4 w = bmFogInvViewProj * ndc;
		return w.xyz / w.w;
	}
	float getFogFactor() {
		float depth = gl_FragCoord.z / gl_FragCoord.w;
		float fogFactor = 0.0;
		#if (FOG == LINEAR)
			if (bmFog.x > 0.5) {
				vec3 p = bmFogWorld();
				// Mean height of the ray above the reference, clamped so
				// ground below it thickens the fog by at most 60%.
				float above = 0.5 * (p.y + bmFogEye.y) - bmFog.z;
				float thin = clamp(exp(-bmFog.y * above), 0.0, 1.6);
				depth *= mix(thin, 1.0, smoothstep(0.6 * fog_end, fog_end, depth));
			}
			fogFactor = (fog_end - depth) / (fog_end - fog_start);
		#elif (FOG == EXP)
			fogFactor = exp(-depth * fog_density);
		#elif (FOG == EXP2)
			fogFactor = exp(-depth * depth * fog_density * fog_density);
		#endif
		return clamp(fogFactor, 0.0, 1.0);
	}
	vec3 bmFogColor() {
		#if (FOG != NONE)
			if (bmFog.x > 0.5 && bmFog.w > 0.0) {
				vec3 view = normalize(bmFogWorld() - bmFogEye);
				float sun = pow(max(dot(view, bmFogSun), 0.0), 6.0);
				return mix(fog_color, bmFogGlow, sun * bmFog.w);
			}
			return fog_color;
		#else
			return vec3(0.0);
		#endif
	}
	vec3 addFog(vec3 color) {
		#if (FOG != NONE)
			return mix(bmFogColor() * dBlendModeFogFactor, color, getFogFactor());
		#endif
		return color;
	}
#endif
`;

const fogWGSL = `
#include "fogMathPS"
var<private> dBlendModeFogFactor : f32 = 1.0;
#if (FOG != NONE)
	uniform fog_color : vec3f;
	#if (FOG == LINEAR)
		uniform fog_start : f32;
		uniform fog_end : f32;
	#else
		uniform fog_density : f32;
	#endif
#endif
#ifdef VERTEXSHADER
	fn getFogFactor(depth: f32) -> f32 {
		#if (FOG == LINEAR)
			return evaluateFogFactorLinear(depth, uniform.fog_start, uniform.fog_end);
		#elif (FOG == EXP)
			return evaluateFogFactorExp(depth, uniform.fog_density);
		#elif (FOG == EXP2)
			return evaluateFogFactorExp2(depth, uniform.fog_density);
		#else
			return 1.0;
		#endif
	}
	fn addFog(color: vec3f, depth: f32) -> vec3f {
		#if (FOG != NONE)
			return mix(uniform.fog_color * dBlendModeFogFactor, color, getFogFactor(depth));
		#else
			return color;
		#endif
	}
#else
	#if (FOG != NONE)
		uniform bmFog: vec4f;
		uniform bmFogSun: vec3f;
		uniform bmFogGlow: vec3f;
		uniform bmFogEye: vec3f;
		uniform bmFogViewport: vec2f;
		uniform bmFogInvViewProj: mat4x4f;
		// The top row of the picture comes first here, the bottom one in GLSL.
		fn bmFogWorld() -> vec3f {
			let at = pcPosition.xy / uniform.bmFogViewport;
			let w = uniform.bmFogInvViewProj * vec4f(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, pcPosition.z * 2.0 - 1.0, 1.0);
			return w.xyz / w.w;
		}
		fn getFogFactor() -> f32 {
			var depth = pcPosition.z / pcPosition.w;
			#if (FOG == LINEAR)
				if (uniform.bmFog.x > 0.5) {
					let p = bmFogWorld();
					let above = 0.5 * (p.y + uniform.bmFogEye.y) - uniform.bmFog.z;
					let thin = clamp(exp(-uniform.bmFog.y * above), 0.0, 1.6);
					depth *= mix(thin, 1.0, smoothstep(0.6 * uniform.fog_end, uniform.fog_end, depth));
				}
				return evaluateFogFactorLinear(depth, uniform.fog_start, uniform.fog_end);
			#elif (FOG == EXP)
				return evaluateFogFactorExp(depth, uniform.fog_density);
			#else
				return evaluateFogFactorExp2(depth, uniform.fog_density);
			#endif
		}
		fn bmFogColor() -> vec3f {
			if (uniform.bmFog.x > 0.5 && uniform.bmFog.w > 0.0) {
				let view = normalize(bmFogWorld() - uniform.bmFogEye);
				let sun = pow(max(dot(view, uniform.bmFogSun), 0.0), 6.0);
				return mix(uniform.fog_color, uniform.bmFogGlow, sun * uniform.bmFog.w);
			}
			return uniform.fog_color;
		}
	#endif
	fn addFog(color: vec3f) -> vec3f {
		#if (FOG != NONE)
			return mix(bmFogColor() * dBlendModeFogFactor, color, getFogFactor());
		#else
			return color;
		#endif
	}
#endif
`;

export const fogChunk: ChunkPair = { glsl: fogGLSL, wgsl: fogWGSL };

export function installHeightFog(device: pc.GraphicsDevice) {
  const chunks = deviceChunks(device);
  if (!chunks) return false;
  chunks.map.set("fogPS", fogChunk[chunks.language]);
  return true;
}

const viewProj = new pc.Mat4(),
  inverse = new pc.Mat4();

// Per frame: the camera, the sun and the map's settings.
export function applyHeightFog(
  device: pc.GraphicsDevice,
  camera: pc.CameraComponent,
  fog: HeightFog | undefined,
  sun: [number, number, number],
  glow: [number, number, number],
) {
  const scope = device.scope;
  scope.resolve("bmFog").setValue(fog ? [1, fog.falloff, fog.ref, fog.glow] : [0, 0, 0, 0]);
  if (!fog) return;
  viewProj.mul2(camera.projectionMatrix, camera.viewMatrix);
  inverse.copy(viewProj).invert();
  scope.resolve("bmFogInvViewProj").setValue(inverse.data);
  const eye = camera.entity.getPosition();
  scope.resolve("bmFogEye").setValue([eye.x, eye.y, eye.z]);
  scope.resolve("bmFogSun").setValue(sun);
  scope.resolve("bmFogGlow").setValue(glow);
  scope.resolve("bmFogViewport").setValue([Math.max(1, device.width), Math.max(1, device.height)]);
}
