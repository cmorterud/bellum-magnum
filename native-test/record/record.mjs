// Records a Verdun battle from the game for the native test:
//   SECTOR_PROFILE_BUILD=1 npx vite build --base /sector-control/ --outDir dist-profile --minify false
//   node native-test/record/record.mjs <folder> [frames=360] [seconds before=30]
//   node native-test/record/pack.mjs <folder> native-test/verdun.bin
// It needs no graphics card: the game runs in a headless Chromium on SwiftShader,
// at the size, quality and settings `npm run profile` uses on a Mac.
import { createServer } from "node:http";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const [folder, frames = "360", before = "30"] = process.argv.slice(2);
if (!folder) throw Error("Usage: record.mjs <folder> [frames] [seconds before]");
const out = resolve(folder),
  here = fileURLToPath(new URL(".", import.meta.url)),
  game = join(here, "../../dist-profile"),
  started = Date.now(),
  log = (...text) => console.log(`${((Date.now() - started) / 1000).toFixed(0)} s:`, ...text);
await mkdir(out, { recursive: true });

const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = createServer(async (request, reply) => {
  const path = new URL(request.url, "http://localhost").pathname;
  try {
    if (request.method === "POST") {
      const parts = [];
      for await (const part of request) parts.push(part);
      await writeFile(join(out, path.split("/").pop()), Buffer.concat(parts));
      return reply.end();
    }
    const file = path.replace("/sector-control/", "/").replace(/\/$/, "/index.html"),
      body = await readFile(join(game, file));
    reply.writeHead(200, { "Content-Type": mime[extname(file)] ?? "application/octet-stream" });
    reply.end(body);
  } catch {
    reply.writeHead(404);
    reply.end();
  }
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader", "--enable-features=Vulkan", "--js-flags=--max-old-space-size=8192"],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 813 } });
page.setDefaultTimeout(1200000);
page.on("pageerror", (e) => log("page error:", String(e).slice(0, 400)));
await page.addInitScript({ path: join(here, "recorder.js") });
// Until the battle is near, only what lasts is drawn: baked textures and their
// smaller sizes, not the scene, its shadows or its finish.
await page.addInitScript(() => {
  const lasting = (pass) => {
    if (pass.depthStencilAttachment) return false;
    const view = pass.colorAttachments[0]?.view,
      to = view && window.__rec.textureOf(view);
    if (!to) return true;
    const ofScreen = to.width >= innerWidth / 8 && Math.abs(to.width / to.height - innerWidth / innerHeight) < 0.03;
    return to !== window.__rec.canvasTex && !ofScreen;
  };
  window.__rec.skipFrame = (pass) => !lasting(pass);
  window.__rec.skip = window.__rec.skipFrame;
});
const query = new URLSearchParams({
  map: "verdun",
  autoplay: "",
  perf: "",
  profile: "",
  view: "first",
  quality: "high",
  record: "1",
  duration: "600",
  gpu: "webgpu",
  simworker: "0",
  pace: "0",
});
await page.goto(`http://127.0.0.1:${server.address().port}/sector-control/?${query}`);
await page.waitForFunction(() => document.querySelector("#primary")?.disabled === false);
await page.waitForFunction(() => window.sectorProfile?.warmedUp());
log("the battlefield is ready");
await page.evaluate(() => {
  window.__rec.virtual();
  document.querySelector("#primary").click();
});
const run = (n) => page.evaluate((n) => window.__rec.run(n), n);
await page.evaluate(() => Object.assign(window.__rec, { dt: 1000 / 24, cpuScale: 0 }));
for (let s = 0; s < Number(before); s++) await run(24);
log(`${before} s into the battle`);
// Twelve frames in full: shadows, the last picture (for smoothing edges) and the eye's adaptation fill.
await page.evaluate(() => Object.assign(window.__rec, { dt: 1000 / 72, cpuScale: 0.35, skip: null }));
for (let i = 0; i < 12; i++) await run(1);
log("battle:", JSON.stringify(await page.evaluate(() => window.sectorProfile.scene())));
log("before the first frame:", JSON.stringify(await page.evaluate(() => window.__rec.snapshot())));
await page.evaluate(() => {
  window.__rec.recording = true;
});
for (let i = 0; i < Number(frames); i++) {
  // The first frame is drawn too, to hold the players' pictures against; the rest are only written down.
  await page.evaluate((whole) => {
    window.__rec.skip = whole ? null : () => true;
  }, i === 0);
  await run(1);
  await page.evaluate((i) => window.__rec.flushFrame(i), i);
  if (i === 0) {
    await writeFile(join(out, "picture.json"), JSON.stringify(await page.evaluate(() => window.__rec.picture())));
    await rename(join(out, "picture"), join(out, "picture.raw"));
  }
  if (i % 40 === 0) log(`frame ${i}, ${await page.evaluate(() => window.__rec.draws)} draws`);
}
const errors = await page.evaluate(() => window.__rec.errors);
await browser.close();
server.close();
if (errors.length) throw Error("The recording has errors:\n" + errors.join("\n"));
log("done");
