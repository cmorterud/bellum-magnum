// TEMPORARY: what the lamps' part of the lit programs costs Firefox to make, and with less of it.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { programsOf } from "../src/program-list.ts";
import { launchBrowser } from "./browser-launch.mjs";
const list = JSON.parse(readFileSync("src/program-list.json", "utf8"));
const once = (text, from, to) => { if (!text.includes("addClusteredLights(")) return text; const out = text.replace(from, to); if (out === text) throw new Error(`nothing replaced: ${from}`); return out; };
const spot = /\t\tif \(light\.isSpot\) \{[\s\S]*?\n\t\t\}\n/, falloff = /\t\tif \(light\.falloffModeLinear\)\s*([^\n]*)\n\t\telse\n[^\n]*\n/;
const slim = (t) => once(once(t, spot, ""), falloff, "\t\t$1\n");
// Duller: no glint from a lamp.
const dull = (t) => { const s = slim(t); if (!s.includes("addClusteredLights(")) return s; const a = s.indexOf("void evaluateLight("), b = s.indexOf("void evaluateClusterLight("); return s.slice(0, a) + s.slice(a, b).replace(/vec3 halfDir = [\s\S]*?\n(?=\t\t\}\n)/, "\n") + s.slice(b); };
const none = (t) => t.replace(/\n\t*addClusteredLights\([^;]*;/, "\n");
const ways = { shipped: (t) => t, slim, dull, none };
export const textsFor = (map) => Object.fromEntries(Object.entries(ways).map(([k, f]) => [k, programsOf(list, map).map((p) => ({ ...p, fragment: f(p.fragment) }))]));
const server = createServer((q, r) => r.setHeader("content-type", "text/html").end("<canvas></canvas>")).listen(5299);
const browser = await launchBrowser(process.env.BROWSER_NAME ?? "firefox", { headless: !!process.env.BROWSER_NAME, firefoxUserPrefs: { "webgl.force-enabled": true } });
const page = await browser.newPage();
await page.goto("http://localhost:5299/");
for (const map of process.argv.slice(2)) {
  const texts = textsFor(map);
  for (let run = 0; run < 3; run++)
    for (const way of Object.keys(ways)) {
      const got = await page.evaluate(async ({ programs, salt }) => {
        const gl = new OffscreenCanvas(1, 1).getContext("webgl2");
        for (const e of ["EXT_color_buffer_float", "OES_texture_float_linear", "WEBGL_multi_draw"]) gl.getExtension(e);
        const rest = (ms) => new Promise((d) => setTimeout(d, ms));
        const passed = async () => { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); while (gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED) await rest(4); };
        await passed();
        const t0 = performance.now(), made = [];
        for (const { vertex, fragment, attributes } of programs) {
          const p = gl.createProgram();
          for (const [k, t] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const s = gl.createShader(k); gl.shaderSource(s, `${t}\n// ${salt}`); gl.compileShader(s); gl.attachShader(p, s); }
          for (const [n, at] of Object.entries(attributes)) gl.bindAttribLocation(p, at, n);
          gl.linkProgram(p); made.push(p);
        }
        await passed();
        const ms = performance.now() - t0, bad = made.filter((p) => !gl.getProgramParameter(p, gl.LINK_STATUS));
        const why = bad[0] && gl.getAttachedShaders(bad[0]).map((s) => gl.getShaderInfoLog(s)).join().slice(0, 300);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        return { ms: ms | 0, failed: bad.length, why };
      }, { programs: texts[way], salt: `${map} ${run} ${way}` });
      console.log(`RUN ${map} ${way} ${run}`, JSON.stringify(got));
    }
}
await browser.close(); server.close();
