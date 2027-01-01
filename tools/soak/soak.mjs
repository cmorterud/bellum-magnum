// node soak.mjs map outdir [minutes] : a long battle in headless Chromium, drawing stubbed, memory counted
import { mkdirSync, writeFileSync, readFileSync, createWriteStream } from "node:fs";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
const { chromium } = createRequire(process.cwd() + "/package.json")("playwright-core");
const [, , map, out, minutes = "30"] = process.argv, E = process.env;
mkdirSync(out, { recursive: true });
const port = E.PORT ?? 4300, every = Number(E.EVERY ?? 120), snaps = (E.SNAPS ?? "3,15,30").split(",").filter(Boolean).map(Number);
const dport = 9300 + Math.floor(Math.random() * 600);
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--mute-audio", "--autoplay-policy=no-user-gesture-required", `--remote-debugging-port=${dport}`] });
const page = await b.newPage({ viewport: { width: 640, height: 360 } });
const errs = []; page.on("pageerror", (e) => errs.push(e.message.slice(0, 300))); page.on("crash", () => { console.log("CRASH"); });
page.on("console", (m) => { if (m.type() === "error" && !/GL Driver|WebGL/.test(m.text())) errs.push("c:" + m.text().slice(0, 300)); });
await page.addInitScript(() => {
  Error.stackTraceLimit = 14;
  const P = WebGL2RenderingContext.prototype, info = new WeakMap(), all = new Set(); let bound = {};
  // Held weakly: an object the page has forgotten goes with the browser's clean-up, as it would without this.
  const gone = new FinalizationRegistry((e) => all.delete(e));
  window.__gl = { all, draws: 0 };
  const track = (kind, make, kill) => {
    const m = P[make], k = P[kill];
    P[make] = function (...a) { const o = m.apply(this, a); if (o) { const e = { kind, born: performance.now(), size: 0, stack: kind === "buffer" || kind === "texture" || kind === "vao" ? new Error().stack : "" }; info.set(o, e); all.add(e); gone.register(o, e); } return o; };
    P[kill] = function (o) { if (o) all.delete(info.get(o)); return k.call(this, o); };
  };
  track("buffer", "createBuffer", "deleteBuffer"); track("texture", "createTexture", "deleteTexture"); track("vao", "createVertexArray", "deleteVertexArray");
  track("fbo", "createFramebuffer", "deleteFramebuffer"); track("rb", "createRenderbuffer", "deleteRenderbuffer"); track("program", "createProgram", "deleteProgram");
  track("shader", "createShader", "deleteShader"); track("query", "createQuery", "deleteQuery"); track("sync", "fenceSync", "deleteSync");
  const bb = P.bindBuffer; P.bindBuffer = function (t, o) { bound[t] = o; return bb.call(this, t, o); };
  const bd = P.bufferData; P.bufferData = function (t, d, ...r) { const e = bound[t] && info.get(bound[t]); if (e) e.size = typeof d === "number" ? d : d.byteLength; return bd.call(this, t, d, ...r); };
  window.__stub = () => { for (const n of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced", "drawRangeElements", "clear", "clearBufferfv", "blitFramebuffer", "generateMipmap", "bindBufferBase", "invalidateFramebuffer", "bindFramebuffer", "texSubImage2D"]) P[n] = () => { window.__gl.draws++; }; };
  window.__glCount = () => { const c = {}; for (const e of all) { const k = (c[e.kind] ??= [0, 0]); k[0]++; k[1] += e.size; } for (const k in c) c[k][1] = Math.round(c[k][1] / 1048576 * 10) / 10; return c; };
  window.__glNew = (since) => { const g = {}; for (const e of all) if (e.born > since && e.stack) { const s = e.kind + "\n" + e.stack.split("\n").slice(2).map((l) => l.replace(/\(?https?:[^)]*\/([^/)]*)\)?/, "$1").trim()).join("\n"); const k = (g[s] ??= [0, 0]); k[0]++; k[1] += e.size; } return Object.entries(g).sort((a, b) => b[1][1] - a[1][1] || b[1][0] - a[1][0]).slice(0, 60); };
});
const ws = new WebSocket((await (await fetch(`http://127.0.0.1:${dport}/json/version`)).json()).webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(), sessions = new Map(), chunks = new Map();
const send = (method, params = {}, sessionId) => new Promise((res, rej) => { pend.set(++id, { res, rej }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(Error(JSON.stringify(m.error))) : p.res(m.result); return; }
  if (m.method === "HeapProfiler.addHeapSnapshotChunk") chunks.get(m.sessionId)?.write(m.params.chunk);
  if (m.method === "Target.attachedToTarget") { const t = m.params.targetInfo; sessions.set(m.params.sessionId, { type: t.type, url: t.url.split("/").pop().split("?")[0].slice(0, 30) }); send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, m.params.sessionId).catch(() => {}); send("Runtime.runIfWaitingForDebugger", {}, m.params.sessionId).catch(() => {}); }
  if (m.method === "Target.detachedFromTarget") sessions.delete(m.params.sessionId); };
await send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
const browserCdp = await b.newBrowserCDPSession();
const priv = async () => { const { processInfo } = await browserCdp.send("SystemInfo.getProcessInfo"); const o = {}; for (const q of processInfo) { try { const t = readFileSync(`/proc/${q.id}/smaps_rollup`, "utf8"); const m = Math.round([...t.matchAll(/^(?:Private_\w+|SwapPss):\s+(\d+)/gm)].reduce((s, x) => s + +x[1], 0) / 1024); o[q.type] = Math.max(o[q.type] ?? 0, m); } catch { } } return { page: o.renderer, gpu: o["GPU"] ?? o.gpu }; };
const q = new URLSearchParams({ map, quality: E.QUALITY ?? "medium", autoplay: "1", play: "1", ...(E.DURATION ? { duration: E.DURATION } : {}), ...(E.EXTRA ? Object.fromEntries(new URLSearchParams(E.EXTRA)) : {}) });
await page.goto(`http://127.0.0.1:${port}/?${q}`, { timeout: 180000 });
const state = () => page.evaluate(() => window.__matchState?.()).catch(() => undefined);
const until = async (limit) => { const from = Date.now(); let n; while (!(n = await state())?.started || n.phase !== "playing" || n.tick < 1) { if (Date.now() - from > limit) throw Error("never started " + JSON.stringify(n)); await page.evaluate(() => [...document.querySelectorAll(".loading-cover button")].find((b) => !b.disabled && /start battle/i.test(b.textContent))?.click()).catch(() => { }); await delay(200); } return n; };
let now = await until(300000);
await page.evaluate(() => window.__stub());
const began = Date.now(); let secs = 0, lastTick = now.tick, round = 1, nextAt = E.FIRST ? Number(E.FIRST) : 60, birth;
const log = createWriteStream(`${out}/${map}.log`); const say = (s) => { console.log(s); log.write(s + "\n"); };
say(`${map} duration ${Math.round(now.duration / 30)} worker ${now.worker}`);
// Chrome's own account of each process (memory-infra), MB by allocator.
const infra = async (name) => { const evs = []; const bws = ws; const on = ({ data }) => { const m = JSON.parse(data); if (m.method === "Tracing.dataCollected") evs.push(...m.params.value); if (m.method === "Tracing.tracingComplete") done(); }; let done; const end = new Promise((r) => (done = r)); bws.addEventListener("message", on);
  await send("Tracing.start", { traceConfig: { includedCategories: ["disabled-by-default-memory-infra"], excludedCategories: ["*"], memoryDumpConfig: { triggers: [] } }, transferMode: "ReportEvents" }); await send("Tracing.requestMemoryDump", { deterministic: false, levelOfDetail: "detailed" }).catch((e) => say("infra " + e.message)); await send("Tracing.end"); await end; bws.removeEventListener("message", on);
  const names = new Map(evs.filter((e) => e.name === "process_name").map((e) => [e.pid, e.args.name])), res = {};
  for (const e of evs) { const al = e.args?.dumps?.allocators; if (!al) continue; const who = names.get(e.pid) ?? e.pid, o = (res[who + ":" + e.pid] ??= {}); for (const [k, v] of Object.entries(al)) { const size = v.attrs?.effective_size ?? v.attrs?.size; if (!size) continue; o[k.replace(/0x[0-9a-f]+/gi, "*").replace(/\d{3,}/g, "#")] = (o[k.replace(/0x[0-9a-f]+/gi, "*").replace(/\d{3,}/g, "#")] ?? 0) + parseInt(size.value, 16); } const r = e.args.dumps.process_totals; if (r) o.__totals = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.round(parseInt(v, 16) / 1048576)])); }
  writeFileSync(`${out}/${map}-infra-${name}.json`, JSON.stringify(res)); };
const snapshot = async (name) => { for (const [sid, s] of [...sessions]) { if (s.type !== "page" && !/sim|ground/.test(s.url)) continue; const f = createWriteStream(`${out}/${map}-${name}-${s.type === "page" ? "page" : s.url.split(/[.-]/)[0]}.heapsnapshot`); chunks.set(sid, f); await send("HeapProfiler.takeHeapSnapshot", { reportProgress: false }, sid).catch((e) => say("snap " + e.message)); await new Promise((r) => f.end(r)); chunks.delete(sid); } };
while (secs < Number(minutes) * 60) {
  await delay(1000);
  now = await state(); if (!now?.started) { say("LEFT " + page.url() + JSON.stringify(now)); break; }
  if (now.tick > lastTick) secs += (now.tick - lastTick) / 30; lastTick = now.tick;
  if (now.phase === "ended") {
    say(`-- battle ${round} ended at ${Math.round(now.tick / 30)} s`);
    await page.waitForFunction(() => !!document.querySelector("#primary:not([disabled])"), undefined, { timeout: 60000 });
    await page.evaluate((map) => { document.querySelector(`#next-battle [data-field="${map}"]`)?.click(); document.querySelector("#primary").click(); }, map);
    await delay(1500); await until(300000); lastTick = (await state()).tick; round++; continue;
  }
  if (now.paused) { say("PAUSED"); }
  if (secs < nextAt) continue;
  nextAt += every;
  const row = { s: Math.round(secs), round, battle: Math.round(now.tick / 30), pace: +(secs / ((Date.now() - began) / 1000)).toFixed(2), vram: Math.round(now.vram / 1048576) };
  for (const [sid, s] of sessions) { try { await send("HeapProfiler.collectGarbage", {}, sid); const u = await send("Runtime.getHeapUsage", {}, sid); row[s.type === "page" ? "page" : s.url.split(/[.-]/)[0]] = [+(u.usedSize / 1048576).toFixed(1), +((u.backingStorageSize ?? 0) / 1048576).toFixed(1)]; } catch (e) { row["x" + s.url] = e.message.slice(0, 60); } }
  const pg = [...sessions].find(([, s]) => s.type === "page")?.[0];
  if (pg) { const d = await send("Memory.getDOMCounters", {}, pg).catch(() => null); if (d) row.dom = [d.nodes, d.jsEventListeners]; }
  row.physics = await page.evaluate(() => { const h = new Uint32Array(window.Ammo.HEAP8.buffer); let i = h.length; while (i > 0 && !h[i - 1]) i--; return [Math.round(i / 26214.4) / 10, h.length >> 18]; }).catch(() => null);
  Object.assign(row, { priv: await priv() }, await page.evaluate(() => window.__glCount()));
  say(JSON.stringify(row));
  while (snaps.length && secs >= snaps[0] * 60) { const s = snaps.shift(); birth ??= await page.evaluate(() => performance.now()); await infra(`m${s}`); if (E.HEAP !== "0") await snapshot(`m${s}`); }
}
writeFileSync(`${out}/${map}-gl.json`, JSON.stringify(await page.evaluate((t) => window.__glNew(t), birth ?? 0), null, 1));
say("errs " + JSON.stringify([...new Set(errs)]).slice(0, 2000)); await b.close(); process.exit(0);
