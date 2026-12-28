// One-line performance profile on a real GPU:
//   npm run profile
// builds the game with PlayCanvas's profiler build, opens it in Google Chrome
// (a visible window, on the machine's GPU), plays each scenario hands-off for
// a minute from the Begin click, and writes one folder plus a zip under
// profiles/ with everything needed to judge performance:
//   summary.md        readable report: FPS, frame-time percentiles, stalls,
//                     GPU frame time, draw calls, triangles, CPU stages, map load,
//                     where each frame's time goes (page thread vs Chrome's GPU
//                     process, including waits for the GPU) and GPU ms per render pass
//   summary.json      the same numbers, for --compare
//   system.json       Chrome's GPU info (chrome://gpu), WebGL renderer, OS, CPU
//   <scenario>/frames.csv   one row per frame (see src/engine/render/frame-profile.ts)
//   <scenario>/gpu-passes.json  GPU ms per render pass, one entry per frame row
//   <scenario>/breakdown.json   the last frame's draws and triangles, view and
//                     shadow passes apart, by what draws them (src/engine/render/draw-breakdown.ts)
//   <scenario>/perf.json    the game's CPU stage timings (src/engine/battle-performance.ts)
//   <scenario>/trace.json.gz  Chrome trace of the opening seconds: open it in
//                     DevTools > Performance > Load profile
//   <scenario>/load.json    long tasks and long animation frames while loading
//   <scenario>/end.jpg      what the screen showed at the end
//
// Options (all optional):
//   --map spring-offensive,verdun   scenarios (default: spring-offensive, verdun, st-eloi)
//   --map verdun@50                 a map at a team size
//   --map airship-fire,charge       moments deep in a mission ("moments" below)
//   --seconds 60       measured seconds per scenario, from the Begin click
//   --trace 15         seconds of Chrome trace from the Begin click (0: none)
//   --quality high     low | medium | high
//   --size 1600x900    browser window size
//   --dpr 2            with --headless or --headless-gpu: a Retina screen's pixel ratio, so High's
//                      automatic resolution steps as it does on a laptop
//   --query shafts=1   extra page options (URL query) for every scenario, e.g. a feature switch
//   --ab "minimap=0;hud=0"   play each scenario as shipped and with each variant, mirrored
//                      (A B C A C B A), and add an A/B table. Switches: minimap=0, hud=0,
//                      visuals=0, blobs=0, clouds=0, heightfog=0, tonechunk=0, ssaoscale=1,
//                      simworker=0 (simulation on the page thread), msaa=1, ssao=0, shadows=0,
//                      cascades=1..3, pcf=1|3|5, shadowres=1024, pixels=50 (3D canvas at a fixed percent of CSS pixels),
//                      gpuhide=soldiers,terrain,scenery,lines,transparent,sky,all (groups left out of the scene pass),
//                      passtimes=1 (time each render pass on a Mac too, where that slows the game),
//   --warm 150         seconds of play before the first run, not measured. The default with --ab on a
//                      laptop, 0 otherwise: an M3 ran Verdun at 71 fps cold and 46 hot, more than
//                      any switch was worth (2026-12-22)
//   --uncapped         every limit off, to see what a frame really costs: vsync, Chrome's frame-rate
//                      limit, the game's even pace (pace=0) and its automatic resolution (dynres=0:
//                      a fixed 1x canvas). Give it with --ab, or a variant's saving is spent on
//                      waiting for the pace or on a sharper picture and does not show.
//                      --map verdun-uncapped asks for the same, untraced, where only --map can be given
//   --compare <dir|summary.json>   add a before/after table against an earlier run
//   --no-build         reuse dist-profile/ from the last run
//   --rush             click Begin the moment it is enabled, before the briefing's
//                      warm-up (route graph, shaders) finishes: the worst case
//   --headless         no window, software GPU (SwiftShader): only for testing this tool
//   --headless-gpu     no window, real GPU through Vulkan (the Linux GPU runner in CI);
//                      stops if Chrome falls back to a software GPU
//   CHROME_PATH=...    another Chrome or Chromium
// To find the commit that slowed a scenario: npm run profile:bisect -- --good <rev>
import { busyBetween, busyLine, look, spoilsAt } from "./other-programs.mjs";
import { createServer } from "node:http";
import { spawn, execFileSync } from "node:child_process";
import { mkdtemp, readFile, writeFile, mkdir, rm, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir, hostname, cpus, totalmem, platform, release, arch } from "node:os";
import { resolve, join, extname, sep, basename, dirname } from "node:path";
import { gunzipSync } from "node:zlib";
import { setTimeout as delay } from "node:timers/promises";
import { CDP } from "./cdp.mjs";
import { hasHardwareGpu } from "./gpu-runner/guard.mjs";
import { lateFrames, longFrames, longWaits } from "./long-frames.mjs";

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const i = argv.indexOf(name);
  if (i < 0) return fallback;
  const v = argv[i + 1];
  if (v === undefined || v.startsWith("--")) throw Error(`${name} needs a value`);
  return v;
};
const flag = (name) => argv.includes(name);
if (flag("--help") || flag("-h")) {
  console.log(
    (await readFile(new URL(import.meta.url), "utf8"))
      .split("\n")
      .filter((l) => l.startsWith("//"))
      .map((l) => l.slice(3))
      .join("\n"),
  );
  process.exit(0);
}
const headless = flag("--headless"),
  headlessGpu = flag("--headless-gpu"),
  // The GPU workflow can only pass --map, so "<map>-uncapped" asks for it as well. Chrome's switches hold for a whole run.
  uncappedNames = option("--map", "")
    .split(",")
    .filter((name) => name.trim().endsWith("-uncapped")).length,
  uncapped = flag("--uncapped") || uncappedNames > 0,
  rush = flag("--rush");
const extraQuery = Object.fromEntries(new URLSearchParams(option("--query", "")));
const seconds = Number(option("--seconds", 60)),
  traceSeconds = Math.min(Number(option("--trace", 15)), seconds);
const warmSeconds = Number(option("--warm", option("--ab") && !headless && !headlessGpu ? 150 : 0));
const quality = option("--quality", "high");
const [width, height] = option("--size", "1600x900").split("x").map(Number);
const dpr = Number(option("--dpr", "1"));
if (
  !(seconds > 0) ||
  !(traceSeconds >= 0) ||
  !(warmSeconds >= 0) ||
  !["low", "medium", "high"].includes(quality) ||
  !(width > 0 && height > 0)
)
  throw Error("Bad option: see --help");
// Moments a battle left to itself would never come to: a name for --map, the
// page to open, and what to run in it so many seconds after the click on Begin.
// The battle runs on the page, where it can be reached, not in its worker.
// `seconds` and `trace: [from, for]` stand in for --seconds and --trace, for what comes late by itself.
const longFrameTrace = ["devtools.timeline", "disabled-by-default-v8.cpu_profiler", "v8", "disabled-by-default-v8.gc", "toplevel", "gpu"];
const moments = {
  // The Last Charge past the ride, traced round the one long frame near 128 s (garbage collections too).
  charge: {
    map: "beersheba",
    query: { mode: "mission" },
    seconds: 150,
    trace: [120, 15],
    traceAlso: ["v8", "disabled-by-default-v8.gc"],
  },
  // The whole minute traced, for what holds up single frames in the middle of a battle (tools/long-frames.mjs).
  // Less is written down than in an ordinary trace, but its FPS still reads low.
  ...Object.fromEntries(
    ["spring-offensive", "village", "verdun", "trenches"].map((map) => [`${map}-long`, { map, trace: [0, 60], traceOnly: longFrameTrace }]),
  ),
  // The first seconds only, with all that Chrome says of its own work: what is done there for the first time in a fresh browser.
  "battle-start": {
    map: "spring-offensive",
    byCover: true,
    seconds: 10,
    trace: [0, 6],
    traceAlso: ["skia", "skia.gpu", "blink", "v8", "disabled-by-default-v8.gc"],
  },
  // The battle with no trace at all: the trace of the opening costs FPS itself, and this tells how much.
  ...Object.fromEntries(["spring-offensive", "village", "verdun", "trenches"].map((map) => [`${map}-untraced`, { map, trace: [0, 0] }])),
  // The same with every limit off (--uncapped): on a 60 Hz screen a battle never reads over 60 FPS, whatever a frame costs.
  ...Object.fromEntries(["spring-offensive", "village", "verdun", "trenches"].map((map) => [`${map}-uncapped`, { map, trace: [0, 0] }])),
  // Three minutes of it: a full garbage collection can come later than the first.
  ...Object.fromEntries(
    ["spring-offensive", "village", "verdun", "trenches"].map((map) => [`${map}-minutes`, { map, seconds: 180, trace: [0, 0] }]),
  ),
  // Burn the Airship from just before the two airships meet: the ramming, the fire along her, the jump and both halves falling.
  "airship-fire": {
    map: "zeppelin",
    query: { mode: "mission", simworker: "0" },
    after: 8,
    // In the control car, the whole length of her to run.
    stage: `(()=>{const g=window.sectorProfile.game();for(const q of g.mission.goals)Object.assign(q,{done:true,until:undefined});
      g.mission.stage="jobs";for(const p of g.players)p.aloft=undefined;
      Object.assign(g.mission.tally,{racks1:g.tick,racks2:g.tick,leap:g.tick,lurch:g.tick,ram:0.85});
      Object.assign(g.localPlayer,{x:53,y:-5.1,z:0,hp:400,fall:null,hop:null,mantle:null})})()`,
  },
};
if (!flag("--uncapped") && uncappedNames && uncappedNames !== option("--map", "").split(",").length)
  throw Error("Every map of a run is uncapped or none is: give the others a run of their own");
// What the late frames of a run did more of than the others, the most first.
function lateFrames({ late, onTime } = {}) {
  if (!late?.frames || !onTime?.frames) return null;
  return {
    frames: late.frames,
    of: late.frames + onTime.frames,
    stages: Object.entries(late.meanMs)
      .map(([name, ms]) => ({ name, late: r1(ms), onTime: r1(onTime.meanMs[name] ?? 0), more: r1(ms - (onTime.meanMs[name] ?? 0)) }))
      .filter((x) => x.more >= 0.3)
      .sort((a, b) => b.more - a.more),
  };
}
const baseScenarios = option("--map", "spring-offensive,verdun,st-eloi")
  .split(",")
  .map((s) => {
    const [map, team] = s.trim().split("@");
    if (moments[map]) return { ...moments[map], key: map };
    return { map, teamSize: team ? Number(team) : undefined, key: team ? `${map}@${team}` : map };
  });
// --ab "minimap=0;hud=0": each scenario plays as it ships (A) and with each
// variant's extra page options, in mirrored order (A B1 B2 A B2 B1 A) so a laptop
// warming up over the runs weighs on both sides alike. A plays in the middle
// too: it is what every variant is held against. The report adds an A/B
// table: FPS, frame times and the frame-time breakdown per variant.
const abVariants = option("--ab")
  ? [
      { label: "as shipped", query: {} },
      ...option("--ab")
        .split(";")
        .filter(Boolean)
        .map((q) => ({ label: q, query: Object.fromEntries(new URLSearchParams(q)) })),
    ]
  : null;
const scenarios = abVariants
  ? baseScenarios.flatMap((s) =>
      [...abVariants, abVariants[0], ...[...abVariants].reverse()].map((v, i, order) => ({
        ...s,
        base: s.key,
        variant: v.label,
        query: { ...s.query, ...v.query },
        key: `${s.key} [${v.label}] ${order.slice(0, i + 1).filter((o) => o === v).length}`,
      })),
    )
  : baseScenarios;
const sitePath = "/sector-control/",
  root = resolve(dirname(new URL(import.meta.url).pathname), ".."),
  dist = join(root, "dist-profile");
const chromePath =
  process.env.CHROME_PATH ??
  (platform() === "darwin"
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    : existsSync("/usr/bin/google-chrome")
      ? "/usr/bin/google-chrome"
      : "chromium");
const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
const out = resolve(
  option("--out", join(root, "profiles", `${stamp}-${headless ? "headless" : headlessGpu ? `${platform()}-gpu` : platform()}`)),
);
const log = (...a) => console.log("[profile]", ...a);

let before;
if (option("--compare")) {
  const p = resolve(option("--compare"));
  before = JSON.parse(await readFile(p.endsWith(".json") ? p : join(p, "summary.json"), "utf8"));
}

// 1. Build. The profiler build of PlayCanvas fills the per-frame draw/shadow/cull counters.
if (!flag("--no-build")) {
  log("building (profiler build of PlayCanvas) into dist-profile/ …");
  execFileSync(
    process.execPath,
    [join(root, "node_modules/vite/bin/vite.js"), "build", "--base", sitePath, "--outDir", dist, "--minify", "false", "--logLevel", "warn"],
    { cwd: root, stdio: "inherit", env: { ...process.env, SECTOR_PROFILE_BUILD: "1" } },
  );
}
await stat(join(dist, "index.html")).catch(() => {
  throw Error("No dist-profile/: run without --no-build");
});
await mkdir(out, { recursive: true });

// 2. Serve the build.
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".glb": "model/gltf-binary",
  ".wav": "audio/wav",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (!url.pathname.startsWith(sitePath)) throw Error();
    const relative = decodeURIComponent(url.pathname.slice(sitePath.length)),
      file = resolve(dist, relative && !relative.endsWith("/") ? relative : relative + "index.html");
    if (!file.startsWith(dist + sep)) throw Error();
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": mime[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}${sitePath}`;

// 3. Chrome: a fresh profile, a real window on the GPU, nothing throttled.
const profileDir = await mkdtemp(join(tmpdir(), "sector-control-profile-"));
const graphics = headless
  ? ["--headless=new", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  : headlessGpu
    ? // No display on a cloud GPU: headless Chrome draws on the GPU through ANGLE's Vulkan backend.
      [
        "--headless=new",
        "--use-angle=vulkan",
        "--enable-features=Vulkan",
        "--ignore-gpu-blocklist",
        "--enable-gpu-rasterization",
        `--window-size=${width},${height}`,
      ]
    : ["--ignore-gpu-blocklist", "--enable-gpu-rasterization", `--window-size=${width},${height}`, "--window-position=0,0"];
const chrome = spawn(
  chromePath,
  [
    `--user-data-dir=${profileDir}`,
    "--remote-debugging-port=0",
    "--remote-debugging-address=127.0.0.1",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-default-apps",
    "--disable-sync",
    "--disable-component-update",
    "--disable-features=Translate,MediaRouter,OptimizationHints",
    "--mute-audio",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
    "--enable-precise-memory-info",
    ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []),
    ...(uncapped ? ["--disable-gpu-vsync", "--disable-frame-rate-limit"] : []),
    ...graphics,
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);
let chromeLog = "";
chrome.stderr.on("data", (b) => {
  chromeLog = (chromeLog + b).slice(-20000);
});
chrome.on("error", (e) => {
  console.error(`Could not start Chrome at ${chromePath}: ${e.message}. Set CHROME_PATH.`);
  process.exit(1);
});
let active;
for (let i = 0; i < 300 && !active; i++) {
  try {
    active = (await readFile(join(profileDir, "DevToolsActivePort"), "utf8")).split("\n");
  } catch {
    await delay(100);
  }
}
if (!active) throw Error("Chrome did not start: " + chromeLog.slice(-2000));
const port = active[0];
const connect = async (url) => {
  const ws = new WebSocket(url);
  await new Promise((r, j) => {
    ws.addEventListener("open", r, { once: true });
    ws.addEventListener("error", j, { once: true });
  });
  return new CDP(ws);
};
const browser = await connect(`ws://127.0.0.1:${port}${active[1]}`);
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page");
const page = await connect(target.webSocketDebuggerUrl);
let errors = [];
page.on("Runtime.exceptionThrown", (p) => errors.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text));
page.on("Runtime.consoleAPICalled", (p) => {
  if (p.type === "error") errors.push(p.args.map((a) => a.value ?? a.description).join(" "));
});
await page.send("Runtime.enable");
await page.send("Page.enable");
await page.send("Performance.enable");
if (headless || headlessGpu)
  await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: dpr, mobile: false });
// Long tasks and long animation frames (with the scripts behind them) from the first byte.
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `window.__profileLong={tasks:[],frames:[]};try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__profileLong.tasks.push({start:e.startTime,ms:e.duration})}).observe({type:'longtask',buffered:true});new PerformanceObserver(l=>{for(const e of l.getEntries())window.__profileLong.frames.push({start:e.startTime,ms:e.duration,blockingMs:e.blockingDuration,scripts:[...(e.scripts||[])].sort((a,b)=>b.duration-a.duration).slice(0,3).map(s=>({ms:Math.round(s.duration),invoker:s.invoker,source:(s.sourceFunctionName||'')+' '+(s.sourceURL||'').split('/').pop()+':'+s.sourceCharPosition}))})}).observe({type:'long-animation-frame',buffered:true});}catch(e){}`,
});
const evaluate = (e) => page.evaluate(e);
async function until(expression, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if (await evaluate(expression)) return;
    } catch (e) {
      if (!/context|Cannot find/.test(String(e))) throw e;
    }
    if (chrome.exitCode !== null) throw Error("Chrome exited: " + chromeLog.slice(-2000));
    await delay(100);
  }
  throw Error("Timed out waiting for: " + expression);
}

const system = {
  when: new Date().toISOString(),
  host: hostname(),
  os: `${platform()} ${release()} ${arch()}`,
  cpu: cpus()[0]?.model,
  cores: cpus().length,
  memoryGB: Math.round(totalmem() / 2 ** 30),
  chrome: (await browser.send("Browser.getVersion")).product,
  headless,
  headlessGpu,
  uncapped,
  window: [width, height],
  quality,
};
try {
  const gpu = await browser.send("SystemInfo.getInfo");
  system.gpu = {
    devices: gpu.gpu.devices,
    driverBugWorkarounds: gpu.gpu.driverBugWorkarounds?.length,
    featureStatus: gpu.gpu.featureStatus,
    auxAttributes: gpu.gpu.auxAttributes,
  };
} catch (e) {
  system.gpu = { error: String(e) };
}
// A GPU runner whose driver failed would quietly profile SwiftShader: numbers that look real and aren't.
if (headlessGpu && !hasHardwareGpu(system.gpu.devices)) {
  console.error(`No hardware GPU in Chrome (devices: ${JSON.stringify(system.gpu.devices ?? system.gpu)}).`);
  chrome.kill();
  process.exit(1);
}

// 4. Tracing on the browser connection, streamed back gzipped.
async function startTrace({ traceOnly, traceAlso = [] } = {}) {
  await browser.send("Tracing.start", {
    transferMode: "ReturnAsStream",
    streamFormat: "json",
    streamCompression: "gzip",
    traceConfig: {
      recordMode: "recordContinuously",
      includedCategories: [
        ...(traceOnly ?? [
          "devtools.timeline",
          "disabled-by-default-devtools.timeline",
          "disabled-by-default-devtools.timeline.frame",
          "disabled-by-default-devtools.timeline.stack",
          "v8.execute",
          "disabled-by-default-v8.cpu_profiler",
          "blink.user_timing",
          "loading",
          "latencyInfo",
          "toplevel",
          "gpu",
          "disabled-by-default-gpu.service",
          "viz",
          "benchmark",
          "cc",
        ]),
        "__metadata",
        ...traceAlso,
      ],
      excludedCategories: ["*"],
    },
  });
}
// What the page still holds once everything it let go is thrown away. A pause for a full
// clean-up grows with the objects, not the buffers, and the heap's size alone says neither.
async function keptInMemory() {
  try {
    await page.send("HeapProfiler.collectGarbage");
    const from = Date.now();
    await page.send("HeapProfiler.collectGarbage");
    const ms = Date.now() - from,
      { usedSize, backingStorageSize = 0 } = await page.send("Runtime.getHeapUsage");
    return { ms, objectsMB: Math.round(usedSize / 1048576), buffersMB: Math.round(backingStorageSize / 1048576) };
  } catch (e) {
    log(`memory: ${e.message}`);
    return undefined;
  }
}
async function endTrace(file) {
  const done = new Promise((r) => browser.on("Tracing.tracingComplete", r));
  await browser.send("Tracing.end");
  const { stream } = await done,
    chunks = [];
  for (;;) {
    const r = await browser.send("IO.read", { handle: stream, size: 1 << 20 });
    chunks.push(Buffer.from(r.data, r.base64Encoded ? "base64" : "utf8"));
    if (r.eof) break;
  }
  await browser.send("IO.close", { handle: stream });
  const gz = Buffer.concat(chunks);
  await writeFile(file, gz);
  return gz;
}
function longFramesOf(gz) {
  try {
    const json = JSON.parse(gunzipSync(gz).toString("utf8"));
    const events = Array.isArray(json) ? json : json.traceEvents;
    return { long: longFrames(events), waits: longWaits(events), late: lateFrames(events) };
  } catch (e) {
    log(`long frames: ${e.message}`);
    return { long: [], waits: [] };
  }
}
// Busy share of the threads that decide frame rate, from the trace.
function traceBusy(gz) {
  try {
    const json = JSON.parse(gunzipSync(gz).toString("utf8")),
      events = Array.isArray(json) ? json : json.traceEvents;
    const names = new Map(),
      procs = new Map();
    for (const e of events)
      if (e.ph === "M") {
        if (e.name === "thread_name") names.set(`${e.pid}:${e.tid}`, e.args.name);
        if (e.name === "process_name") procs.set(e.pid, e.args.name);
      }
    const busy = new Map();
    let dropped = 0,
      presented = 0,
      first = Infinity,
      last = -Infinity;
    for (const e of events) {
      if (e.ph === "X" && e.dur && /toplevel/.test(e.cat)) {
        first = Math.min(first, e.ts);
        last = Math.max(last, e.ts + e.dur);
        const k = `${e.pid}:${e.tid}`;
        (busy.get(k) ?? busy.set(k, []).get(k)).push([e.ts, e.ts + e.dur]);
      }
      if (e.name === "PipelineReporter" && e.ph === "b") {
        const s = (e.args?.frame_reporter ?? e.args?.chrome_frame_reporter)?.state;
        if (s === "STATE_DROPPED") dropped++;
        else if (s === "STATE_PRESENTED_ALL" || s === "STATE_PRESENTED_PARTIAL") presented++;
      }
    }
    const result = {};
    for (const [k, spans] of busy) {
      const label = `${procs.get(Number(k.split(":")[0])) ?? "?"} / ${names.get(k) ?? k}`;
      if (!/CrRendererMain|CrGpuMain|VizCompositorThread|Compositor$/.test(label) || /Extension/.test(label)) continue;
      spans.sort((a, b) => a[0] - b[0]);
      let total = 0,
        end = -Infinity;
      for (const [s, e] of spans) {
        if (e <= end) continue;
        total += e - Math.max(s, end);
        end = e;
      }
      result[label] = Math.max(result[label] ?? 0, Math.round((total / (last - first)) * 1000) / 10);
    }
    return { tracedSeconds: r1((last - first) / 1e6), busyPercent: result, framesPresented: presented, framesDropped: dropped };
  } catch (e) {
    return { error: String(e).slice(0, 200) };
  }
}

// Where each frame's time goes, from the trace: the page's main thread (the
// game's animation frame, garbage collection, style/layout/paint, waiting on
// the GPU process) and Chrome's GPU process (running the WebGL commands,
// waiting for the GPU before it can show the frame, rasterising the page).
// Milliseconds per animation frame over the traced seconds. A large "waits
// for the GPU" share means the GPU is the limit even when the WebGL timer
// queries read low (they time each render pass, not the queue behind it).
const pipelineRows = [
  ["page", "animation frame (game JS + PlayCanvas)", /^FireAnimationFrame$/],
  ["page", "garbage collection", /^(MinorGC|MajorGC|V8\.GC_MARK_COMPACTOR)$/],
  [
    "page",
    "style, layout and paint",
    /^(UpdateLayoutTree|Layout|Paint|PrePaint|Layerize|UpdateLayer|LocalFrameView::RunPaintLifecyclePhase)$/,
  ],
  ["page", "waits on the GPU process", /^CommandBufferProxyImpl::(WaitForToken|WaitForGetOffset|WaitSyncToken)/],
  ["gpu", "runs the WebGL commands", /^CommandBufferService:PutChanged$/],
  [
    "gpu",
    "waits for the GPU before showing a frame",
    /^(IOSurfaceImageBacking::WaitForCommandsToBeScheduled|CALayerTreeCoordinator::ApplyBackpressure|GLFence::ClientWait|ImageTransportSurfaceOverlayMac::Present|SkiaOutputSurfaceImplOnGpu::SwapBuffers)$/,
  ],
  ["gpu", "rasterises the page (HUD, DOM)", /^RasterDecoderImpl::Do(Raster|EndRaster)CHROMIUM$/],
  [
    "gpu",
    "compiles shaders",
    /^(ProgramManager::DoCompileShader|GLES2DecoderImpl::DoLinkProgram|GLES2DecoderPassthroughImpl::DoLinkProgram|ProgramCache::LoadProgram)/,
  ],
];
function framePipeline(gz) {
  try {
    const json = JSON.parse(gunzipSync(gz).toString("utf8")),
      events = Array.isArray(json) ? json : json.traceEvents;
    const names = new Map(),
      procs = new Map();
    for (const e of events)
      if (e.ph === "M") {
        if (e.name === "thread_name") names.set(`${e.pid}:${e.tid}`, e.args.name);
        if (e.name === "process_name") procs.set(e.pid, e.args.name);
      }
    const thread = (e) => {
      const n = names.get(`${e.pid}:${e.tid}`),
        p = procs.get(e.pid) ?? "";
      return n === "CrRendererMain" && /^Renderer/.test(p) ? "page" : n === "CrGpuMain" && /GPU/.test(p) ? "gpu" : null;
    };
    // Only the busiest renderer is the game's page (not the browser UI).
    const fires = new Map();
    for (const e of events)
      if (e.ph === "X" && e.name === "FireAnimationFrame" && thread(e) === "page") fires.set(e.pid, (fires.get(e.pid) ?? 0) + 1);
    const page = [...fires].sort((a, b) => b[1] - a[1])[0]?.[0];
    // Spans per row, merged so nested events of one row count once.
    const spans = pipelineRows.map(() => []);
    let frames = 0,
      first = Infinity,
      last = -Infinity;
    for (const e of events) {
      if (e.ph !== "X" || !e.dur) continue;
      const t = thread(e);
      if (!t || (t === "page" && e.pid !== page)) continue;
      first = Math.min(first, e.ts);
      last = Math.max(last, e.ts + e.dur);
      if (t === "page" && e.name === "ProxyMain::BeginMainFrame") frames++;
      pipelineRows.forEach(([who, , re], i) => {
        if (who === t && re.test(e.name)) spans[i].push([e.ts, e.ts + e.dur]);
      });
    }
    if (!frames) return null;
    const merged = (list) => {
      list.sort((a, b) => a[0] - b[0]);
      let total = 0,
        end = -Infinity;
      for (const [s, e] of list) {
        if (e <= end) continue;
        total += e - Math.max(s, end);
        end = e;
      }
      return total;
    };
    return {
      frames,
      msPerFrame: r1((last - first) / 1000 / frames),
      rows: pipelineRows.map(([who, label], i) => ({
        thread: who === "page" ? "page main thread" : "GPU process",
        label,
        msPerFrame: Math.round((merged(spans[i]) / 1000 / frames) * 100) / 100,
      })),
    };
  } catch (e) {
    return { error: String(e).slice(0, 200) };
  }
}
// Which JavaScript functions the page spends its animation frames in, from
// the trace's V8 sampling profile of the page's main thread: self and total
// ms per frame by function (the profile build is unminified, so names read
// as in the source). Samples outside animation frames (the Begin click,
// messages between frames) are left out. Lets a run on a remote machine (the
// GPU runner, whose artifacts may not download) say where the time goes.
const driverCalls = ["getProgramParameter", "getBufferSubData", "set width", "set height", "getError", "readPixels", "getSyncParameter"];
function hotFunctions(gz, top = 30) {
  try {
    const json = JSON.parse(gunzipSync(gz).toString("utf8")),
      events = Array.isArray(json) ? json : json.traceEvents;
    const names = new Map();
    for (const e of events) if (e.ph === "M" && e.name === "thread_name") names.set(`${e.pid}:${e.tid}`, e.args.name);
    const fires = new Map(),
      frameSpans = new Map();
    for (const e of events)
      if (e.ph === "X" && e.name === "FireAnimationFrame" && names.get(`${e.pid}:${e.tid}`) === "CrRendererMain") {
        fires.set(e.pid, (fires.get(e.pid) ?? 0) + 1);
        (frameSpans.get(e.pid) ?? frameSpans.set(e.pid, []).get(e.pid)).push([e.ts, e.ts + e.dur]);
      }
    const page = [...fires].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (page === undefined) return null;
    const spans = frameSpans.get(page).sort((a, b) => a[0] - b[0]);
    // The main thread's profile: its Profile event names the id its chunks carry.
    const profile = events.find((e) => e.name === "Profile" && e.pid === page && names.get(`${e.pid}:${e.tid}`) === "CrRendererMain");
    if (!profile) return null;
    const nodes = new Map(),
      parent = new Map();
    let t = profile.args?.data?.startTime ?? 0;
    const samples = [];
    for (const e of events) {
      if (e.name !== "ProfileChunk" || e.id !== profile.id || e.pid !== page) continue;
      const d = e.args.data,
        cp = d.cpuProfile ?? {};
      for (const n of cp.nodes ?? []) {
        nodes.set(n.id, n.callFrame);
        if (n.parent !== undefined) parent.set(n.id, n.parent);
      }
      (cp.samples ?? []).forEach((id, i) => {
        t += d.timeDeltas?.[i] ?? 0;
        samples.push([t, id]);
      });
    }
    if (!samples.length) return null;
    const label = (c) =>
      `${c.functionName || "(anonymous)"} ${(c.url || "")
        .split("/")
        .pop()
        .replace(/-[\w-]{8}\.js$/, ".js")}${c.url ? `:${c.lineNumber + 1}` : ""}`;
    const self = new Map(),
      total = new Map();
    let inFrames = 0,
      j = 0;
    for (let i = 0; i < samples.length; i++) {
      const [ts, id] = samples[i];
      const dt = (samples[i + 1]?.[0] ?? ts) - ts;
      while (j < spans.length && spans[j][1] < ts) j++;
      if (j >= spans.length || spans[j][0] > ts || dt <= 0 || dt > 50000) continue;
      inFrames += dt;
      const c = nodes.get(id);
      if (!c) continue;
      const l = label(c);
      self.set(l, (self.get(l) ?? 0) + dt);
      const seen = new Set();
      for (let k = id; k !== undefined; k = parent.get(k)) {
        const cf = nodes.get(k);
        if (!cf || !cf.url) continue;
        const ll = label(cf);
        if (seen.has(ll)) continue;
        seen.add(ll);
        total.set(ll, (total.get(ll) ?? 0) + dt);
      }
    }
    // Calls that make the page wait for the browser's GPU process: stalls of
    // one function run together when less than 5 ms apart.
    const waits = new Map();
    for (let i = 0; i < samples.length; i++) {
      const [ts, id] = samples[i],
        dt = (samples[i + 1]?.[0] ?? ts) - ts,
        name = nodes.get(id)?.functionName;
      if (dt <= 0 || !driverCalls.includes(name)) continue;
      const runs = waits.get(name) ?? waits.set(name, []).get(name),
        run = runs.at(-1);
      if (run && ts - run.end < 5000) {
        run.end = ts + dt;
        run.us += dt;
      } else runs.push({ end: ts + dt, us: dt });
    }
    const driverWaits = [...waits].map(([fn, runs]) => ({
      fn,
      totalMs: r1(runs.reduce((sum, run) => sum + run.us, 0) / 1000),
      over5Ms: runs.filter((run) => run.us > 5000).length,
      worstMs: r1(Math.max(...runs.map((run) => run.us)) / 1000),
    }));
    const frames = spans.length,
      list = (m) =>
        [...m]
          .sort((a, b) => b[1] - a[1])
          .slice(0, top)
          .map(([fn, us]) => ({ fn, msPerFrame: Math.round((us / 1000 / frames) * 100) / 100 }));
    return {
      frames,
      sampledMsPerFrame: Math.round((inFrames / 1000 / frames) * 100) / 100,
      driverWaits,
      self: list(self),
      total: list(total),
    };
  } catch (e) {
    return { error: String(e).slice(0, 200) };
  }
}
// GPU ms per render pass, from PlayCanvas's GPU profiler (timer queries).
function passStats(list) {
  const by = new Map();
  for (const p of list) if (p) for (const [k, v] of Object.entries(p)) (by.get(k) ?? by.set(k, []).get(k)).push(v);
  const n = list.filter(Boolean).length;
  if (!n) return null;
  return [...by].map(([pass, v]) => ({ pass, frames: v.length, ...spread(v) })).sort((a, b) => b.mean - a.mean);
}

// 5. Statistics.
const pct = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)] : null);
const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
function spread(values) {
  const v = values.filter((x) => Number.isFinite(x) && x >= 0).sort((a, b) => a - b);
  if (!v.length) return null;
  return {
    mean: r1(v.reduce((a, b) => a + b, 0) / v.length),
    p50: r1(pct(v, 0.5)),
    p95: r1(pct(v, 0.95)),
    p99: r1(pct(v, 0.99)),
    max: r1(v.at(-1)),
  };
}
function frameStats(rows, col) {
  const c = Object.fromEntries(col.map((n, i) => [n, i])),
    iv = rows.map((r) => r[c.intervalMs]);
  if (!rows.length) return null;
  const ms = rows.at(-1)[c.t] - rows[0][c.t] + iv[0];
  return {
    frames: rows.length,
    fps: r1(rows.length / (ms / 1000)),
    frameMs: spread(iv),
    // Frames over 4 ms longer or shorter than the one before: what looks like stutter.
    uneven: r1((100 * iv.filter((x, i) => i && Math.abs(x - iv[i - 1]) > 4).length) / iv.length),
    over16_7ms: r1((100 * iv.filter((x) => x > 1000 / 60).length) / iv.length),
    over33_3ms: r1((100 * iv.filter((x) => x > 1000 / 30).length) / iv.length),
    gpuMs: spread(rows.map((r) => r[c.gpuMs]).filter((x) => x >= 0)),
    drawCalls: spread(rows.map((r) => r[c.drawCalls])),
    shadowDraws: spread(rows.map((r) => r[c.shadowDraws])),
    skinnedDraws: spread(rows.map((r) => r[c.skinnedDraws])),
    triangles: spread(rows.map((r) => r[c.triangles])),
    renderScalePct: spread(rows.map((r) => r[c.renderScalePct])),
    shaderSwitches: spread(rows.map((r) => r[c.shaderSwitches])),
    materialSwitches: spread(rows.map((r) => r[c.materialSwitches])),
    engine: {
      renderMs: spread(rows.map((r) => r[c.renderMs])),
      updateMs: spread(rows.map((r) => r[c.updateMs])),
      forwardMs: spread(rows.map((r) => r[c.forwardMs])),
      shadowMapMs: spread(rows.map((r) => r[c.shadowMapMs])),
      cullMs: spread(rows.map((r) => r[c.cullMs])),
      sortMs: spread(rows.map((r) => r[c.sortMs])),
      skinMs: spread(rows.map((r) => r[c.skinMs])),
    },
  };
}

// The recording in stretches of ten seconds, to show when it changed. The fixed
// test (src/engine/render/gpu-yardstick.ts) is the same work every time: longer
// means a slower graphics chip, not a heavier picture.
function stretches(rows, col, t0, length = 10) {
  const c = Object.fromEntries(col.map((n, i) => [n, i])),
    by = Map.groupBy(rows, (r) => Math.floor((r[c.t] - t0) / 1000 / length));
  return [...by].map(([k, v]) => ({
    from: k * length,
    fps: r1((1000 * v.length) / v.reduce((a, r) => a + r[c.intervalMs], 0)),
    gpuMs: spread(v.map((r) => r[c.gpuMs]))?.p50 ?? null,
    yardstickMs: quickest(v.map((r) => r[c.yardstickMs])),
    filteredPct: Math.round((100 * v.filter((r) => r[c.viewFilter] > 0).length) / v.length),
  }));
}
// The quickest, to a hundredth of a millisecond: anything else the chip was
// doing at the time only adds to it.
function quickest(values) {
  const v = values.filter((x) => x >= 0);
  return v.length ? Math.round(Math.min(...v) * 100) / 100 : null;
}

async function run(s) {
  log(`${s.key}: loading`);
  errors = [];
  const dir = join(
    out,
    s.key
      .replace("@", "-")
      .replace(/[^\w.-]+/g, "-")
      .replace(/-+$/, ""),
  );
  await mkdir(dir, { recursive: true });
  const playSeconds = s.seconds ?? seconds;
  const q = new URLSearchParams({
    map: s.map,
    // As a player comes to it, by the loading cover and its button, or straight in.
    [s.byCover ? "play" : "autoplay"]: "",
    perf: "",
    profile: "",
    view: "first",
    quality,
    record: "1",
    duration: String(Math.max(600, playSeconds + 60)),
    ...(s.teamSize ? { teamSize: String(s.teamSize) } : {}),
    ...(uncapped ? { pace: "0", dynres: "0" } : {}),
    ...extraQuery,
    ...(s.query ?? {}),
  });
  const [traceFrom, traceFor] = traceSeconds > 0 && s.trace ? s.trace : [0, traceSeconds];
  const navStart = Date.now();
  // Chrome gives the mouse only to a person's click, and without it the battle waits at its pause menu.
  if (s.byCover)
    await page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `{ let held = null;
        const hold = (canvas) => { held = canvas; queueMicrotask(() => document.dispatchEvent(new Event("pointerlockchange"))); };
        Object.defineProperty(document, "pointerLockElement", { get: () => held });
        Element.prototype.requestPointerLock = async function () { hold(this); };
        document.exitPointerLock = () => hold(null); }`,
    });
  await page.send("Page.navigate", { url: base + "?" + q });
  await until(`document.querySelector('#primary')?.disabled===false`, 300000);
  const readyMs = Date.now() - navStart;
  // A player reads the briefing while it warms up; wait for that unless --rush.
  let warmUpMs = null;
  if (!rush) {
    try {
      await until("window.sectorProfile?.warmedUp()", headless ? 600000 : 60000);
      warmUpMs = Date.now() - navStart;
    } catch {
      log(`${s.key}: warm-up did not finish; clicking Begin anyway`);
    }
  }
  // What is left for later is done while he reaches for the button (src/render/afterwards.ts).
  if (s.byCover) await delay(2000);
  const loadLong = await evaluate("window.__profileLong");
  await writeFile(join(dir, "load.json"), JSON.stringify({ readyMs, ...loadLong }, null, 1));
  const info = await evaluate("window.sectorProfile.info()");
  log(`${s.key}: ready in ${(readyMs / 1000).toFixed(1)} s on ${info.renderer}; playing ${s.warm ?? playSeconds} s`);
  if (s.warm) {
    await evaluate(`document.querySelector('#primary').click()`);
    await delay(s.warm * 1000);
    await rm(dir, { recursive: true, force: true });
    return;
  }
  await evaluate(`window.__profileLong={tasks:[],frames:[]};window.sectorProfile.start()`);
  if (traceFor > 0 && !traceFrom) await startTrace(s);
  const programsBefore = await look();
  const clickAt = Date.now();
  await evaluate(`window.sectorProfile.mark('begin');document.querySelector('${s.byCover ? ".cover-go" : "#primary"}').click()`);
  if (s.stage)
    void delay(s.after * 1000)
      .then(() => evaluate(s.stage))
      .catch((e) => log(`${s.key}: could not be set up: ${e.message}`));
  let traceGz;
  if (traceFor > 0) {
    if (traceFrom) {
      await delay(traceFrom * 1000);
      await startTrace(s);
      await evaluate(`window.sectorProfile.mark('trace start')`);
    }
    await delay(traceFor * 1000);
    await evaluate(`window.sectorProfile.mark('trace end')`);
    traceGz = await endTrace(join(dir, "trace.json.gz"));
  }
  const left = playSeconds * 1000 - (Date.now() - clickAt);
  if (left > 0) await delay(left);
  const programsAfter = await look();
  const otherPrograms =
    programsBefore && programsAfter
      ? busyBetween(programsBefore.programs, programsAfter.programs, (programsAfter.at - programsBefore.at) / 1000, [
          process.pid,
          chrome.pid ?? process.pid,
        ])
      : null;
  if (otherPrograms && otherPrograms.percent >= spoilsAt) log(`${s.key}: ${busyLine(otherPrograms).replaceAll("**", "")}`);
  // The page opens another map for a name it does not know, and the report would carry the wrong one.
  const opened = await evaluate("window.sectorProfile.game()?.map.id");
  if (opened && opened !== s.map) throw new Error(`${s.key}: there is no such map or scenario (the page opened ${opened})`);
  const scene = await evaluate("window.sectorProfile.started()?window.sectorProfile.scene():null");
  // One frame's draws and triangles by what draws them (src/engine/render/draw-breakdown.ts).
  const breakdown = await evaluate("window.sectorProfile.breakdown?.()").catch(() => null);
  if (breakdown) await writeFile(join(dir, "breakdown.json"), JSON.stringify(breakdown, null, 1));
  const { columns, rows, passes, marks, shaders } = await evaluate("window.sectorProfile.stop()");
  const perf = await evaluate("window.sectorProfile.perf()");
  const playLong = await evaluate("window.__profileLong");
  const metrics = Object.fromEntries((await page.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  const shot = await page.send("Page.captureScreenshot", { format: "jpeg", quality: 70 });
  await writeFile(join(dir, "end.jpg"), Buffer.from(shot.data, "base64"));
  const alive = await keptInMemory();
  await writeFile(join(dir, "perf.json"), JSON.stringify(perf, null, 1));
  await writeFile(
    join(dir, "frames.csv"),
    [columns.join(","), ...rows.map((r) => r.map((v) => (Number.isInteger(v) ? v : v.toFixed(3))).join(","))].join("\n"),
  );
  const c = Object.fromEntries(columns.map((n, i) => [n, i])),
    t0 = marks.find((m) => m.label === "begin")?.t ?? rows[0]?.[c.t];
  // The first frames after Begin build the match; drop frames until the first tick.
  const playIndex = rows.map((r, i) => i).filter((i) => rows[i][c.tick] > 0),
    play = playIndex.map((i) => rows[i]),
    cut = t0 + (traceFrom ? 10 : traceFor) * 1000;
  const gpuPasses = passes ? passStats(playIndex.map((i) => passes[i])) : null;
  if (passes) await writeFile(join(dir, "gpu-passes.json"), JSON.stringify(playIndex.map((i) => passes[i])));
  const stalls = play
    .map((r, i) => ({
      atSecond: r1((r[c.t] - t0) / 1000),
      tick: r[c.tick],
      frameMs: r1(r[c.intervalMs]),
      // What a garbage collection gave back in or right after this frame.
      heapFreedMB: Math.max(0, Math.round((play[i - 1] ?? r)[c.heapMB] - Math.min(...play.slice(i, i + 3).map((n) => n[c.heapMB])))),
    }))
    .sort((a, b) => b.frameMs - a.frameMs)
    .slice(0, 8);
  // What the game's own code spent each of them on. The rest of a long frame
  // went to the browser, the graphics driver or another thread.
  for (const stall of stalls) {
    const slow = (perf.slowFrames ?? []).find((f) => Math.abs(f.frameMs - stall.frameMs) < 0.2 && Math.abs(f.tick - stall.tick) < 10);
    if (!slow) continue;
    stall.phases = Object.fromEntries(
      Object.entries(slow.phases)
        .filter(([, ms]) => ms >= 3)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([name, ms]) => [name, r1(ms)]),
    );
    stall.counts = Object.fromEntries(Object.entries(slow.counts).filter(([, n]) => n));
  }
  const linked = play.length ? play.at(-1)[c.shadersLinked] - play[0][c.shadersLinked] : 0;
  const stages = Object.fromEntries(
    Object.entries(perf.stages ?? {}).map(([k, v]) => [k, { mean: r1(v.averageMs), p95: r1(v.p95Ms), max: r1(v.maxMs) }]),
  );
  const result = {
    key: s.key,
    seconds: playSeconds,
    base: s.base,
    otherPrograms,
    variant: s.variant,
    map: s.map,
    teamSize: scene ? Math.round(scene.soldiers / 2) : s.teamSize,
    webgl: info,
    load: {
      beginReadyMs: readyMs,
      warmUpDoneMs: warmUpMs,
      longTasks: loadLong.tasks.length,
      longTaskMs: Math.round(loadLong.tasks.reduce((a, t) => a + t.ms, 0)),
      longestTaskMs: Math.round(Math.max(0, ...loadLong.tasks.map((t) => t.ms))),
      clickToFirstTickMs: r1(perf.startToFirstTickMs),
    },
    all: frameStats(play, columns),
    opening:
      traceFor > 0 && !traceFrom
        ? frameStats(
            play.filter((r) => r[c.t] < cut),
            columns,
          )
        : null,
    steady: frameStats(
      play.filter((r) => r[c.t] >= (traceFor > 0 ? cut : t0 + 10000)),
      columns,
    ),
    stretches: stretches(play, columns, t0),
    worstFrames: stalls,
    lateFrames: lateFrames(perf),
    shaderPrograms: {
      createdDuringPlay: (shaders ?? []).map((x) => ({ atSecond: r1((x.t - t0) / 1000), name: x.name, drawn: x.drawn })),
      linkedDuringPlay: linked,
      compileMs: r1(play.length ? play.at(-1)[c.shaderCompileMs] - play[0][c.shaderCompileMs] : 0),
    },
    memory: {
      vramMB: r1(play.at(-1)?.[c.vramMB]),
      jsHeapMB: { start: r1(play[0]?.[c.heapMB]), end: r1(play.at(-1)?.[c.heapMB]) },
      alive,
      domNodes: metrics.Nodes,
    },
    playLongTasks: {
      count: playLong.tasks.length,
      totalMs: Math.round(playLong.tasks.reduce((a, t) => a + t.ms, 0)),
      worstLoAF: playLong.frames.sort((a, b) => b.ms - a.ms).slice(0, 3),
    },
    cpuStages: stages,
    events: perf.counters,
    scene,
    breakdown: breakdown
      ? { total: breakdown.total, top: breakdown.groups.slice(0, 15), shadowPasses: breakdown.shadowPasses ?? null }
      : null,
    trace: traceGz
      ? {
          seconds: traceFor,
          ...traceBusy(traceGz),
          pipeline: framePipeline(traceGz),
          hot: hotFunctions(traceGz),
          ...longFramesOf(traceGz),
        }
      : null,
    gpuPasses,
    errors: [...new Set(errors)].slice(0, 10),
  };
  result.profilerCounters = play.some((r) => r[c.cameras] > 0);
  result.limiter = limiter(result);
  log(
    `${s.key}: ${result.all?.fps} fps, p95 ${result.all?.frameMs?.p95} ms, GPU p50 ${result.all?.gpuMs?.p50 ?? "n/a"} ms, ${result.all?.drawCalls?.mean} draws`,
  );
  return result;
}
function limiter(r) {
  const a = r.steady ?? r.all;
  if (!a) return "no frames recorded";
  const frame = a.frameMs.p50,
    gpu = a.gpuMs?.p50,
    cpu = (r.cpuStages.simulation?.mean ?? 0) + (r.cpuStages.presentation?.mean ?? 0) + (r.cpuStages.renderSubmit?.mean ?? 0);
  if (gpu != null && gpu > 0.8 * frame) return `GPU-bound: the GPU takes ${gpu} ms of a ${frame} ms frame`;
  const wait = r.trace?.pipeline?.rows?.find((x) => /waits for the GPU/.test(x.label))?.msPerFrame;
  if (wait != null && wait > 0.3 * frame)
    return `GPU-bound: Chrome waits ${wait} ms of each ${frame} ms frame for the GPU to finish (GPU timer reads ${gpu ?? "n/a"} ms; it misses queued work)`;
  if (cpu > 0.8 * frame) return `CPU-bound: game code and draw submission take ${r1(cpu)} ms of a ${frame} ms frame`;
  if (frame <= 1000 / 55) return `keeping up with the display (${frame} ms median frame; GPU ${gpu ?? "n/a"} ms, CPU ${r1(cpu)} ms)`;
  return `mixed: ${frame} ms median frame, GPU ${gpu ?? "n/a"} ms, main-thread CPU ${r1(cpu)} ms`;
}

// 6. Report.
const fmt = (v) => (v == null ? "–" : String(v));
const d = (x) => (x ? `${fmt(x.p50)} / ${fmt(x.p95)} / ${fmt(x.p99)} / ${fmt(x.max)}` : "–");
function markdown(results, before) {
  const L = [
    `# Bellum Magnum performance profile`,
    ``,
    `${system.when.slice(0, 16).replace("T", " ")} UTC · ${system.chrome} · ${system.os} · ${system.cpu} (${system.cores} cores, ${system.memoryGB} GB)${commit ? ` · commit ${commit.slice(0, 7)}` : ""}`,
    `GPU: ${results[0]?.webgl.renderer ?? "?"} · timer queries: ${results[0]?.webgl.gpuTimerQueries ? "yes" : "no (GPU ms unavailable; see trace)"} · canvas ${results[0]?.webgl.canvas?.join("×")} at DPR ${results[0]?.webgl.devicePixelRatio} · quality ${quality}${uncapped ? " · uncapped (no vsync, even pace or automatic resolution unless a query sets them)" : ""}${headless ? " · HEADLESS SOFTWARE GPU: numbers are not real" : ""}`,
    ``,
    `| Scenario | FPS | Frame ms p50 / p95 / p99 / max | Uneven | >16.7 ms | >33 ms | GPU ms p50 / p95 | Draw calls avg (max) | Triangles avg | Load to Begin | Limiter |`,
    `|---|---|---|---|---|---|---|---|---|---|---|`,
  ];
  for (const r of results) {
    const a = r.all ?? {};
    L.push(
      `| ${r.key} | ${fmt(a.fps)} | ${d(a.frameMs)} | ${fmt(a.uneven)}% | ${fmt(a.over16_7ms)}% | ${fmt(a.over33_3ms)}% | ${a.gpuMs ? `${a.gpuMs.p50} / ${a.gpuMs.p95}` : "–"} | ${fmt(a.drawCalls?.mean)} (${fmt(a.drawCalls?.max)}) | ${a.triangles ? Math.round(a.triangles.mean / 1000) + "k" : "–"} | ${(r.load.beginReadyMs / 1000).toFixed(1)} s | ${r.limiter} |`,
    );
  }
  for (const r of results) if (r.otherPrograms) L.push("", `${r.key}: ${busyLine(r.otherPrograms)}`);
  if (before) {
    L.push(
      "",
      `## Compared with ${before.system?.when?.slice(0, 16) ?? "earlier run"} (${before.system?.chrome ?? ""})`,
      "",
      "| Scenario | FPS | Frame p95 ms | GPU p50 ms | Draw calls | Load to Begin s |",
      "|---|---|---|---|---|---|",
    );
    for (const r of results) {
      const b = before.results?.find((x) => x.key === r.key);
      if (!b) continue;
      const ch = (x, y, k = 1) =>
        x == null || y == null ? "–" : `${r1(y * k)} → ${r1(x * k)} (${x - y >= 0 ? "+" : ""}${r1((x - y) * k)})`;
      L.push(
        `| ${r.key} | ${ch(r.all?.fps, b.all?.fps)} | ${ch(r.all?.frameMs?.p95, b.all?.frameMs?.p95)} | ${ch(r.all?.gpuMs?.p50, b.all?.gpuMs?.p50)} | ${ch(r.all?.drawCalls?.mean, b.all?.drawCalls?.mean)} | ${ch(r.load.beginReadyMs, b.load.beginReadyMs, 1 / 1000)} |`,
      );
    }
  }
  if (abVariants) {
    const mean = (v) => {
      const x = v.filter((n) => Number.isFinite(n));
      return x.length ? r1(x.reduce((a, b) => a + b, 0) / x.length) : null;
    };
    const row = (r, re) => r.trace?.pipeline?.rows?.find((x) => re.test(x.label))?.msPerFrame;
    L.push(
      "",
      `## A/B (mirrored runs, means${warmSeconds ? `, after ${warmSeconds} s of play to warm up` : ""})`,
      "",
      "| Scenario | Variant | FPS | Frame mean ms | Frame p95 ms | GPU timer p50 ms | Game frame JS ms | Chrome waits for GPU ms | Runs (FPS) |",
      "|---|---|---|---|---|---|---|---|---|",
    );
    for (const base of [...new Set(results.map((r) => r.base))])
      for (const v of abVariants) {
        const rs = results.filter((r) => r.base === base && r.variant === v.label);
        if (!rs.length) continue;
        L.push(
          `| ${base} | ${v.label} | ${fmt(mean(rs.map((r) => r.all?.fps)))} | ${fmt(mean(rs.map((r) => 1000 / r.all?.fps)))} | ${fmt(mean(rs.map((r) => r.all?.frameMs?.p95)))} | ${fmt(mean(rs.map((r) => r.all?.gpuMs?.p50)))} | ${fmt(mean(rs.map((r) => row(r, /animation frame/))))} | ${fmt(mean(rs.map((r) => row(r, /waits for the GPU/))))} | ${rs.map((r) => r.all?.fps).join(", ")} |`,
        );
      }
  }
  for (const r of results) {
    L.push(
      "",
      `## ${r.key}`,
      "",
      `${r.scene ? `${r.scene.soldiers} soldiers (${r.scene.alive} alive at the end), ${r.scene.tanks} tanks, ${r.scene.drawables} mesh instances${r.scene.shadowProxies ? `, ${r.scene.shadowProxies.proxies} merged scenery shadow casters` : ""}. ` : ""}Events: ${
        Object.entries(r.events ?? {})
          .filter(([k]) => !/navigation/.test(k))
          .map(([k, v]) => `${k} ${v}`)
          .join(", ") || "none"
      }.`,
      "",
    );
    if (r.breakdown) {
      const k = (n) => `${r1(n / 1000)}k`;
      L.push(
        `Last frame by what draws it (${r.breakdown.total.draws} draws, ${k(r.breakdown.total.triangles)} triangles; shadows ${r.breakdown.total.shadowDraws} draws${r.breakdown.shadowPasses?.length ? ` (per cascade drawn: ${r.breakdown.shadowPasses.join(", ")})` : ""}, ${k(r.breakdown.total.shadowTriangles)} triangles; all groups in breakdown.json):`,
        "",
        "| Group | Draws | Triangles | Shadow draws | Shadow triangles |",
        "|---|---|---|---|---|",
        ...r.breakdown.top.map((g) => `| ${g.name} | ${g.draws} | ${k(g.triangles)} | ${g.shadowDraws} | ${k(g.shadowTriangles)} |`),
        "",
      );
    }
    L.push(
      "| Window | FPS | Frame ms p50 / p95 / p99 / max | GPU ms p50 / p95 / max | Draw calls p50 / p95 | Shadow draws p50 | Scene scale % p50 / mean |",
      "|---|---|---|---|---|---|---|",
    );
    for (const [name, w] of [
      [`whole ${r.seconds} s`, r.all],
      [`opening ${traceSeconds} s (traced)`, r.opening],
      ["after the opening", r.steady],
    ])
      if (w)
        L.push(
          `| ${name} | ${w.fps} | ${d(w.frameMs)} | ${w.gpuMs ? `${w.gpuMs.p50} / ${w.gpuMs.p95} / ${w.gpuMs.max}` : "–"} | ${w.drawCalls?.p50} / ${w.drawCalls?.p95} | ${fmt(w.shadowDraws?.p50)} | ${w.renderScalePct ? `${w.renderScalePct.p50} / ${w.renderScalePct.mean}` : "–"} |`,
        );
    if (r.stretches?.length) {
      const fixed = r.stretches.some((x) => x.yardstickMs !== null);
      L.push(
        "",
        "| From second | FPS | GPU ms p50 | Fixed graphics test, quickest ms | Frames blurred by shell shock or death |",
        "|---|---|---|---|---|",
        ...r.stretches.map((x) => `| ${x.from} | ${x.fps} | ${fmt(x.gpuMs)} | ${fmt(x.yardstickMs)} | ${x.filteredPct}% |`),
      );
      if (fixed)
        L.push(
          "",
          "The fixed test is the same work each time, on a chip left idle for one picture: when it takes longer, the graphics chip itself has slowed down.",
        );
    }
    L.push("", "CPU per frame, ms (mean / p95 / max):", "");
    for (const [k, v] of Object.entries(r.cpuStages)) L.push(`- game ${k}: ${v.mean} / ${v.p95} / ${v.max}`);
    if (r.profilerCounters && r.all)
      for (const [k, v] of Object.entries(r.all.engine)) if (v) L.push(`- engine ${k}: ${v.mean} / ${v.p95} / ${v.max}`);
    if (r.lateFrames)
      L.push(
        "",
        `${r.lateFrames.frames} of ${r.lateFrames.of} frames took over 25 ms. What they spent their time on, mean ms, next to the others (page: all of the game's work in the frame; beforePage: other work that kept it waiting for its turn; stages under 0.3 ms more are left out):`,
        "",
        "| Stage | Late frames | Others | More |",
        "|---|---|---|---|",
        ...r.lateFrames.stages.map((x) => `| ${x.name} | ${x.late} | ${x.onTime} | ${x.more} |`),
      );
    L.push(
      "",
      `Worst frames: ${r.worstFrames.map((f) => `${f.frameMs} ms at ${f.atSecond} s`).join(", ")}.`,
      ...r.worstFrames
        .filter((f) => f.phases)
        .map((f) => {
          const list = (o) =>
            Object.entries(o)
              .map(([k, v]) => `${k} ${v}`)
              .join(", ");
          return `- ${f.frameMs} ms at ${f.atSecond} s, game CPU ms: ${list(f.phases) || "under 3 each"}${Object.keys(f.counts).length ? ` (${list(f.counts)})` : ""}${f.heapFreedMB >= 20 ? `; ${f.heapFreedMB} MB of JS heap freed` : ""}`;
        }),
      `Load: Begin ready after ${(r.load.beginReadyMs / 1000).toFixed(1)} s${r.load.warmUpDoneMs ? `, warm-up done at ${(r.load.warmUpDoneMs / 1000).toFixed(1)} s` : rush ? " (--rush: Begin clicked before the warm-up)" : ""} with ${r.load.longTasks} long tasks (${r.load.longTaskMs} ms total, longest ${r.load.longestTaskMs} ms); Begin to first tick ${fmt(r.load.clickToFirstTickMs)} ms.`,
      `Shaders linked during play: ${r.shaderPrograms.linkedDuringPlay} (${r.shaderPrograms.compileMs} ms)${
        r.shaderPrograms.createdDuringPlay.length
          ? `; first needed in battle: ${r.shaderPrograms.createdDuringPlay
              .slice(0, 12)
              .map((x) => `${x.name} at ${x.atSecond} s${x.drawn ? ` for ${x.drawn}` : ""}`)
              .join(", ")}`
          : ""
      }. GPU memory ${fmt(r.memory.vramMB)} MB; JS heap ${fmt(r.memory.jsHeapMB.start)} → ${fmt(r.memory.jsHeapMB.end)} MB${
        r.memory.alive
          ? `; alive after a clean-up of everything (${r.memory.alive.ms} ms): ${r.memory.alive.objectsMB} MB of objects, ${r.memory.alive.buffersMB} MB of buffers`
          : ""
      }.`,
      `Long tasks during play: ${r.playLongTasks.count} (${r.playLongTasks.totalMs} ms).${r.playLongTasks.worstLoAF[0] ? ` Worst long frame ${Math.round(r.playLongTasks.worstLoAF[0].ms)} ms: ${r.playLongTasks.worstLoAF[0].scripts.map((s) => `${s.ms} ms ${s.invoker} ${s.source}`).join("; ") || "no script attribution"}.` : ""}`,
    );
    if (r.trace?.busyPercent)
      L.push(
        `Trace (${r.trace.tracedSeconds} s): ${Object.entries(r.trace.busyPercent)
          .map(([k, v]) => `${k} busy ${v}%`)
          .join(", ")}; frames presented ${r.trace.framesPresented}, dropped ${r.trace.framesDropped}.`,
      );
    const pipe = r.trace?.pipeline;
    if (pipe?.rows) {
      L.push(
        "",
        `Where frame time goes (traced ${r.trace.seconds} s, ${pipe.frames} frames, ${pipe.msPerFrame} ms per frame; threads run side by side, so rows add up per thread, not across):`,
        "",
        "| Thread | Work | ms per frame |",
        "|---|---|---|",
      );
      for (const x of pipe.rows) L.push(`| ${x.thread} | ${x.label} | ${x.msPerFrame} |`);
    }
    const hot = r.trace?.hot;
    if (hot?.self?.length) {
      L.push(
        "",
        `Hot JavaScript in animation frames (V8 samples, ${hot.sampledMsPerFrame} ms per frame sampled over ${hot.frames} frames; self = in the function itself, total = with what it calls):`,
        "",
        "| Self ms/frame | Function | | Total ms/frame | Function |",
        "|---|---|---|---|---|",
      );
      for (let i = 0; i < Math.max(hot.self.length, hot.total.length); i++)
        L.push(
          `| ${hot.self[i]?.msPerFrame ?? ""} | ${hot.self[i]?.fn ?? ""} | | ${hot.total[i]?.msPerFrame ?? ""} | ${hot.total[i]?.fn ?? ""} |`,
        );
    }
    if (r.trace?.long?.length) {
      L.push("", "Longest traced frames, ms: the code each spent its time in, and Chrome's GPU process meanwhile:", "");
      for (const f of r.trace.long)
        L.push(
          `- ${f.ms} at ${f.atSecond} s${f.collectionMs ? `, garbage collection ${f.collectionMs}` : ""}: ${f.path.slice(-14).join(" > ")}. GPU process: ${f.gpu.join(", ") || "idle"}`,
        );
    }
    if (r.trace?.late) {
      const { frames, late, idle, busyMs, otherBusyMs, more } = r.trace.late;
      L.push(
        "",
        `Late frames after the first ten seconds: ${late} of ${frames}, ${idle} of them with time left in the page. The page worked ${busyMs} ms in a late one, ${otherBusyMs} ms in the others. What took more time in them, ms (and in the others):`,
        "",
        more.join(", "),
      );
    }
    if (r.trace?.waits?.length) {
      L.push("", "Longest waits between two frames of the page, ms, and what Chrome was at:", "");
      for (const f of r.trace.waits)
        L.push(
          `- ${f.ms} at ${f.atSecond} s: ${f.threads.join("; ") || "nothing that shows"}. The page's code: ${f.path.slice(-14).join(" > ") || "none"}`,
        );
    }
    if (hot?.driverWaits?.length) {
      L.push(
        "",
        "Calls that wait on the graphics driver (whole trace; a stall is one unbroken wait):",
        "",
        "| Call | Total ms | Stalls over 5 ms | Worst ms |",
        "|---|---|---|---|",
      );
      for (const x of hot.driverWaits) L.push(`| ${x.fn} | ${x.totalMs} | ${x.over5Ms} | ${x.worstMs} |`);
    }
    if (r.gpuPasses?.length) {
      L.push(
        "",
        "GPU time per render pass, ms (timer queries; mean / p50 / p95; on a Mac only the whole frame, as timing each pass slows the game):",
        "",
      );
      for (const p of r.gpuPasses.slice(0, 14)) L.push(`- ${p.pass}: ${p.mean} / ${p.p50} / ${p.p95}`);
    }
    if (r.errors.length) L.push("", `Page errors: ${r.errors.map((e) => "`" + String(e).split("\n")[0].slice(0, 160) + "`").join(", ")}`);
  }
  L.push(
    "",
    'Notes: frame ms is the time between animation frames, so it includes vsync waits; GPU ms is the sum of WebGL timer queries around each render pass: it misses work queued behind them, so trust the trace’s "waits for the GPU" row when they disagree. Game CPU stages are nested (presentation includes renderSubmit). Frames before the first tick (match setup) are left out. Each scenario folder has frames.csv, perf.json, load.json, end.jpg and, when traced, trace.json.gz for DevTools > Performance.',
  );
  return L.join("\n") + "\n";
}

const results = [];
try {
  if (warmSeconds)
    await run({ ...scenarios[0], key: "warming up", warm: warmSeconds }).catch((e) => log(`warming up failed: ${e.message}`));
  for (const s of scenarios) {
    try {
      results.push(await run(s));
    } catch (e) {
      log(`${s.key} failed: ${e.message}`);
      results.push({ key: s.key, failed: String(e.message), errors: errors.slice(0, 10) });
    }
  }
} finally {
  browser.close();
  page.close();
  chrome.kill();
  server.close();
  await delay(500);
  await rm(profileDir, { recursive: true, force: true }).catch(() => {});
}
const ok = results.filter((r) => !r.failed);
let commit;
try {
  commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
} catch {}
await writeFile(join(out, "system.json"), JSON.stringify(system, null, 1));
await writeFile(
  join(out, "summary.json"),
  JSON.stringify(
    {
      system,
      commit,
      options: {
        seconds,
        traceSeconds,
        quality,
        uncapped,
        warmSeconds,
        headless,
        rush,
        query: extraQuery,
        ab: option("--ab") ?? null,
        window: [width, height],
      },
      results,
    },
    null,
    1,
  ),
);
await writeFile(
  join(out, "summary.md"),
  markdown(ok, before) +
    results
      .filter((r) => r.failed)
      .map((r) => `\n## ${r.key}: FAILED\n\n${r.failed}\n`)
      .join(""),
);
let zip = `${out}.zip`;
try {
  execFileSync("zip", ["-qr", zip, basename(out)], { cwd: dirname(out) });
} catch {
  zip = `${out}.tar.gz`;
  execFileSync("tar", ["-czf", zip, basename(out)], { cwd: dirname(out) });
}
console.log("\n" + (await readFile(join(out, "summary.md"), "utf8")).split("\n## ")[0]);
log(`report: ${join(out, "summary.md")}`);
log(`send this file: ${zip}`);
if (results.some((r) => r.failed)) process.exitCode = 1;
