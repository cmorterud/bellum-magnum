// Makes a battlefield's programs with a graphics context of its own (src/programs-ahead.ts).
import { programsOf, type ProgramList, type ProgramText } from "./program-list";
import { chipOf, fitted } from "./program-fit";
import listURL from "./program-list.json?url";

/** How many the driver is given at a time while the page builds the map. */
const atOnce = 4;
/** While someone reads the website: milliseconds between two, how long the driver has before one is let go of, and
 * how many it may be behind. What it has been given it finishes, though the worker is stopped, and a battle opened
 * meanwhile waits for all of it: two laptops stood still for 39 and 65 s (2026-12-29). */
const pauseMs = 60;
const ripeMs = 500;
const behindGently = 2;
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

/** The website is put away: the battle waits for these now. */
let hurried = false;
self.onmessage = async ({ data }: MessageEvent<{ map: string; gently: boolean } | "hurry">) => {
  if (data === "hurry") {
    hurried = true;
    return;
  }
  const { map, gently } = data;
  const gl = new OffscreenCanvas(1, 1).getContext("webgl2", { powerPreference: "high-performance" });
  // Firefox has no such extension, makes one program after another for all its pages, and keeps none for another
  // context (measured on Windows, 2026-12-31): the battle would wait for these and then for the same ones again.
  const parallel = gl?.getExtension("KHR_parallel_shader_compile");
  if (gl && parallel) {
    for (const name of extensions.split(" ")) gl.getExtension(name);
    const list = (await (await fetch(listURL)).json()) as ProgramList,
      chip = chipOf(gl, navigator.userAgent),
      making: WebGLProgram[] = [];
    const settled = (program: WebGLProgram) => gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR);
    const finish = async (left: number) => {
      while (making.length > left) {
        if (!settled(making[0])) await rest(4);
        else gl.deleteProgram(making.shift()!);
      }
    };
    for (const text of programsOf(list, map)) {
      making.push(begin(gl, fitted(text, chip)));
      if (!gently || hurried) await finish(atOnce - 1);
      else {
        // The driver goes on with a program that says it is done, and letting go of it, or asking the context
        // to finish, holds up every page until it is: the website stuttered. So each gets time to ripen.
        await rest(pauseMs);
        while (making.length >= behindGently && !settled(making.at(-behindGently)!)) await rest(pauseMs);
        while (making.length > ripeMs / pauseMs) gl.deleteProgram(making.shift()!);
      }
    }
    if (gently && !hurried) await rest(ripeMs);
    await finish(0);
  }
  self.close();
};
