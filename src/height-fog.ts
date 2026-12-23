import { visualSwitch } from "./visual-switches";
import * as pc from "playcanvas";
import type { MapLook } from "./map-look";
import { deviceChunks } from "./engine/render/shader-chunks";
import { horizonHaze } from "./horizon-haze";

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
// - Skylines: toward one, the far land's haze goes over to the skyline's own
//   colour (src/horizon-haze.ts), so that it stands on the land before it.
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

const f = (v: number) => v.toFixed(3);

export const fogChunk = `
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
	// The skyline's colour and how far it shows (0: none), which way it lies
	// with the cosines of its reach, and the height it gives out over.
	uniform vec4 bmHaze;
	uniform vec4 bmHazeAt;
	uniform float bmHazeFoot;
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
				vec3 at = bmFogWorld();
				vec3 view = normalize(at - bmFogEye);
				float sun = pow(max(dot(view, bmFogSun), 0.0), 6.0);
				vec3 haze = mix(fog_color, bmFogGlow, sun * bmFog.w);
				#if (FOG == LINEAR)
					if (bmHaze.w > 0.0) {
						float land = smoothstep(${f(horizonHaze.near)} * fog_end, ${f(horizonHaze.far)} * fog_end, gl_FragCoord.z / gl_FragCoord.w);
						land *= smoothstep(bmHazeAt.z, bmHazeAt.w, dot(view.xz, bmHazeAt.xy) / max(length(view.xz), 0.001));
						land *= 1.0 - smoothstep(${f(horizonHaze.over[0])}, ${f(horizonHaze.over[1])}, at.y - bmHazeFoot);
						haze = mix(haze, bmHaze.rgb, land);
					}
				#endif
				return haze;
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

export function installHeightFog(device: pc.GraphicsDevice) {
  const chunks = deviceChunks(device);
  if (!chunks) return false;
  chunks.set("fogPS", fogChunk);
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

/** The skyline the far land darkens into: its colour (sRGB), where it lies and its foot. None: no haze of its own. */
export function applyHorizonHaze(device: pc.GraphicsDevice, haze?: { color: readonly number[]; sector: number[]; foot: number }) {
  const scope = device.scope;
  scope.resolve("bmHaze").setValue(haze ? [...haze.color.map((v) => v ** 2.2), 1] : [0, 0, 0, 0]);
  scope.resolve("bmHazeAt").setValue(haze?.sector ?? [1, 0, 1, 1]);
  scope.resolve("bmHazeFoot").setValue(haze?.foot ?? 0);
}
