// A small fixed piece of work for the graphics chip, timed once a second while
// `npm run profile` records. The game's own GPU time grows when it draws more
// and also when a hot laptop slows the chip down, and nothing else a page can
// read tells the two apart. This work never changes, so when it takes twice as
// long, the chip is running at half speed or is busy with something else.
//
// It draws in a WebGL context of its own: the engine keeps track of the state
// of the game's, and timer queries cannot nest.
export const yardstickRules = { everyMs: 1000, side: 256, rounds: 2000 };

const vertex = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;
// Arithmetic only, each round needing the last: no texture, no blending, nothing to skip.
const fragment = `#version 300 es
precision highp float;
uniform int rounds;
out vec4 colour;
void main() {
  vec4 v = gl_FragCoord.xyxy * 0.001;
  for (int i = 0; i < rounds; i++) v = fract(v * 1.0137 + v.yzwx * 0.731 + 0.1);
  colour = v;
}`;

type Timer = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };

export class GpuYardstick {
  private query: WebGLQuery | null = null;
  private last = -Infinity;
  private constructor(
    private gl: WebGL2RenderingContext,
    private timer: Timer,
    private rules: typeof yardstickRules,
  ) {}

  // Undefined where it cannot time anything, or where the processor does the drawing.
  static make(renderer = "", canvas: () => { getContext(kind: "webgl2"): unknown } = offscreen, rules = yardstickRules) {
    if (/swiftshader|llvmpipe|software/i.test(renderer)) return undefined;
    const gl = canvas().getContext("webgl2") as WebGL2RenderingContext | null,
      timer = gl?.getExtension("EXT_disjoint_timer_query_webgl2") as Timer | null;
    if (!gl || !timer) return undefined;
    const program = gl.createProgram()!;
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return undefined;
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, "rounds"), rules.rounds);
    return new GpuYardstick(gl, timer, rules);
  }

  /** Call once a frame, before the game draws, when the chip is likeliest to be free. Returns the milliseconds the last piece of work took when they are in, else -1. */
  step(now: number): number {
    const { gl, timer } = this;
    let ms = -1;
    if (this.query && gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) ms = gl.getQueryParameter(this.query, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(this.query);
      this.query = null;
    }
    if (!this.query && now - this.last >= this.rules.everyMs) {
      this.last = now;
      this.query = gl.createQuery();
      gl.beginQuery(timer.TIME_ELAPSED_EXT, this.query!);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      gl.flush();
    }
    return ms;
  }
}

function offscreen() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = yardstickRules.side;
  return canvas;
}
