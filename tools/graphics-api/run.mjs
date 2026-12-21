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
  const file = files[new URL(request.url, "http://localhost").pathname];
  if (!file) return response.writeHead(404).end();
  response.writeHead(200, { "content-type": file.endsWith(".mjs") ? "text/javascript" : "text/html" }).end(await readFile(file));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
  headless: false,
  args: [
    "--enable-unsafe-webgpu",
    "--ignore-gpu-blocklist",
    "--disable-gpu-vsync",
    "--disable-frame-rate-limit",
    ...(headless ? ["--headless=new", "--use-angle=vulkan", "--enable-features=Vulkan"] : []),
  ],
});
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
      if (!rows.length && api === "webgl2")
        console.log(
          "WebGPU adapter:",
          await page.evaluate(async () => {
            const info = (await navigator.gpu?.requestAdapter())?.info;
            return info ? `${info.vendor} ${info.architecture} ${info.description}` : "none";
          }),
        );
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
