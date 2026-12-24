import type * as pc from "playcanvas";

// Light from things that burn for a moment, such as a shell burst, on all that
// stands round them. The engine's own lights would each make every material's
// shader anew, a freeze in the middle of a battle, and cost every pixel of the
// scene. Here the finished scene is lit once, from its depth, in the pass that
// smooths its edges (temporal-aa.ts), which reads both already: no pass more,
// no shader more, and nothing at all while nothing burns.
//
// The colour of what is lit is not known there, only how it looks, so the
// light brightens it by a share: chalk flares up, mud less, men and trees keep
// their own hue. It casts no shadow; a face turned away gets less of it. The
// air round a light glows too, as far as the ground in front of it lets it show.

export const sceneGlow = { most: 4 };

export interface GlowLight {
  x: number;
  y: number;
  z: number;
  /** Metres at which nothing is left of it. */
  reach: number;
  /** How much brighter it makes what is right beside it, 1 for twice as bright. */
  r: number;
  g: number;
  b: number;
  /** Light the air right round it adds, in the scene's own units. */
  air: number;
}

export const sceneGlowGLSL = `
uniform float bmGlowCount;
uniform vec4 bmGlowAt[${sceneGlow.most}]; // as the camera sees it, and its reach
uniform vec4 bmGlowTint[${sceneGlow.most}]; // light on things, and in the air
uniform float bmGlowRise; // 1 in the picture a light goes up in
uniform vec2 bmGlowView; // half the view's width and height at 1 m
// What of it a colour takes: fire is its own light already, and would turn pink.
vec3 bmGlowOn(vec3 c, vec3 lit, vec3 air) {
  float hot = max(max(c.r, max(c.g, c.b)) - 0.7, 0.0);
  float fire = smoothstep(0.35, 0.85, 1.0 - c.b / max(c.r, 1e-4)) * smoothstep(0.08, 0.35, c.r);
  float takes = (1.0 - 0.9 * fire) / (1.0 + 12.0 * hot);
  return c * (1.0 + lit * takes) + air * takes;
}
void bmGlow(vec2 uv, float depth, out vec3 lit, out vec3 air) {
  lit = vec3(0.0);
  air = vec3(0.0);
  if (bmGlowCount < 0.5) return;
  vec3 ray = vec3((uv * 2.0 - 1.0) * bmGlowView, -1.0);
  vec3 at = ray * depth;
  vec3 facing = cross(dFdx(at), dFdy(at));
  facing /= max(length(facing), 1e-9);
  // Across the edge of a blade of grass there is no face to speak of.
  facing *= 1.0 - smoothstep(0.01, 0.05, fwidth(depth) / depth);
  float far = length(at);
  ray /= length(ray);
  for (int i = 0; i < ${sceneGlow.most}; i++) {
    if (float(i) >= bmGlowCount) break;
    vec4 light = bmGlowAt[i], tint = bmGlowTint[i];
    float share = 1.0 / (light.w * light.w);
    vec3 to = light.xyz - at;
    float away = dot(to, to) * share;
    float left = max(1.0 - away, 0.0);
    float turned = 0.5 + 0.5 * dot(facing, to / max(length(to), 1e-4));
    lit += tint.rgb * (left * left / (1.0 + 6.0 * away) * turned);
    // Nearest the line of sight comes to it, short of what it ends on.
    vec3 past = light.xyz - ray * clamp(dot(light.xyz, ray), 0.0, far);
    float haze = max(1.0 - 3.0 * dot(past, past) * share, 0.0);
    air += tint.rgb * (tint.a * haze * haze * haze);
  }
}
`;

const none: readonly GlowLight[] = [];

export class SceneGlow {
  private lights = none;
  private readonly at = new Float32Array(sceneGlow.most * 4);
  private readonly tint = new Float32Array(sceneGlow.most * 4);
  private readonly view = new Float32Array(2);
  private last = 0;
  private readonly ids: pc.ScopeId[];
  constructor(device: pc.GraphicsDevice) {
    this.ids = ["bmGlowCount", "bmGlowAt[0]", "bmGlowTint[0]", "bmGlowView", "bmGlowRise"].map((name) => device.scope.resolve(name));
    this.ids[0].setValue(0);
    this.ids[1].setValue(this.at);
    this.ids[2].setValue(this.tint);
    this.ids[3].setValue(this.view);
    this.ids[4].setValue(0);
  }
  /** What burns now, brightest first; the rest past `sceneGlow.most` is left out. */
  set(lights: readonly GlowLight[]) {
    this.lights = lights;
  }
  /** For the picture about to be drawn through `camera`. */
  aim(camera: { viewMatrix: pc.Mat4; projectionMatrix: pc.Mat4 }) {
    const count = Math.min(this.lights.length, sceneGlow.most);
    let total = 0;
    for (let i = 0; i < count; i++) total += this.lights[i].r;
    this.ids[0].setValue(count);
    this.ids[4].setValue(total > this.last ? 1 : 0);
    this.last = total;
    if (!count) return;
    const m = camera.viewMatrix.data,
      p = camera.projectionMatrix.data;
    this.view[0] = 1 / p[0];
    this.view[1] = 1 / p[5];
    for (let i = 0; i < count; i++) {
      const { x, y, z, reach, r, g, b, air } = this.lights[i];
      for (let row = 0; row < 3; row++) this.at[i * 4 + row] = m[row] * x + m[4 + row] * y + m[8 + row] * z + m[12 + row];
      this.at[i * 4 + 3] = reach;
      this.tint.set([r, g, b, air], i * 4);
    }
    this.ids[1].setValue(this.at);
    this.ids[2].setValue(this.tint);
    this.ids[3].setValue(this.view);
  }
}

const glows = new WeakMap<pc.GraphicsDevice, SceneGlow>();
/** The device's own. */
export function sceneGlowOf(device: pc.GraphicsDevice) {
  let glow = glows.get(device);
  if (!glow) glows.set(device, (glow = new SceneGlow(device)));
  return glow;
}
