// What one picture costs the graphics chip, and what each part of it costs:
//   npm run gpu:frame-cost -- --map verdun
// Plays the battle hands-off for a while, then stops it and draws the same
// moment over and over, once per variant (no shadows, no bloom, no ground...).
// Nothing in the picture moves between variants, so a saving of a few tenths of
// a millisecond shows, where two played runs differ by a millisecond or more.
//
// Two sizes say what limits a variant: at the ordinary one the page's own work
// can hide the graphics chip's; at `--ratio 2` (four times the pixels) the chip
// is the slower of the two, and the difference is the cost of the extra pixels.
//
// Options (all optional):
//   --map verdun,spring-offensive   battlefields (default verdun)
//   --seconds 20       seconds of battle before the picture is held
//   --draws 40         pictures drawn per measurement
//   --rounds 5         times the whole list of variants is gone through
//   --ratio 1,2        canvas pixels per CSS pixel
//   --size 1600x900    browser window size
//   --quality high     graphics level; "basic" is Low as a basic computer has it (src/basic-computer.ts)
//   --only bloom,ssao  variants by name (always with "as shipped")
//   --heaviest 8       also leave out, one at a time, the groups with the most triangles
//   --query "a=b;a=c"  extra page options; each part between semicolons is a battle of its own
//   --stacks           on a Mac: where Chrome's graphics process spends its time (`sample`),
//                      as shipped and for each variant named with --only
//   --dist <dir>       a finished profiler build instead of building one
//   --headless         software drawing: only for testing this tool
//   --allow-software   go on when Chrome has no graphics chip
//   CHROME_PATH=...    another Chrome or Chromium
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, resolve, sep } from "node:path";
import { platform } from "node:os";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const i = argv.indexOf(name);
  return i < 0 ? fallback : argv[i + 1];
};
const flag = (name) => argv.includes(name);
const root = resolve(dirname(fileURLToPath(import.meta.url)), ".."),
  dist = resolve(option("--dist", join(root, "dist-profile"))),
  sitePath = "/sector-control/";
const maps = option("--map", "verdun").split(","),
  seconds = Number(option("--seconds", 20)),
  draws = Number(option("--draws", 40)),
  rounds = Number(option("--rounds", 5)),
  ratios = option("--ratio", "1,2").split(",").map(Number),
  [width, height] = option("--size", "1600x900").split("x").map(Number),
  only = option("--only")?.split(","),
  quality = option("--quality", "high"),
  level = quality === "basic" ? "low&chip=basic" : quality;

// Each variant changes the held picture (`r` is the Renderer, `hide` leaves
// groups out of the scene, src/gpu-hide.ts) and returns nothing; the page puts
// everything back to `as shipped` before the next one.
const variants = {
  "as shipped": "",
  shadows: "r.sun.light.castShadows=false",
  // The sun's shadow maps stay as they are, but are not drawn again.
  "still-shadows": "stillShadows()",
  // One reading a pixel instead of nine or four.
  pcf1: "sun.shadowType=pc1",
  pcf3: "sun.shadowType=0",
  // Leaves, grass and wire drawn after the solid things instead of before them.
  "leaves-last": "leavesLast()",
  terrain: "hide(['terrain'])",
  scenery: "hide(['scenery'])",
  lines: "hide(['lines'])",
  soldiers: "hide(['soldiers'])",
  transparent: "hide(['transparent'])",
  sky: "hide(['sky'])",
  scene: "hide(['all'])",
  ssao: "frame.ssao.type='none';frame.update()",
  shafts: "frame.volumetricFog.enabled=false;frame.update()",
  bloom: "frame.bloom.intensity=0;frame.update()",
  post: "frame.ssao.type='none';frame.volumetricFog.enabled=false;frame.bloom.intensity=0;frame.update()",
  // These two add to the picture: shell shock at its strongest, and the same with its blur at full size.
  shock: "view.set('tool',{blur:4,saturate:.3,contrast:.75})",
  "shock-whole": "view.halfFrom=Infinity;view.set('tool',{blur:4,saturate:.3,contrast:.75})",
};
if (!option("--dist"))
  execFileSync(
    process.execPath,
    [join(root, "node_modules/vite/bin/vite.js"), "build", "--base", sitePath, "--outDir", dist, "--minify", "false", "--logLevel", "warn"],
    { cwd: root, stdio: "inherit", env: { ...process.env, SECTOR_PROFILE_BUILD: "1" } },
  );
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".json": "application/json",
};
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (!path.startsWith(sitePath)) throw Error("outside the site");
    const relative = path.slice(sitePath.length),
      file = resolve(dist, !relative || relative.endsWith("/") ? relative + "index.html" : relative);
    if (!file.startsWith(dist + sep)) throw Error("outside the build");
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));

const software = flag("--headless");
const installed = platform() === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome";
const browser = await chromium.launch({
  headless: software,
  executablePath: process.env.CHROME_PATH ?? (existsSync(installed) ? installed : undefined),
  args: [
    "--mute-audio",
    "--ignore-gpu-blocklist",
    "--disable-gpu-vsync",
    "--disable-frame-rate-limit",
    "--disable-backgrounding-occluded-windows",
    "--disable-renderer-backgrounding",
    ...(software ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : []),
  ],
});
// Draws one variant for a few seconds while macOS samples the graphics process.
async function stacks(page, names) {
  const { processInfo } = await (await browser.newBrowserCDPSession()).send("SystemInfo.getProcessInfo");
  const pid = processInfo.find((p) => p.type === "GPU")?.id;
  for (const name of names) {
    const drawing = page.evaluate((n) => window.__keepDrawing(n, 6000), name);
    await new Promise((r) => setTimeout(r, 1500));
    const text = execFileSync("sample", [String(pid), "3", "5", "-mayDie"], { encoding: "utf8", maxBuffer: 1 << 28 });
    console.log(`\nstacks, ${name}: ${await drawing} pictures in 6 s`);
    const lines = text.split("\n"),
      top = lines.findIndex((l) => l.startsWith("Sort by top of stack"));
    console.log(lines.slice(top, top + 25).join("\n"));
    // The heaviest thread's tree, without its thin branches.
    const threads = lines.map((l, i) => (/^ {4}\d+ Thread_/.test(l) ? i : -1)).filter((i) => i >= 0);
    for (const start of threads) {
      const end = threads.find((i) => i > start) ?? top;
      const kept = lines.slice(start, end).filter((l) => Number(l.match(/(\d+) /)?.[1]) >= 60 && !/mach_msg|semwait|kevent|psynch/.test(l));
      if (/CrGpuMain|Metal|metal/.test(lines[start]))
        console.log(
          kept
            .slice(0, 90)
            .map((l) => l.slice(0, 190))
            .join("\n"),
        );
    }
  }
}
const median = (list) => list.toSorted((a, b) => a - b)[list.length >> 1];
try {
  for (const [map, extra] of maps.flatMap((m) =>
    option("--query", "")
      .split(";")
      .map((q) => [m, q]),
  )) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Math.max(...ratios) });
    page.on("pageerror", (e) => console.log("page error:", e.message));
    const query = `map=${map}&autoplay&profile&quality=${level}&view=first&duration=600&record=1&pace=0&dynres=0&${extra}`;
    await page.goto(`http://127.0.0.1:${server.address().port}${sitePath}?${query}`);
    await page.waitForFunction(() => document.querySelector("#primary")?.disabled === false && window.sectorProfile?.warmedUp(), null, {
      timeout: 300_000,
      polling: 300,
    });
    const info = await page.evaluate(() => window.sectorProfile.info());
    console.log(`${map} ${extra}: ${info.renderer}, canvas ${info.canvas.join("×")}, timer queries ${info.gpuTimerQueries}`);
    if (/swiftshader|llvmpipe|software/i.test(info.renderer) && !software && !flag("--allow-software"))
      throw Error("Chrome has no graphics chip here");
    await page.evaluate(() => document.querySelector("#primary").click());
    await page.waitForTimeout(seconds * 1000);
    const heaviest = Number(option("--heaviest", 0));
    const held = { ...variants };
    if (heaviest) {
      const { groups } = await page.evaluate(() => window.sectorProfile.breakdown());
      for (const g of groups.toSorted((a, b) => b.triangles - a.triangles).slice(0, heaviest)) {
        held[g.name] = `hide([${JSON.stringify(g.name)}])`;
        console.log(`${g.name}: ${g.draws} draws, ${Math.round(g.triangles / 1000)}k triangles in the scene`);
      }
    }
    const names = Object.keys(held).filter((n) => !(n in variants) || n === "as shipped" || !only || only.includes(n));
    const table = await page.evaluate(holdAndMeasure, { variants: held, names, draws, rounds, ratios });
    for (const { ratio, canvas, ms, sent, passes, drew, tick } of table) {
      const base = median(ms["as shipped"]);
      console.log(`\n${map}, tick ${tick}, canvas ${canvas.join("×")} (ratio ${ratio}), ${draws} draws × ${rounds} rounds, ms a picture`);
      console.log("| Changed | median ms | lowest to highest | saves ms | page's part, ms | triangles |\n|---|---|---|---|---|---|");
      for (const name of names) {
        const list = ms[name];
        console.log(
          `| ${name === "as shipped" ? "nothing (as shipped)" : name} | ${median(list).toFixed(2)} | ${Math.min(...list).toFixed(2)} to ${Math.max(...list).toFixed(2)} | ${name === "as shipped" ? "" : (base - median(list)).toFixed(2)} | ${median(sent[name]).toFixed(2)} | ${Math.round(drew[name] / 1000)}k |`,
        );
      }
      for (const [name, times] of Object.entries(passes)) console.log(`GPU timers, ${name}: ${times}`);
    }
    if (flag("--stacks")) await stacks(page, names);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}

// Runs in the page. Its loops stop with requestAnimationFrame, so the battle
// stays where it was and only the pictures below are drawn.
async function holdAndMeasure({ variants, names, draws, rounds, ratios }) {
  window.requestAnimationFrame = () => 0;
  await new Promise((r) => setTimeout(r, 500));
  const { renderer: r, hide, view } = window.sectorProfile.held(),
    app = r.app,
    gl = app.graphicsDevice.gl,
    pixel = new Uint8Array(4);
  // Reading a pixel back waits until everything before it is drawn.
  const drawn = () => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    app.graphicsDevice.activeFramebuffer = undefined;
  };
  // Whole pictures only: in play a draw whose shader is still being built is
  // left out for a few frames, and a new variant needs new shaders.
  r.patientShaders = false;
  // The near shadow map every picture, the other two in turn (src/render/soldier-build.ts).
  let turn = 0;
  r.scheduleShadowCascades = () => {
    turn++;
    if (r.sun.light.castShadows) sun.shadowUpdateOverrides = still ? [0, 0, 0] : [1, turn % 2, 1 - (turn % 2)];
  };
  let still = false;
  const stillShadows = () => {
    still = true;
  };
  // Triangles handed to the graphics chip in two pictures, halved.
  const triangles = () => {
    let corners = 0;
    const undo = [];
    const count = (on, name, of) => {
      const own = on[name];
      on[name] = function (...a) {
        corners += of(a);
        return own.apply(this, a);
      };
      undo.push(() => (on[name] = own));
    };
    const sum = (list, from, n, times, at) => {
      let total = 0;
      for (let i = 0; i < n; i++) total += list[from + i] * (times ? times[at + i] : 1);
      return total;
    };
    count(gl, "drawElements", (a) => a[1]);
    count(gl, "drawArrays", (a) => a[2]);
    count(gl, "drawElementsInstanced", (a) => a[1] * a[4]);
    count(gl, "drawArraysInstanced", (a) => a[2] * a[3]);
    const multi = app.graphicsDevice.extMultiDraw;
    if (multi) {
      count(multi, "multiDrawElementsWEBGL", (a) => sum(a[1], a[2], a[6]));
      count(multi, "multiDrawElementsInstancedWEBGL", (a) => sum(a[1], a[2], a[8], a[6], a[7]));
    }
    app.render();
    app.render();
    for (const u of undo) u();
    return Math.round(corners / 6);
  };
  const measure = (count) => {
    drawn();
    const start = performance.now();
    for (let i = 0; i < count; i++) app.render();
    const sent = performance.now();
    drawn();
    return { ms: (performance.now() - start) / count, sent: (sent - start) / count };
  };
  // Low has no post-processing, and nothing there to leave out.
  const frame = r.frame ?? { ssao: {}, volumetricFog: {}, bloom: {}, update() {} },
    sun = r.sun.light.light ?? r.sun.light._light,
    world = app.scene.layers.layerList.filter((l) => l.opaqueSortMode === 2);
  // Alpha-tested draws after the solid ones; the engine puts them first.
  const key = (m) => m._sortKeyForward ^ 0x400000;
  const leavesLast = () => {
    for (const l of world) {
      l.customSortCallback = (a, b) => key(b) - key(a) || b.mesh.id - a.mesh.id;
      l.opaqueSortMode = 5;
    }
  };
  const shipped = {
    ssao: frame.ssao.type,
    shafts: frame.volumetricFog.enabled,
    bloom: frame.bloom.intensity,
    shadows: r.sun.light.castShadows,
    type: sun.shadowType,
    halfFrom: view.halfFrom,
  };
  const restore = () => {
    hide([]);
    view.set("tool", undefined);
    view.halfFrom = shipped.halfFrom;
    frame.ssao.type = shipped.ssao;
    frame.volumetricFog.enabled = shipped.shafts;
    frame.bloom.intensity = shipped.bloom;
    r.sun.light.castShadows = shipped.shadows;
    if (sun.shadowType !== shipped.type) sun.shadowType = shipped.type;
    still = false;
    for (const l of world) l.opaqueSortMode = 2;
    frame.update();
  };
  const apply = Object.fromEntries(
    names.map((n) => [n, new Function("r", "hide", "sun", "leavesLast", "stillShadows", "pc1", "view", "frame", variants[n])]),
  );
  window.__keepDrawing = async (name, ms) => {
    restore();
    apply[name](r, hide, sun, leavesLast, stillShadows, 5, view, frame);
    let n = 0;
    for (const end = performance.now() + ms; performance.now() < end; n += 2) {
      measure(2);
      await new Promise((done) => setTimeout(done, 0));
    }
    return n;
  };
  const table = [];
  for (const ratio of ratios) {
    r.setPixelRatio(ratio);
    const ms = Object.fromEntries(names.map((n) => [n, []])),
      sent = Object.fromEntries(names.map((n) => [n, []])),
      passes = {},
      drew = {};
    // The first round builds shaders and buffers, and is not counted.
    for (let round = 0; round <= rounds; round++)
      for (const name of round % 2 ? names : names.toReversed()) {
        restore();
        apply[name](r, hide, sun, leavesLast, stillShadows, 5, view, frame);
        measure(4);
        const cost = measure(round ? draws : 4);
        if (round) {
          ms[name].push(cost.ms);
          sent[name].push(cost.sent);
        } else drew[name] = triangles();
        const timings = app.graphicsDevice.gpuProfiler?.passTimings;
        if (timings?.size) passes[name] = [...timings].map(([pass, t]) => `${pass} ${t.toFixed(1)}`).join(", ");
        // Lets Chrome show the picture and breathe between measurements.
        await new Promise((done) => setTimeout(done, 30));
      }
    table.push({
      ratio,
      canvas: [app.graphicsDevice.width, app.graphicsDevice.height],
      ms,
      sent,
      passes,
      drew,
      tick: window.sectorProfile.tick(),
    });
  }
  return table;
}
