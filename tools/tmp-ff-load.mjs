// TEMPORARY: steps of a loading in Firefox on Windows, several builds in turn on one machine.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { launchBrowser } from "./browser-launch.mjs";
import { programWatcher } from "./program-watcher.mjs";
import { spawn } from "node:child_process";
const hogs = Number(process.env.HOGS ?? 0) ? spawn(process.execPath, ["tools/tmp-hog.mjs", process.env.HOGS], { stdio: "ignore" }) : undefined;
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
  const slots = (window.__slots = []), slot = () => (slots[(performance.now() / 2000) | 0] ??= { ask: 0, made: 0, wait: 0, calls: 0, frames: 0 });
  for (const n of ["getProgramParameter", "getParameter", "texImage2D", "texSubImage2D", "bufferData", "bufferSubData", "flush", "checkFramebufferStatus"]) {
    const own = gl[n];
    gl[n] = function (...a) { const t = performance.now(); try { return own.apply(this, a); } finally { const s = slot(); s.wait += performance.now() - t; if (n === "getProgramParameter") s.calls++; } };
  }
  const tick = () => { slot().frames++; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  const link = gl.linkProgram, fence = gl.fenceSync, ask = gl.getSyncParameter, flying = [];
  gl.linkProgram = function (p) { link.call(this, p); links.push(performance.now() | 0); slot().ask++; const s = fence.call(this, this.SYNC_GPU_COMMANDS_COMPLETE, 0); if (s) flying.push([this, s]); };
  setInterval(() => { while (flying.length && ask.call(flying[0][0], flying[0][1], flying[0][0].SYNC_STATUS) === flying[0][0].SIGNALED) { flying.shift(); done.push(performance.now() | 0); slot().made++; } }, 20);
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
      const style = /cover=noblur/.test(extra) ? ".cover-picture::before{filter:none!important}" : /cover=still/.test(extra) ? "*,*::before,*::after{animation:none!important;transition:none!important}.cover-picture::before{filter:none!important}" : "";
      if (style) await page.addInitScript(`{const on=()=>{const s=document.createElement("style");s.textContent=${JSON.stringify(style)};document.documentElement.append(s)};document.documentElement?on():addEventListener("DOMContentLoaded",on);${/still/.test(extra) ? "Element.prototype.animate=()=>({cancel(){}});" : ""}}`);
      await page.addInitScript(probe + ";" + programWatcher + ";" + noDraws);
      await page.goto(`${servers.get(dir).base}?map=${map}&play=1&quality=${quality}&${extra}`, { timeout: 120000 });
      const went = await page.waitForFunction(() => performance.getEntriesByName("load:ready").length, null, { timeout: 240000 }).then(() => "ready", (e) => e.message);
      const said = await page.evaluate(() => ({ marks: performance.getEntriesByType("mark").filter((m) => m.name.startsWith("load:")).map((m) => `${m.name.slice(5)} ${(m.startTime / 1000).toFixed(1)}`).join(", "), programs: window.__programs.length, distinct: new Set(window.__programs.map((p) => JSON.stringify(p))).size, blocked: window.__blocked, links: window.__links, done: window.__done, cover: window.__cover, slots: window.__slots }));
      console.log(`RUN ${map} ${quality} ${variant} ${run}: ${went}; ${said.marks}; programs ${said.programs} (${said.distinct} distinct)`);
      console.log("   SLOTS s:asked/made/waitedMs/asksOfProgram/frames " + said.slots.map((x, i) => (x ? `${i * 2}:${x.ask}/${x.made}/${x.wait | 0}/${x.calls}/${x.frames}` : "")).join(" "));
      await browser.close();
    }
for (const { p } of servers.values()) p.close();
hogs?.kill();
process.exit();
