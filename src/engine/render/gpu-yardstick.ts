// A small fixed piece of work for the graphics chip, timed every few seconds while
// `npm run profile` records. The game's own GPU time grows when it draws more
// and also when a hot laptop slows the chip down, and nothing else a page can
// read tells the two apart. This work never changes, so when it takes twice as
// long, the chip is running at half speed or is busy with something else.
//
// It draws in a WebGL context of its own (the engine keeps track of the state
// of the game's) and waits for the answer by the clock. Chrome's Metal timer
// queries read anything from 0 to 33 ms for the same work. The game leaves out
// one picture first, so the chip is idle and the wait is short.
export const yardstickRules = { everyMs: 3000, side: 256, rounds: 4000 };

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

export class GpuYardstick {
  private pixel = new Uint8Array(4);
  private last = -Infinity;
  private resting = false;
  private constructor(
    private gl: WebGL2RenderingContext,
    private hold: (on: boolean) => void,
    private rules: typeof yardstickRules,
    private clock: () => number,
  ) {}

  // Undefined where the processor does the drawing.
  // `hold` stops the game's drawing (true) and lets it go on (false).
  static make(
    renderer: string | undefined,
    hold: (on: boolean) => void,
    canvas: () => { getContext(kind: "webgl2"): unknown } = offscreen,
    rules = yardstickRules,
    clock = () => performance.now(),
  ) {
    if (/swiftshader|llvmpipe|software/i.test(renderer ?? "")) return undefined;
    const gl = canvas().getContext("webgl2") as WebGL2RenderingContext | null;
    if (!gl) return undefined;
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
    const yardstick = new GpuYardstick(gl, hold, rules, clock);
    yardstick.work(); // The first one also pays for compiling the shader.
    return yardstick;
  }

  /** Call once a frame, before the game draws. Returns the milliseconds the work took in the frames that do it, else -1. */
  step(now: number): number {
    if (this.resting) {
      this.release();
      return this.work();
    }
    if (now - this.last >= this.rules.everyMs) {
      this.last = now;
      this.resting = true;
      this.hold(true);
    }
    return -1;
  }

  private work() {
    this.finish(); // What is left of the game's last picture.
    const from = this.clock();
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
    this.finish();
    return this.clock() - from;
  }

  // Reading a pixel waits for the drawing; Chrome's gl.finish() does not.
  private finish() {
    this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, this.pixel);
  }

  /** Lets the game draw again if the recording ends in the picture left out. */
  release() {
    if (this.resting) this.hold(false);
    this.resting = false;
  }
}

function offscreen() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = yardstickRules.side;
  return canvas;
}
