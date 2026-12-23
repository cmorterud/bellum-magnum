// Renders the map guide's top-down pictures (map-guide/index.html) from the
// game itself: each battlefield opens with ?overview, the orthographic camera
// straight down over the whole map (src/rendering.ts), in a window shaped to
// the map so the picture spans exactly overheadFrame (src/map-overhead.ts).
//   npx vite build
//   node tools/map-overheads.mjs [dist] [out] [map...]
// Writes <out>/<map>.json, naming each picture with the ground stamp it
// shows, and the JPEGs beside it (one per distinct ground among the map's
// modes). The guide shows a picture only while its stamp matches the map, and
// draws a plan from the map data otherwise. Night maps are skipped: they are
// black from above, and the guide finds the daylight map with the same
// ground. CHROME_PATH overrides the browser; software rendering works.
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { resolve, join, extname, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { launchChrome } from "./chrome-launch.mjs";
import { mapGuideStamps } from "./map-guide-stamps.mjs";

const [distArg, outArg, ...only] = process.argv.slice(2);
const dist = resolve(distArg ?? "dist"),
  out = resolve(outArg ?? "public/map-guide/overheads");
const fields = mapGuideStamps(only).filter((f) => !f.night);
if (only.length && !fields.length) {
  console.log("Nothing to render: " + only.join(", ") + " is a night map, shown with its daylight twin's picture.");
  process.exit(0);
}
let commit = "";
try {
  commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
} catch {}
const chromePath =
  process.env.CHROME_PATH ??
  (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome");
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
  ".mp4": "video/mp4",
};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const file = resolve(dist, decodeURIComponent(url.pathname.slice(1)) || "index.html");
    if (!file.startsWith(dist + sep) && file !== dist) throw Error();
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": mime[extname(file)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;
const { chrome, port, profile } = await launchChrome(
  chromePath,
  [
    "--headless=new",
    "--remote-debugging-port=0",
    "--no-first-run",
    "--no-sandbox",
    "--mute-audio",
    "--hide-scrollbars",
    "--ignore-gpu-blocklist",
    "--enable-unsafe-swiftshader",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "about:blank",
  ],
  { prefix: "map-overheads-" },
);
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page");
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let seq = 0;
const pending = new Map();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
});
const send = (method, params = {}) =>
  new Promise((ok, fail) => {
    const id = ++seq;
    pending.set(id, (m) => (m.error ? fail(Error(method + ": " + m.error.message)) : ok(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const until = async (expression, ms = 180000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if (await evaluate(expression)) return;
    } catch (e) {
      if (!/context/.test(String(e))) throw e;
    }
    await delay(200);
  }
  throw Error("Timed out: " + expression);
};
const frames = () => evaluate(`window.sectorRenderReview.state().frames`);

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await mkdir(out, { recursive: true });
  for (const field of fields) {
    const images = [];
    for (const mode of field.modes) {
      const same = images.find((i) => i.ground === mode.ground);
      if (same) {
        same.modes.push(mode.id);
        continue;
      }
      const file = mode.id === "default" ? `${field.id}.jpg` : `${field.id}.${mode.id}.jpg`;
      const started = Date.now();
      // The window's shape decides what the ortho camera frames: its height
      // spans depth + 10 m, so its width must be width / (depth + 10) of that.
      const { width: w, depth: d } = mode;
      const query = new URLSearchParams({
        map: field.id,
        view: "first",
        autoplay: "",
        renderReview: "",
        playtest: "",
        video: "0",
        clip: "120",
        duration: "120",
        quality: "high",
        overview: "",
      });
      if (mode.id !== "default") query.set("mode", mode.id);
      const height = Math.min(900, Math.round((1800 * (d + 10)) / w)),
        width = Math.round((height * w) / (d + 10));
      await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
      await send("Page.navigate", { url: base + "?" + query });
      await until(`/^(Play|Start training)/.test(document.querySelector('#primary')?.textContent.trim())`);
      await evaluate(`document.querySelector('#primary').click()`);
      await until(`window.sectorRenderReview?.state().frames>=2`);
      await evaluate(
        `(()=>{const s=document.createElement('style');s.textContent='#ui,.playtest,.build-version{visibility:hidden!important}';document.head.append(s);})()`,
      );
      const at = await frames();
      await until(`window.sectorRenderReview.state().frames>=${at + 4}`);
      const jpeg = Buffer.from((await send("Page.captureScreenshot", { format: "jpeg", quality: 80 })).data, "base64");
      await writeFile(join(out, file), jpeg);
      images.push({ file, ground: mode.ground, modes: [mode.id], width, height });
      console.log(
        JSON.stringify({
          map: field.id,
          mode: mode.id,
          file,
          width,
          height,
          bytes: jpeg.length,
          seconds: Math.round((Date.now() - started) / 1000),
        }),
      );
    }
    await writeFile(
      join(out, field.id + ".json"),
      JSON.stringify({ map: field.id, commit, rendered: new Date().toISOString().slice(0, 10), images }, null, 1) + "\n",
    );
  }
} finally {
  ws.close();
  chrome.kill();
  server.close();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
