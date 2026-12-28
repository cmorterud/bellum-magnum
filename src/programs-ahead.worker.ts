// Makes a battlefield's programs with a graphics context of its own (src/programs-ahead.ts).
import { programsOf, type ProgramList, type ProgramText } from "./program-list";
import listURL from "./program-list.json?url";

/** How many the driver is given at a time while the page builds the map. */
const atOnce = 4;
/** And while someone reads the website. What is under way when he presses Play holds up the game, so few. */
const atOnceGently = 2;
/** Milliseconds the driver has for the website between two. */
const pauseMs = 10;
/** The engine switches these on, and the browser's name for a program may go by them. */
const extensions =
  "EXT_color_buffer_float EXT_color_buffer_half_float OES_texture_float_linear EXT_float_blend WEBGL_blend_func_extended OES_draw_buffers_indexed EXT_texture_filter_anisotropic WEBGL_provoking_vertex WEBGL_multi_draw";

function begin(gl: WebGL2RenderingContext, { vertex, fragment, attributes }: ProgramText) {
  const program = gl.createProgram();
  for (const [kind, text] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  for (const [name, at] of Object.entries(attributes)) gl.bindAttribLocation(program, at, name);
  gl.linkProgram(program);
  return program;
}

const rest = (ms: number) => new Promise((done) => setTimeout(done, ms));

self.onmessage = async ({ data: { map, gently } }: MessageEvent<{ map: string; gently: boolean }>) => {
  const gl = new OffscreenCanvas(1, 1).getContext("webgl2", { powerPreference: "high-performance" });
  if (gl) {
    for (const name of extensions.split(" ")) gl.getExtension(name);
    const parallel = gl.getExtension("KHR_parallel_shader_compile"),
      list = (await (await fetch(listURL)).json()) as ProgramList,
      making: WebGLProgram[] = [];
    const settled = (program: WebGLProgram) => gl.getProgramParameter(program, parallel ? parallel.COMPLETION_STATUS_KHR : gl.LINK_STATUS);
    const finish = async (left: number) => {
      while (making.length > left) {
        if (!settled(making[0])) await rest(4);
        else {
          gl.deleteProgram(making.shift()!);
          if (!gently) continue;
          // The driver goes on with a program that is done and let go of. All of them at once
          // held up the game of a visitor who pressed Play then, for 5 s: so wait for each.
          gl.finish();
          gl.getError();
          await rest(pauseMs);
        }
      }
    };
    for (const text of programsOf(list, map)) {
      making.push(begin(gl, text));
      await finish(parallel ? (gently ? atOnceGently : atOnce) - 1 : 0);
    }
    await finish(0);
  }
  self.close();
};
