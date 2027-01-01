// TEMPORARY: steps of a loading in Firefox on Windows, several builds in turn on one machine.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { launchBrowser } from "./browser-launch.mjs";
import { programWatcher } from "./program-watcher.mjs";
const [name, maps, quality, runs, ...variants] = process.argv.slice(2);
let port = 5180;
const servers = new Map();
for (const dir of new Set(variants.map((v) => v.split("?")[0]))) {
  const at = (port += 10);
  const p = createServer(async (q, r) => {
    const path = decodeURIComponent(new URL(q.url, "http://x").pathname);
    try {
      const file = join(resolve(dir), path.endsWith("/") ? `${path}index.html` : path);
      const body = await readFile(file);
      r.setHeader("content-type", { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg" }[extname(file)] ?? "application/octet-stream");
      r.end(body);
    } catch { r.writeHead(404).end(); }
  }).listen(at, "127.0.0.1");
  servers.set(dir, { p, base: `http://127.0.0.1:${at}/` });
}
const noDraws = `for (const n of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced","drawRangeElements"]) WebGL2RenderingContext.prototype[n] = () => {};`;
// Who waits for the driver, and when it is through with the programs it was given.
const probe = `(() => {
  const gl = WebGL2RenderingContext.prototype, blocked = (window.__blocked = []), links = (window.__links = []), done = (window.__done = []), cover = (window.__cover = []);
  for (const n of ["getProgramParameter","getShaderParameter","getParameter","checkFramebufferStatus","readPixels","getActiveUniform","getUniformLocation","getActiveAttrib","getError","getSyncParameter","clientWaitSync","getExtension","getBufferSubData","texImage2D","texSubImage2D","bufferData","flush","finish","getFramebufferAttachmentParameter","getInternalformatParameter","isProgram","deleteProgram","linkProgram","compileShader","fenceSync"]) {
    const own = gl[n];
    gl[n] = function (...a) { const t = performance.now(); try { return own.apply(this, a); } finally { const d = performance.now() - t; if (d > 30) blocked.push([t | 0, d | 0, n]); } };
  }
  const link = gl.linkProgram, fence = gl.fenceSync, ask = gl.getSyncParameter, flying = [];
  gl.linkProgram = function (p) { link.call(this, p); links.push(performance.now() | 0); const s = fence.call(this, this.SYNC_GPU_COMMANDS_COMPLETE, 0); if (s) flying.push([this, s]); };
  setInterval(() => { while (flying.length && ask.call(flying[0][0], flying[0][1], flying[0][0].SYNC_STATUS) === flying[0][0].SIGNALED) { flying.shift(); done.push(performance.now() | 0); } }, 20);
  let last = "";
  setInterval(() => { const t = (document.querySelector(".cover-stage, #loading-cover, .loading-cover, .cover")?.textContent ?? "").replace(/\\s+/g, " ").slice(0, 120); if (t !== last) cover.push([performance.now() | 0, (last = t)]); }, 100);
})()`;
for (const map of maps.split(","))
  for (let run = 0; run < Number(runs); run++)
    for (const variant of variants) {
      const [dir, extra = ""] = variant.split("?");
      const browser = await launchBrowser(name, { headless: false, firefoxUserPrefs: { "webgl.force-enabled": true, "media.autoplay.default": 0 } });
      const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
      page.on("pageerror", (e) => console.log("   page error", e.message));
      await page.addInitScript(probe + ";" + programWatcher + ";" + noDraws);
      await page.goto(`${servers.get(dir).base}?map=${map}&play=1&quality=${quality}&${extra}`);
      const went = await page.waitForFunction(() => performance.getEntriesByName("load:ready").length, null, { timeout: 120000 }).then(() => "ready", (e) => e.message);
      const said = await page.evaluate(() => ({ marks: performance.getEntriesByType("mark").filter((m) => m.name.startsWith("load:")).map((m) => `${m.name.slice(5)} ${(m.startTime / 1000).toFixed(1)}`).join(", "), programs: window.__programs.length, distinct: new Set(window.__programs.map((p) => JSON.stringify(p))).size, blocked: window.__blocked, links: window.__links, done: window.__done, cover: window.__cover }));
      console.log(`RUN ${map} ${quality} ${variant} ${run}: ${went}; ${said.marks}; programs ${said.programs} (${said.distinct} distinct)`);
      if (run === 0) {
        const s = (ms) => (ms / 1000).toFixed(1);
        const steps = (list) => list.filter((_, i) => i % 6 === 0 || i === list.length - 1).map(s).join(" ");
        console.log(`   ASKED ${steps(said.links)}`);
        console.log(`   MADE  ${steps(said.done)}`);
        const by = {};
        for (const [, d, n] of said.blocked) by[n] = (by[n] ?? 0) + d;
        console.log(`   BLOCKED ${JSON.stringify(by)} ${said.blocked.sort((a, b) => b[1] - a[1]).slice(0, 14).map(([t, d, n]) => `${s(t)}:${n}:${d}`).join(" ")}`);
        console.log(`   COVER ${said.cover.map(([t, x]) => `${s(t)} ${x}`).filter((_, i) => i % 3 === 0).join(" | ").slice(0, 2500)}`);
      }
      await browser.close();
    }
for (const { p } of servers.values()) p.close();
