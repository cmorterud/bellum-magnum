// Makes a battlefield's programs with a graphics context of its own (src/programs-ahead.ts).
import { programsOf, type ProgramList, type ProgramText } from "./program-list";
import listURL from "./program-list.json?url";

/** How many the driver is given at a time while the page builds the map. */
const atOnce = 4;
/** Milliseconds between two while someone reads the website. */
const pauseMs = 60;
/** How long the driver has before one is let go of. */
const ripeMs = 500;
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
    // The driver goes on with a program that says it is done, and letting go of it, or asking the context
    // to finish, holds up every page until it is: the website stuttered. So each gets time to ripen.
    const ripe: [WebGLProgram, number][] = [];
    const letGo = () => {
      while (ripe.length && performance.now() - ripe[0][1] > ripeMs) gl.deleteProgram(ripe.shift()![0]);
    };
    for (const text of programsOf(list, map)) {
      const program = begin(gl, text);
      if (gently) await rest(pauseMs);
      else {
        making.push(program);
        while (making.length >= (parallel ? atOnce : 1)) {
          if (settled(making[0])) making.shift();
          else await rest(4);
        }
      }
      ripe.push([program, performance.now()]);
      letGo();
    }
    await rest(ripeMs);
    letGo();
  }
  self.close();
};
