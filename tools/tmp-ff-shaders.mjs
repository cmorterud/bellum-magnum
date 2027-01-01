// TEMPORARY: what each program costs in Firefox on Windows.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { programsOf } from "../src/program-list.ts";
import { launchBrowser } from "./browser-launch.mjs";
const list = JSON.parse(readFileSync("src/program-list.json", "utf8"));
const server = createServer((q, r) => r.setHeader("content-type", "text/html").end("<canvas></canvas>")).listen(4199);
const name = process.argv[2] ?? "firefox";
const browser = await launchBrowser(name, { headless: false, firefoxUserPrefs: { "webgl.force-enabled": true } });
console.log(name, browser.version());
const page = await browser.newPage();
await page.goto("http://localhost:4199/");
const call = /addClusteredLights\(litArgs_worldNormal[\s\S]*?\);/;
const shadowIf = "if (light.shadowIntensity > 0.0 || light.cookieIntensity > 0.0)";
const variants = {
  base: (t) => t,
  noLightShadow: (t) => t.replace(shadowIf, "if (false)"),
  noCluster: (t) => t.replace(call, ""),
  base2: (t) => t,
};
async function bench(label, programs, alike) {
  const got = await page.evaluate(({ programs, alike }) => {
    const gl = new OffscreenCanvas(1, 1).getContext("webgl2");
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    for (const e of ["EXT_color_buffer_float", "OES_texture_float_linear", "WEBGL_multi_draw", "EXT_texture_filter_anisotropic"]) gl.getExtension(e);
    const shader = (kind, text) => { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); return s; };
    const out = [];
    for (const { vertex, fragment, attributes } of programs) {
      const t0 = performance.now();
      const v = shader(gl.VERTEX_SHADER, vertex), f = shader(gl.FRAGMENT_SHADER, fragment);
      const ok = gl.getShaderParameter(v, gl.COMPILE_STATUS) && gl.getShaderParameter(f, gl.COMPILE_STATUS);
      const t1 = performance.now();
      const p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f);
      for (const [n, at] of Object.entries(attributes)) gl.bindAttribLocation(p, at, n);
      gl.linkProgram(p);
      const linked = gl.getProgramParameter(p, gl.LINK_STATUS);
      const t2 = performance.now();
      out.push([t1 - t0, t2 - t1, ok && linked ? 1 : 0, ok ? "" : (gl.getShaderInfoLog(f) || "").slice(0, 100)]);
    }
    return { out, parallel: !!gl.getExtension("KHR_parallel_shader_compile"), gpu: info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL) };
  }, { programs, alike });
  const sum = (i) => got.out.reduce((a, x) => a + x[i], 0);
  console.log(`${label}: ${programs.length} programs, compile ${(sum(0) / 1000).toFixed(2)} s, link ${(sum(1) / 1000).toFixed(2)} s, failed ${got.out.filter((x) => !x[2]).length}, parallel ${got.parallel} ${got.gpu}`, got.out.find((x) => x[3])?.[3] ?? "");
  return got.out;
}
for (const map of ["zeppelin", "verdun"]) {
  const programs = programsOf(list, map);
  for (const [key, change] of Object.entries(variants)) {
    const out = await bench(`${map} ${key}`, programs.map((p) => ({ ...p, fragment: change(p.fragment) })));
    if (map === "zeppelin" && key === "base")
      programs.forEach((p, i) => console.log(`   ${i} ${(p.fragment.match(/#define SHADER_NAME (.*)/)?.[1] ?? "").slice(0, 50)} clu ${call.test(p.fragment)} lines ${p.fragment.split("\n").length}: ${out[i][0].toFixed(0)} + ${out[i][1].toFixed(0)}`));
  }
}
await browser.close();
server.close();
