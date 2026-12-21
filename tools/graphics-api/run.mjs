// WebGL 2 against WebGPU on one PlayCanvas scene (scene.html), in Chrome:
//
//   node tools/graphics-api/run.mjs               a window on this machine's GPU
//   node tools/graphics-api/run.mjs --headless-gpu   the Linux GPU runner (Vulkan)
//
// Each API runs in mirrored order at a few mesh counts. The numbers per frame:
// the page's own script time, and the CPU time of Chrome's page and GPU
// processes (every thread), which is where a graphics API's cost per draw goes.
// Frame rates are unlocked from the display, so FPS is what the machine can do.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = dirname(fileURLToPath(import.meta.url));
const headless = process.argv.includes("--headless-gpu");
const meshCounts = [250, 500, 1000];
const warmMs = 4000;
const measureMs = 8000;

const files = {
  "/": join(here, "scene.html"),
  "/playcanvas.mjs": join(here, "../../node_modules/playcanvas/build/playcanvas.mjs"),
};
const server = createServer(async (request, response) => {
  const path = new URL(request.url, "http://localhost").pathname;
  if (path === "/blank") return response.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>blank</title>");
  const file = files[path];
  if (!file) return response.writeHead(404).end();
  response.writeHead(200, { "content-type": file.endsWith(".mjs") ? "text/javascript" : "text/html" }).end(await readFile(file));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}/`;

const adapterName = () =>
  navigator.gpu?.requestAdapter({ powerPreference: "high-performance" }).then(
    (adapter) => (adapter ? `${adapter.info.vendor} ${adapter.info.architecture} ${adapter.info.description}`.trim() : "none"),
    (error) => String(error),
  ) ?? "no navigator.gpu";
// Headless Chrome on Linux may hand WebGPU its software renderer while WebGL
// is on the graphics card, so try a few switch sets until one gives the card.
const switchSets = headless
  ? [
      ["--use-angle=vulkan", "--enable-features=Vulkan", "--disable-vulkan-surface"],
      ["--use-angle=vulkan", "--enable-features=Vulkan", "--disable-vulkan-surface", "--disable-software-rasterizer"],
      ["--use-angle=vulkan", "--enable-features=Vulkan", "--use-webgpu-power-preference=force-high-performance"],
      ["--use-angle=gl-egl", "--enable-features=Vulkan", "--disable-vulkan-surface"],
    ]
  : [[]];
const launch = (switches) =>
  chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
    headless: false,
    // Playwright's own switch for the software renderer would offer it here.
    ignoreDefaultArgs: ["--enable-unsafe-swiftshader"],
    args: [
      "--enable-unsafe-webgpu",
      "--ignore-gpu-blocklist",
      "--disable-gpu-vsync",
      "--disable-frame-rate-limit",
      ...(headless ? ["--headless=new"] : []),
      ...switches,
    ],
  });
let browser;
for (const switches of switchSets) {
  const candidate = await launch(switches);
  const page = await candidate.newPage();
  await page.goto(base + "blank");
  const adapter = await page.evaluate(adapterName);
  console.log(`WebGPU adapter with [${switches.join(" ")}]: ${adapter}`);
  if (/nvidia|amd|intel|apple/i.test(adapter)) {
    await page.close();
    browser = candidate;
    break;
  }
  // What Chrome itself says about its graphics, to see why the card was refused.
  await page.goto("chrome://gpu").catch(() => {});
  await delay(3000);
  const report = await page.evaluate(() => {
    const text = (node) =>
      [...node.childNodes].map((n) => (n.nodeType === 3 ? n.data : (n.shadowRoot ? text(n.shadowRoot) : "") + text(n) + "\n")).join("");
    return text(document.body);
  });
  console.log(
    report
      .split("\n")
      .filter((line) => line.length < 400 && /webgpu|dawn|adapter|swiftshader|nvidia/i.test(line))
      .slice(0, 40)
      .join("\n"),
  );
  await candidate.close();
}
if (!browser) {
  server.close();
  console.log("No switch set gave WebGPU the graphics card; nothing was timed.");
  process.exit(1);
}
const root = await browser.newBrowserCDPSession();
const cpu = async () => {
  const seconds = {};
  for (const { type, cpuTime } of (await root.send("SystemInfo.getProcessInfo")).processInfo)
    seconds[type] = (seconds[type] ?? 0) + cpuTime;
  return seconds;
};

const rows = [];
let failed = false;
try {
  for (const meshes of meshCounts)
    for (const api of ["webgl2", "webgpu", "webgpu", "webgl2"]) {
      const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
      const errors = new Set();
      page.on("pageerror", (error) => errors.add(error.message.slice(0, 200)));
      page.on("console", (message) => message.type() === "error" && errors.add(message.text().slice(0, 200)));
      await page.goto(`${base}?api=${api}&meshes=${meshes}`);
      await delay(warmMs);
      const read = () => page.evaluate(() => (window.bench.ready ? { type: window.bench.type, ...window.bench.read() } : window.bench));
      const [before, cpuBefore] = [await read(), await cpu()];
      await delay(measureMs);
      const [after, cpuAfter] = [await read(), await cpu()];
      const frames = after.frames - before.frames;
      if (!(frames > 0) || after.type !== api || errors.size) {
        failed = true;
        console.log(`${api} ${meshes}: type ${after.type}, ${frames} frames, ${after.error ?? ""} ${[...errors].slice(0, 5).join(" | ")}`);
      }
      if (frames > 0) {
        const perFrame = (type) => (1000 * ((cpuAfter[type] ?? 0) - (cpuBefore[type] ?? 0))) / frames;
        rows.push({
          meshes,
          api: after.type,
          draws: after.draws,
          fps: (1000 * frames) / (after.time - before.time),
          script: (after.script - before.script) / frames,
          page: perFrame("renderer"),
          gpu: perFrame("GPU"),
        });
      }
      await page.close();
    }
} finally {
  await browser.close();
  server.close();
}
console.log("\n| Meshes | API | Draws | FPS | Page script ms | Page process CPU ms | GPU process CPU ms |\n|---|---|---|---|---|---|---|");
for (const r of rows)
  console.log(
    `| ${r.meshes} | ${r.api} | ${r.draws} | ${r.fps.toFixed(0)} | ${r.script.toFixed(2)} | ${r.page.toFixed(2)} | ${r.gpu.toFixed(2)} |`,
  );
if (failed) process.exitCode = 1;
