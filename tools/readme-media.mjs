// Renders the README's GIFs and screenshots from a production build.
//   npm run build -- --base /
//   node tools/readme-media.mjs                      every set piece into docs/media
//   node tools/readme-media.mjs collapse tank        only these
//   node tools/readme-media.mjs --preview collapse   half size, every third frame, into playtest-artifacts/readme-media
//   node tools/readme-media.mjs --keyframes=5 tank   five evenly spaced frames as PNGs (default 3), for framing a shot
// Options: --dist <dir> (default dist), --out <dir> (default docs/media),
// --clips <dir> (default public/clips: the landing page's muted MP4 clip and
// poster for every moving piece; off in --preview and --keyframes),
// Pieces marked clipOnly (landing page only) write the clip and poster but no GIF.
// --social (the link preview's stills into docs/media/social, for
// tools/brand-images.mjs), --gpu (use the machine's GPU instead of SwiftShader: much faster where
// there is one), --frames (also keep each piece's PNG frames).
// Set pieces live in tools/readme-set-pieces.mjs. Each one is a seeded
// battle filmed through sectorRenderReview.film(): the simulation advances
// a fixed number of ticks between frames, so a run is repeatable and does
// not depend on how slowly the software GPU draws.
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, writeFile, mkdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join, extname, sep, dirname } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { launchChrome } from "./chrome-launch.mjs";
import { CDP } from "./cdp.mjs";
import { setPieces } from "./readme-set-pieces.mjs";
import { hasHardwareGpu } from "./gpu-runner/guard.mjs";

const argv = process.argv.slice(2),
  flags = new Set(argv.filter((a) => a.startsWith("--") && !["--dist", "--out", "--clips"].includes(a)));
const option = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const optionValues = new Set([option("--dist"), option("--out"), option("--clips")].filter(Boolean));
const names = argv.filter((a) => !a.startsWith("--") && !optionValues.has(a));
const keyArg = [...flags].find((f) => f.startsWith("--keyframes")),
  keyframes = keyArg ? Math.max(2, Number(keyArg.split("=")[1] ?? 3)) : 0,
  preview = flags.has("--preview") || keyframes,
  gpu = flags.has("--gpu"),
  keepFrames = flags.has("--frames");
const unknown = names.filter((n) => !setPieces.some((p) => p.name === n));
if (unknown.length) throw Error(`Unknown set piece ${unknown.join(", ")}; known: ${setPieces.map((p) => p.name).join(", ")}`);
const chosen = names.length
  ? setPieces.filter((p) => names.includes(p.name))
  : setPieces.filter((p) => !!p.social === flags.has("--social"));
const social = chosen.every((p) => p.social);
const dist = resolve(option("--dist") ?? "dist"),
  out = resolve(option("--out") ?? (preview ? "playtest-artifacts/readme-media" : social ? "docs/media/social" : "docs/media"));
const clips = preview ? undefined : resolve(option("--clips") ?? "public/clips");
const sitePath = process.env.PAGES_BASE_PATH ?? "/";
if (!/^\/([a-zA-Z0-9_-]+\/)*$/.test(sitePath)) throw Error("Invalid deployment base path");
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
};
execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
await stat(join(dist, "index.html")).catch(() => {
  throw Error(`No build in ${dist}: run npm run build -- --base ${sitePath}`);
});
await mkdir(out, { recursive: true });
if (clips) await mkdir(clips, { recursive: true });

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
const graphics = !gpu
  ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  : process.platform === "linux"
    ? // No display on a cloud GPU (the Linux GPU runner): headless Chrome draws through ANGLE's Vulkan backend.
      ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"]
    : ["--enable-gpu", "--ignore-gpu-blocklist"];
const {
  chrome,
  port,
  profile,
  log: chromeLog,
} = await launchChrome(
  chromePath,
  [
    "--headless=new",
    "--remote-debugging-port=0",
    "--remote-debugging-address=127.0.0.1",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--mute-audio",
    "--hide-scrollbars",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
    ...graphics,
    "about:blank",
  ],
  { prefix: "sector-control-media-" },
);
if (gpu) {
  // A GPU whose driver failed would quietly film on SwiftShader for hours; stop so CI can fall back.
  const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const socket = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((r, j) => {
    socket.addEventListener("open", r, { once: true });
    socket.addEventListener("error", j, { once: true });
  });
  const info = await new CDP(socket).send("SystemInfo.getInfo").catch((e) => ({ error: String(e) }));
  socket.close();
  if (!hasHardwareGpu(info.gpu?.devices)) {
    console.error(`--gpu: no hardware GPU in Chrome (${JSON.stringify(info.gpu?.devices ?? info)}).`);
    chrome.kill();
    process.exit(1);
  }
  console.log(JSON.stringify({ gpu: info.gpu.auxAttributes?.glRenderer ?? info.gpu.devices[0] }));
}
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page");
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => {
  ws.addEventListener("open", r, { once: true });
  ws.addEventListener("error", j, { once: true });
});
const client = new CDP(ws),
  errors = [];
client.on("Runtime.exceptionThrown", (p) => errors.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text));
await client.send("Runtime.enable");
await client.send("Page.enable");

// CDP gives up on a call after a minute; a 720p SwiftShader frame takes
// 10-20 s, so frames are fetched by polling a promise the page keeps.
const evaluate = (expression) => client.evaluate(expression);
async function until(expression, ms = 120000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if (await evaluate(expression)) return;
    } catch (e) {
      if (!/context|Cannot find/.test(String(e))) throw e;
    }
    if (chrome.exitCode !== null) throw Error("Chrome exited: " + chromeLog().slice(-2000));
    await delay(200);
  }
  throw Error("Timed out: " + expression);
}
async function slow(expression, ms = 600000) {
  await evaluate(
    `window.__media={done:false};Promise.resolve().then(async()=>${expression}).then(v=>{window.__media={done:true,value:v}},e=>{window.__media={done:true,error:String(e&&e.stack||e)}})`,
  );
  await until("window.__media.done", ms);
  const r = await evaluate("(()=>{const r=window.__media;window.__media=null;return r;})()");
  if (r.error) throw Error(r.error);
  return r.value;
}
const review = (call) => slow(`window.sectorRenderReview.${call}`);
const viewport = (width, height) =>
  client.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });

async function film(piece) {
  // clipSize films the landing page's clip larger than the README GIF, which
  // is scaled down from the same frames.
  const started = Date.now(),
    [width, height] = piece.clipSize && clips ? piece.clipSize : piece.size,
    scale = preview ? 0.5 : 1,
    // Drawn at twice the size and scaled down: filmed at its own small size, grass and
    // far edges come out as hard speckle, which compression then smears.
    over = preview ? 1 : 2;
  const frames = piece.frames ?? 1,
    step = preview && frames > 1 ? 3 : 1,
    shots = [];
  if (keyframes) shots.push(...new Set(Array.from({ length: keyframes }, (_, k) => Math.round((k * (frames - 1)) / (keyframes - 1)))));
  else for (let i = 0; i < frames; i += step) shots.push(i);
  console.log(JSON.stringify({ piece: piece.name, map: piece.map, frames: shots.length, size: [width * scale, height * scale] }));
  // Warm up small: every frame drawn before filming costs GPU time for nothing.
  await viewport(160, 90);
  const query = new URLSearchParams({
    map: piece.map,
    view: "first",
    autoplay: "",
    playtest: "",
    renderReview: "",
    video: "0",
    clip: "600",
    duration: "600",
    quality: piece.quality ?? "high",
    record: String(piece.seed ?? 1),
    ...piece.query,
  });
  await client.send("Page.navigate", { url: base + "?" + query });
  await until(
    `document.querySelector('#primary')?.disabled===false&&document.querySelector('#primary').textContent.trim().startsWith('Play')`,
    180000,
  );
  await evaluate(`document.querySelector('#primary').click()`);
  await until(`window.sectorRenderReview?.state().frames>=2`);
  for (let left = piece.warm ?? 0; left > 0; left -= 300) await review(`advance(${Math.min(300, left)})`);
  const context = (await piece.setup?.(review)) ?? {};
  await viewport(Math.round(width * scale * over), Math.round(height * scale * over));
  const dir = await mkdtemp(join(tmpdir(), `readme-${piece.name}-`));
  let last = 0;
  for (const [n, i] of shots.entries()) {
    for (let e = last + 1; e <= i; e++) for (const call of [piece.events?.[e] ?? []].flat()) await review(call);
    if (!n && piece.events?.[0]) await review(piece.events[0]);
    const shot = piece.shot(frames > 1 ? i / (frames - 1) : 0, context);
    const ticks = n ? (i - last) * (piece.ticks ?? 2) : 0;
    last = i;
    const url = await slow(`(async R=>{R.film(${JSON.stringify(shot)},${ticks});return R.still('image/png');})(window.sectorRenderReview)`);
    await writeFile(join(dir, `f${String(n).padStart(4, "0")}.png`), Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
    if (n % 10 === 0)
      console.log(
        JSON.stringify({ piece: piece.name, frame: n + 1, of: shots.length, seconds: Math.round((Date.now() - started) / 1000) }),
      );
  }
  await review("film(null)");
  if (keyframes) {
    for (const n of shots.keys())
      execFileSync("cp", [join(dir, `f${String(n).padStart(4, "0")}.png`), join(out, `${piece.name}-key${n}.png`)]);
    await rm(dir, { recursive: true, force: true });
    console.log(JSON.stringify({ piece: piece.name, keyframes: out, seconds: Math.round((Date.now() - started) / 1000) }));
    return;
  }
  const file = join(out, piece.file),
    w = Math.round(width * scale),
    gifWidth = Math.round(piece.size[0] * scale);
  await mkdir(dirname(file), { recursive: true });
  if (frames > 1) {
    const fps = (piece.fps ?? 15) / step;
    const filter = `fps=${fps},scale=${gifWidth}:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=${piece.colors ?? 160}:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle`;
    // Landing-only pieces (clipOnly) skip the README GIF and keep just the clip.
    if (!piece.clipOnly)
      execFileSync("ffmpeg", [
        "-y",
        "-loglevel",
        "error",
        "-framerate",
        String(fps),
        "-i",
        join(dir, "f%04d.png"),
        "-vf",
        filter,
        "-loop",
        "0",
        file,
      ]);
    // The landing page's reel (src/landing-clips.ts): the same frames as a small
    // muted H.264 MP4 that starts playing while it loads, and its first frame.
    if (clips) {
      const clip = join(clips, `${piece.name}.mp4`),
        poster = join(clips, `${piece.name}.jpg`);
      // src/landing-clips.test.ts caps a clip at 900 KB: raise the CRF until it fits.
      for (let crf = piece.crf ?? 27; ; crf++) {
        execFileSync("ffmpeg", [
          "-y",
          "-loglevel",
          "error",
          "-framerate",
          String(fps),
          "-i",
          join(dir, "f%04d.png"),
          "-vf",
          `scale=${w}:-2:flags=lanczos,format=yuv420p`,
          "-c:v",
          "libx264",
          "-preset",
          "slow",
          "-crf",
          String(crf),
          ...(piece.gop ? ["-g", String(piece.gop)] : []),
          "-profile:v",
          "main",
          "-movflags",
          "+faststart",
          "-an",
          clip,
        ]);
        const bytes = (await stat(clip)).size;
        if (bytes < 880_000 || crf >= 35) break;
        console.log(JSON.stringify({ piece: piece.name, clip: `${bytes} bytes at CRF ${crf}, over 880 KB; trying ${crf + 1}` }));
      }
      // Its test caps a poster at 120 KB, which the print's grain can pass.
      for (let q = 4; q <= 12; q++) {
        execFileSync("ffmpeg", [
          "-y",
          "-loglevel",
          "error",
          "-i",
          join(dir, `f${String(piece.poster ?? 0).padStart(4, "0")}.png`),
          "-vf",
          `scale=${w}:-2:flags=lanczos,format=yuvj420p`,
          "-q:v",
          String(q),
          poster,
        ]);
        if ((await stat(poster)).size < 115_000) break;
      }
      console.log(JSON.stringify({ piece: piece.name, clip, kilobytes: Math.round((await stat(clip)).size / 1024) }));
    }
  } else
    execFileSync("ffmpeg", [
      "-y",
      "-loglevel",
      "error",
      "-i",
      join(dir, "f0000.png"),
      "-vf",
      `scale=${w}:-2:flags=lanczos`,
      "-q:v",
      "3",
      file,
    ]);
  if (keepFrames) execFileSync("cp", ["-r", dir, join(out, `${piece.name}-frames`)]);
  await rm(dir, { recursive: true, force: true });
  if (piece.clipOnly && frames > 1) {
    console.log(JSON.stringify({ piece: piece.name, seconds: Math.round((Date.now() - started) / 1000) }));
    return;
  }
  const bytes = (await stat(file)).size,
    budget = piece.budget ?? (frames > 1 ? 3_500_000 : 200_000);
  console.log(
    JSON.stringify({
      piece: piece.name,
      wrote: file,
      kilobytes: Math.round(bytes / 1024),
      seconds: Math.round((Date.now() - started) / 1000),
    }),
  );
  if (bytes > budget && !preview)
    console.warn(
      `${piece.file} is ${Math.round(bytes / 1024)} KB, over its ${Math.round(budget / 1024)} KB budget: shorten it or lower colors`,
    );
}

let failed = false;
try {
  for (const piece of chosen) {
    try {
      await film(piece);
    } catch (e) {
      failed = true;
      console.error(`${piece.name} failed: ${e.stack ?? e}`);
    }
  }
  if (errors.length) console.warn("Page errors:\n" + [...new Set(errors)].slice(0, 10).join("\n"));
} finally {
  client.close();
  chrome.kill();
  server.close();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
if (failed) process.exit(1);
// These now show the game as it is, so the README media workflow leaves them be.
const kept = chosen.filter((piece) => !piece.social).map((piece) => piece.name);
if (kept.length && clips === resolve("public/clips"))
  await (await import("./media-stamps.mjs")).writeStamps(kept, { readme: out === resolve("docs/media") });
