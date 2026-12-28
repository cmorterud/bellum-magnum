// Makes a battlefield's programs with a graphics context of its own (src/programs-ahead.ts).
import { programsOf, type ProgramList, type ProgramText } from "./program-list";
import listURL from "./program-list.json?url";

/** How many the driver is given at a time: it draws the page as well. */
const atOnce = 4;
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

self.onmessage = async ({ data: map }: MessageEvent<string>) => {
  const gl = new OffscreenCanvas(1, 1).getContext("webgl2", { powerPreference: "high-performance" });
  if (gl) {
    for (const name of extensions.split(" ")) gl.getExtension(name);
    const parallel = gl.getExtension("KHR_parallel_shader_compile"),
      list = (await (await fetch(listURL)).json()) as ProgramList,
      making: WebGLProgram[] = [];
    const settled = (program: WebGLProgram) => gl.getProgramParameter(program, parallel ? parallel.COMPLETION_STATUS_KHR : gl.LINK_STATUS);
    for (const text of programsOf(list, map)) {
      making.push(begin(gl, text));
      while (making.length >= (parallel ? atOnce : 1)) {
        if (settled(making[0])) gl.deleteProgram(making.shift()!);
        else await new Promise((done) => setTimeout(done, 4));
      }
    }
    while (making.length) {
      if (settled(making[0])) gl.deleteProgram(making.shift()!);
      else await new Promise((done) => setTimeout(done, 4));
    }
  }
  self.close();
};
