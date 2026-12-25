import type * as pc from "playcanvas";

// Clouds of smoke and dust, for the passes that work from the scene's depth.
// Smoke writes no depth, so those passes see straight through it: the print's
// keylines (print-look.ts) and the occlusion (ssao-fade.ts) drew the men and
// walls behind a cloud on top of it, as clear outlines on white. Here a cloud
// is an ellipsoid, and a pixel is veiled by the metres of it that lie between
// the eye and what the pixel shows. It costs nothing while no cloud hangs.

// `drawn`: a cloud's billows are thin at its rim, and a veil out to there would show as a bare dome round it.
export const smokeVeil = { most: 12, from: 0.3, drawn: 0.85 };

export interface VeilCloud {
  x: number;
  y: number;
  z: number;
  /** Half its width, and half its height. */
  radius: number;
  height: number;
  /** 0 to 1. */
  density: number;
}

/** `opaque`: metres of the thickest cloud that hide all behind them. */
export const smokeVeilGLSL = `
uniform float bmVeilCount;
uniform vec4 bmVeilAt[${smokeVeil.most}]; // from the eye, and how thick it is
uniform vec4 bmVeilSize[${smokeVeil.most}]; // 1 over its half width, half height and half width
uniform mat3 bmVeilView; // the eye's right, up and back
uniform float bmVeilOpaque;
// \`seen\` is where the pixel lies as the camera sees it, looking along -z.
// x: how hidden it is. y: the same, but easing in from the cloud's rim, for what would draw that rim as a line.
vec2 bmVeil(highp vec3 seen) {
  if (bmVeilCount < 0.5) return vec2(0.0);
  highp vec3 ray = bmVeilView * seen;
  float far = length(ray), thick = 0.0, deep = 0.0;
  for (int i = 0; i < ${smokeVeil.most}; i++) {
    if (float(i) >= bmVeilCount) break;
    highp vec3 d = ray * bmVeilSize[i].xyz, o = bmVeilAt[i].xyz * bmVeilSize[i].xyz;
    highp float a = max(dot(d, d), 1e-9), b = dot(o, d), h = b * b - a * (dot(o, o) - 1.0);
    if (h <= 0.0) continue;
    deep = max(deep, smoothstep(0.0, 0.6, h / a) * min(bmVeilAt[i].w * 2.0, 1.0));
    h = sqrt(h);
    thick += (clamp((b + h) / a, 0.0, 1.0) - clamp((b - h) / a, 0.0, 1.0)) * far * bmVeilAt[i].w;
  }
  float veil = smoothstep(${smokeVeil.from.toFixed(2)}, bmVeilOpaque, thick);
  return vec2(veil, veil * deep);
}
`;

/** The clouds nearest the eye, no more than the shaders take. */
export function nearestVeils(clouds: readonly VeilCloud[], eye: { x: number; y: number; z: number }): readonly VeilCloud[] {
  if (clouds.length <= smokeVeil.most) return clouds;
  const away = (c: VeilCloud) => Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z) - c.radius;
  return [...clouds].sort((a, b) => away(a) - away(b)).slice(0, smokeVeil.most);
}

class SmokeVeil {
  private readonly at = new Float32Array(smokeVeil.most * 4);
  private readonly size = new Float32Array(smokeVeil.most * 4);
  private readonly view = new Float32Array(9);
  private readonly ids: pc.ScopeId[];
  constructor(device: pc.GraphicsDevice) {
    this.ids = ["bmVeilCount", "bmVeilAt[0]", "bmVeilSize[0]", "bmVeilView", "bmVeilOpaque"].map((name) => device.scope.resolve(name));
    this.send(0, 1);
  }
  private send(count: number, opaque: number) {
    [count, this.at, this.size, this.view, opaque].forEach((value, i) => {
      this.ids[i].setValue(value);
    });
  }
  /** For the picture about to be drawn from `eye`. */
  set(clouds: readonly VeilCloud[], eye: pc.Entity, opaque: number) {
    if (!clouds.length) return this.ids[0].setValue(0);
    const from = eye.getPosition(),
      near = nearestVeils(clouds, from);
    near.forEach((c, i) => {
      this.at.set([c.x - from.x, c.y - from.y, c.z - from.z, c.density], i * 4);
      const across = 1 / (c.radius * smokeVeil.drawn);
      this.size.set([across, 1 / (c.height * smokeVeil.drawn), across, 0], i * 4);
    });
    const { right, up, forward } = eye;
    this.view.set([right.x, right.y, right.z, up.x, up.y, up.z, -forward.x, -forward.y, -forward.z]);
    this.send(near.length, opaque);
  }
}

const veils = new WeakMap<pc.GraphicsDevice, SmokeVeil>();
/** The device's own. */
export function smokeVeilOf(device: pc.GraphicsDevice) {
  let veil = veils.get(device);
  if (!veil) veils.set(device, (veil = new SmokeVeil(device)));
  return veil;
}
