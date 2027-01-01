// TEMPORARY: what asking about a finished program costs in Firefox.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { programsOf } from "../src/program-list.ts";
import { launchBrowser } from "./browser-launch.mjs";
const list = JSON.parse(readFileSync("src/program-list.json", "utf8"));
const server = createServer((q, r) => r.setHeader("content-type", "text/html").end("<canvas></canvas>")).listen(5299);
const browser = await launchBrowser("firefox", { headless: false, firefoxUserPrefs: { "webgl.force-enabled": true } });
const page = await browser.newPage();
await page.goto("http://localhost:5299/");
for (const how of ["one a tick", "all at once", "fence each, then one a tick"]) {
  const got = await page.evaluate(async ({ programs, how }) => {
    const gl = new OffscreenCanvas(1, 1).getContext("webgl2");
    for (const e of ["EXT_color_buffer_float", "OES_texture_float_linear", "WEBGL_multi_draw"]) gl.getExtension(e);
    const rest = (ms) => new Promise((d) => setTimeout(d, ms));
    const fence = () => { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); return s; };
    const passed = async (s) => { while (gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED) await rest(4); };
    const t0 = performance.now(), made = [];
    for (const { vertex, fragment, attributes } of programs) {
      const p = gl.createProgram();
      for (const [k, t] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const s = gl.createShader(k); gl.shaderSource(s, t); gl.compileShader(s); gl.attachShader(p, s); }
      for (const [n, at] of Object.entries(attributes)) gl.bindAttribLocation(p, at, n);
      gl.linkProgram(p); made.push(p);
      if (how.startsWith("fence")) await passed(fence());
    }
    const given = performance.now() - t0;
    await passed(fence());
    const fenced = performance.now() - t0;
    await rest(1000);
    const first = [], more = [];
    const t1 = performance.now();
    for (const p of made) {
      const a = performance.now(); gl.getProgramParameter(p, gl.LINK_STATUS);
      const b = performance.now(); const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) gl.getUniformLocation(p, gl.getActiveUniform(p, i).name);
      const c = performance.now(); first.push(b - a); more.push(c - b);
      if (how !== "all at once") await rest(0);
    }
    const sum = (l) => Math.round(l.reduce((x, y) => x + y, 0));
    return { given: given | 0, fenced: fenced | 0, asking: (performance.now() - t1) | 0, first: sum(first), rest: sum(more), firstEach: first.slice(0, 30).map((x) => x | 0).join(" ") };
  }, { programs: programsOf(list, "zeppelin"), how });
  console.log("ASK", how, JSON.stringify(got));
}
await browser.close(); server.close();
