#!/usr/bin/env node
// How long a player waits: from opening a battle's link to the start button,
// and from the click to the first tick, with every freeze on the way.
//
//   npm run profile:load -- --map spring-offensive,verdun
//
// Each map opens in a browser that has never seen the game, then once more as
// a second visit. The report says where the time went, stage by stage, and
// which functions took it. On the GPU runner: a manual
// run of "GPU profile" with maps "load,<maps>".
//
//   --map a,b         maps to open (default spring-offensive); "read-spring-offensive"
//                     has the visitor pick that map, read the website for 12 s and
//                     press its Play button, and times from that click; "quick-spring-offensive"
//                     presses it after 2.5 s, "read6-spring-offensive" after 6. "slow-" before any of these, or before a map, puts
//                     the visitor on a 10 Mbit/s connection
//   --headless        software drawing: the page's own work only
//   --headless-gpu    no window, on the graphics card (a cloud GPU, or a GitHub Mac's)
//   --no-build        keep dist-load/ as it is
//   --visits 2        1 leaves out the second visit
//   --query "a=1&b"   extra page options
//   --top 45          functions listed
//   --no-cpu          no sampling: the times alone
import { execFileSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { platform, tmpdir } from "node:os";
import { gzipSync } from "node:zlib";
import { extname, join, resolve, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { listed as nameAt, programsOf } from "../src/program-list.ts";
import { chipOf, fitted } from "../src/program-fit.ts";
import { CDP } from "./cdp.mjs";
import { programWatcher } from "./program-watcher.mjs";

const args = process.argv.slice(2),
  flag = (name) => args.includes(name),
  option = (name, otherwise) => (args.includes(name) ? args[args.indexOf(name) + 1] : otherwise);
const root = resolve(import.meta.dirname, ".."),
  dist = join(root, "dist-load"),
  sitePath = "/sector-control/";
const maps = option("--map", "spring-offensive").split(","),
  visits = Number(option("--visits", "2")),
  top = Number(option("--top", "45"));
const say = (...a) => console.log(...a);

if (!flag("--no-build"))
  execFileSync(
    process.execPath,
    [join(root, "node_modules/vite/bin/vite.js"), "build", "--base", sitePath, "--outDir", dist, "--minify", "false", "--logLevel", "warn"],
    { cwd: root, stdio: "inherit", env: { ...process.env, BUNDLE_BUDGET: "off" } },
  );
if (!existsSync(join(dist, "index.html"))) throw Error("No dist-load/: run without --no-build");

const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".glb": "model/gltf-binary",
  ".json": "application/json",
};
// A slow visitor's connection: everything he fetches shares it, packed as the live site sends it.
const slowBytes = 10e6 / 8,
  slowLagMs = 40,
  packed = new Map();
let connected = Infinity,
  lineFree = 0;
async function sendSlowly(response, body) {
  await delay(slowLagMs);
  for (let at = 0; at < body.length; at += 16384) {
    const part = body.subarray(at, at + 16384),
      now = performance.now();
    lineFree = Math.max(lineFree, now) + (part.length / connected) * 1000;
    if (lineFree > now + 1) await delay(lineFree - now);
    if (response.destroyed) return;
    response.write(part);
  }
  response.end();
}
/** Packed before the visitor comes: he needs the processor. */
async function pack(file) {
  if (!packed.has(file)) packed.set(file, gzipSync(await readFile(file)));
  return packed.get(file);
}
const packable = /\.(js|css|html|json|svg|wasm)$/;
const server = createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname).slice(sitePath.length),
      file = resolve(dist, !path || path.endsWith("/") ? path + "index.html" : path);
    if (!file.startsWith(dist + sep)) throw Error();
    const slow = connected < Infinity,
      zipped = slow && packable.test(file),
      body = await (zipped ? pack(file) : readFile(file));
    // Kept by the browser as the live site's named-by-content files are.
    response.writeHead(200, {
      "Content-Type": mime[extname(file)] ?? "application/octet-stream",
      "Cache-Control": path.startsWith("assets/") ? "public, max-age=31536000, immutable" : "no-cache",
      ...(zipped ? { "Content-Encoding": "gzip" } : {}),
    });
    if (slow) await sendSlowly(response, body);
    else response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}${sitePath}`;

const graphics = flag("--headless")
  ? ["--headless=new", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  : flag("--headless-gpu")
    ? [
        "--headless=new",
        ...(platform() === "darwin" ? ["--use-angle=metal"] : ["--use-angle=vulkan", "--enable-features=Vulkan"]),
        "--ignore-gpu-blocklist",
        "--enable-gpu-rasterization",
      ]
    : ["--ignore-gpu-blocklist"];
const chromePath =
  process.env.CHROME_PATH ??
  (platform() === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome");

// Runs in the page before its own code: when the button came, what froze.
const watcher = `(() => {
  const w = (window.__load = { long: [], from: 0, ready: 0, clicked: 0, moving: 0 });
  // A battle built behind the website (src/ahead.ts) is a frame with a clock of its own; Play is pressed outside it.
  if (parent !== window) Object.defineProperty(w, "from", { enumerable: true, get: () =>
    parent.__load?.from ? parent.__load.from + parent.performance.timeOrigin - performance.timeOrigin : 0 });
  // The page the player is in: the frame, once it is shown.
  window.__shown = () => { const f = document.querySelector("iframe.battle-ahead:not([inert])"); return f ? f.contentWindow : window; };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) w.long.push([e.startTime, e.duration]); }).observe({ type: "longtask", buffered: true });
  // Where to press a button; notes when it is.
  window.__middleOf = (button, noted) => {
    const go = window.__shown().document.querySelector(button), r = go.getBoundingClientRect();
    go.addEventListener("pointerdown", () => { const own = window.__shown(); own.__load[noted] = own.performance.now(); });
    return JSON.stringify([r.x + r.width / 2, r.y + r.height / 2]);
  };
  const look = () => {
    const now = performance.now(), go = document.querySelector(".cover-go");
    if (!w.ready && go && !go.hidden) w.ready = now;
    // Built and waiting before Play was pressed: that press was the click.
    if (w.from && w.ready && w.ready < w.from) w.ready = w.clicked = w.from;
    // The battle takes the mouse from the website's click where it can, and then waits for no other.
    if (w.from && !w.ready && window.__matchState?.()?.tick > 0) w.ready = w.clicked = Math.max(w.from, performance.getEntriesByName("load:ready")[0]?.startTime ?? now);
    if (w.clicked && !w.moving) { if (window.__matchState?.()?.tick > 0) w.moving = now; }
    setTimeout(look, 4);
  };
  look();
})()`;

/** Self and total milliseconds by function between two times of the page's clock. */
function busiest(profile, from, to) {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n])),
    parent = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const label = ({ functionName, url, lineNumber }) =>
    `${functionName || "(anonymous)"} ${url
      .split("/")
      .pop()
      .replace(/-[\w-]{8}\.js$/, "")}:${lineNumber + 1}`;
  const self = new Map(),
    total = new Map();
  let t = 0,
    idle = 0;
  profile.samples.forEach((id, i) => {
    const ms = profile.timeDeltas[i + 1] / 1000 || 0;
    t += profile.timeDeltas[i] / 1000;
    if (t < from || t > to || ms <= 0) return;
    const frame = nodes.get(id).callFrame;
    if (frame.functionName === "(idle)") return void (idle += ms);
    self.set(label(frame), (self.get(label(frame)) ?? 0) + ms);
    const seen = new Set();
    for (let at = id; at !== undefined; at = parent.get(at)) {
      const name = label(nodes.get(at).callFrame);
      if (!nodes.get(at).callFrame.url || seen.has(name)) continue;
      seen.add(name);
      total.set(name, (total.get(name) ?? 0) + ms);
    }
  });
  const list = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, top);
  return { idle, self: list(self), total: list(total) };
}

const seconds = (ms) => (ms / 1000).toFixed(2);
const list = JSON.parse(await readFile(join(root, "src/program-list.json"), "utf8")),
  nameOf = (map, { vertex, fragment, attributes }) => JSON.stringify([map, vertex, fragment, attributes]),
  // As the website has them made for the chip this browser draws with.
  listedFor = (chip) =>
    new Set(Object.keys(list.maps).flatMap((map) => programsOf(list, map).map((program) => nameOf(map, fitted(program, chip)))));
const knownLines = new Set(list.lines);
/** The lines and attributes of a program that the nearest one on the list has not, and the other way round. */
function apartFrom(program, map, chip) {
  const linesOf = ({ vertex, fragment, attributes }) => [
    ...vertex.split("\n").map((line) => `v ${line}`),
    ...fragment.split("\n").map((line) => `f ${line}`),
    `attributes ${JSON.stringify(attributes)}`,
  ];
  const mine = linesOf(program);
  const gaps = ["high", "low"]
    .flatMap((quality) => programsOf(list, nameAt(map, quality)))
    .map((known) => {
      const theirs = linesOf(fitted(known, chip));
      return [
        ...mine.filter((line) => !theirs.includes(line)).map((line) => `+${line}`),
        ...theirs.filter((line) => !mine.includes(line)).map((line) => `-${line}`),
      ];
    })
    .sort((a, b) => a.length - b.length);
  return gaps[0].slice(0, 12).join(" | ") || "the same lines in another order or number";
}
const results = [];
for (const entry of maps) {
  const [, slowly, way, map] = /^(slow-)?(read-|quick-|read\d+-)?(.+)$/.exec(entry),
    reads = !!way,
    readingMs = way === "quick-" ? 2500 : 1000 * (parseInt(way?.slice(4) ?? "") || 12);
  connected = slowly ? slowBytes : Infinity;
  if (slowly) for (const name of await readdir(join(dist, "assets"))) if (packable.test(name)) await pack(join(dist, "assets", name));
  const profileDir = await mkdtemp(join(tmpdir(), "load-profile-"));
  const chrome = spawn(
    chromePath,
    [
      `--user-data-dir=${profileDir}`,
      "--remote-debugging-port=0",
      // The page tells an automated browser which tick it is at (__matchState).
      "--enable-automation",
      "--no-first-run",
      "--disable-extensions",
      "--disable-component-update",
      "--mute-audio",
      "--window-size=1600,900",
      ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []),
      ...graphics,
      "about:blank",
    ],
    {
      stdio: "ignore",
      // NVIDIA's driver keeps the shaders it made for every program on the machine: a newcomer has none of them,
      // so each visitor gets a store of his own, which his second visit finds again.
      env: { ...process.env, __GL_SHADER_DISK_CACHE: "1", __GL_SHADER_DISK_CACHE_PATH: profileDir },
    },
  );
  try {
    let port;
    for (let i = 0; i < 300 && !port; i++) {
      port = await readFile(join(profileDir, "DevToolsActivePort"), "utf8").then(
        (t) => t.split("\n")[0],
        () => undefined,
      );
      if (!port) await delay(100);
    }
    const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"),
      socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((done) => socket.addEventListener("open", done, { once: true }));
    const page = new CDP(socket);
    const slow = new Map();
    page.on("Runtime.consoleAPICalled", ({ type, args: said }) => {
      const text = said.map((a) => a.value ?? a.description).join(" "),
        step = /^Slow battlefield step: (.*) (\d+) ms$/.exec(text);
      if (step) slow.set(step[1], Math.max(slow.get(step[1]) ?? 0, Number(step[2])));
      else if (type === "error" || type === "warning") say(`  [page] ${text.slice(0, 300)}`);
    });
    page.on("Runtime.exceptionThrown", (p) => say(`  [page] ${p.exceptionDetails.exception?.description ?? p.exceptionDetails.text}`));
    for (const domain of ["Runtime", "Page", "Profiler"]) await page.send(`${domain}.enable`);
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `${watcher};${programWatcher}` });
    await page.send("Profiler.setSamplingInterval", { interval: 1000 });
    if (reads) {
      // The website writes the battle's address itself: the options go in there.
      if (option("--query"))
        await page.send("Page.addScriptToEvaluateOnNewDocument", {
          source: `{ const push = history.pushState; history.pushState = function (state, title, url) {
            return push.call(this, state, title, String(url).includes("play=") ? url + ${JSON.stringify("&" + option("--query"))} : url); }; }`,
        });
      // Work done ahead must not make the website itself stutter.
      await page.send("Page.addScriptToEvaluateOnNewDocument", {
        source: `{ const late = (window.__late = []); let last = 0; const frame = (now) => {
          if (last && now - last > 50) late.push([Math.round(now - last), Math.round(last)]); last = now; requestAnimationFrame(frame); }; requestAnimationFrame(frame); }`,
      });
      await page.send("Page.navigate", { url: `${base}?map=${map}${option("--query") ? `&${option("--query")}` : ""}` });
      // A reader moves the mouse now and then.
      for (const end = Date.now() + readingMs; Date.now() < end; await delay(Math.min(250, Math.max(0, end - Date.now()))))
        await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 300 + (Date.now() % 200), y: 300 });
      const late = await page.evaluate("window.__late");
      // Late frames come of the page's own long jobs, or of a browser that is busy elsewhere: which, says this.
      const jobs = await page.evaluate("window.__load.long.map(([at, ms]) => [Math.round(at), Math.round(ms)])");
      say(
        `\n${entry}: jobs over 50 ms on the page before Play: ${jobs.map(([at, ms]) => `${ms} at ${(at / 1000).toFixed(1)}`).join(", ") || "none"}`,
      );
      say(
        `\n${entry}: website frames over 50 ms before Play: ${late.map(([ms, at]) => `${ms} ms at ${(at / 1000).toFixed(1)}`).join(", ") || "none"}`,
      );
    }
    for (let visit = 1; visit <= (reads ? 1 : visits); visit++) {
      slow.clear();
      // The first visit times the browser too: nothing of the game's is kept yet.
      if (!reads) {
        await page.send("Page.navigate", { url: "about:blank" });
        await delay(500);
      }
      const until = async (expression, ms) => {
        for (const end = Date.now() + ms; Date.now() < end; await delay(50)) if (await page.evaluate(expression).catch(() => false)) return;
        throw Error(`${map}: never saw ${expression}`);
      };
      if (!flag("--no-cpu")) await page.send("Profiler.start");
      // A real click, as a person's: the battle takes the mouse from it.
      const press = async (find) => {
        const at = JSON.parse(await page.evaluate(find));
        for (const type of ["mousePressed", "mouseReleased"])
          await page.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
      };
      if (reads) await press("window.__middleOf('.nav-play', 'from')");
      else {
        const query = new URLSearchParams(`map=${map}&play=1&loadTrace&${option("--query", "")}`);
        await page.send("Page.navigate", { url: `${base}?${query}` });
      }
      await until("window.__shown().__load?.ready", 400_000);
      if (!(await page.evaluate("window.__shown().__load.clicked"))) await press("window.__middleOf('.cover-go', 'clicked')");
      // Without the mouse the browser may leave the battle standing: how long it took to get there still counts.
      await until("window.__shown().__load.moving", platform() === "darwin" ? 15_000 : 120_000).catch((error) => {
        if (platform() !== "darwin") throw error;
        say(`\n${entry}: the battle did not begin to move`);
      });
      await delay(flag("--headless") ? 500 : 5000);
      const { profile } = flag("--no-cpu") ? {} : await page.send("Profiler.stop", {}, 300_000);
      const load = await page.evaluate(
        "(({ __load, performance }) => ({...__load,origin:performance.timeOrigin,now:performance.now(),marks:performance.getEntriesByType('mark').filter(m=>m.name.startsWith('load:')).map(m=>[m.name.slice(5),m.startTime])}))(window.__shown())",
      );
      const { from: began } = load,
        since = (at) => seconds(at - began);
      const freezes = load.long.filter(([at, ms]) => ms > 100 && at + ms > began),
        before = freezes.filter(([at]) => at < load.clicked),
        after = freezes.filter(([at]) => at >= load.clicked - 5);
      const result = {
        map: entry,
        visit,
        ready: load.ready - began,
        moving: load.moving - load.clicked,
        freezes: before.length,
        worst: Math.max(0, ...before.map(([, ms]) => ms)),
        freezesAfter: after.length,
        worstAfter: Math.max(0, ...after.map(([, ms]) => ms)),
      };
      results.push(result);
      say(`\n## ${entry}, visit ${visit}: button after ${seconds(result.ready)} s, moving ${seconds(result.moving)} s after the click`);
      let last = began;
      say(
        `Stages: ${[...load.marks, ["moving", load.moving]]
          .sort((a, b) => a[1] - b[1])
          .map(([name, at]) => `${name} ${since(at)} (+${seconds(at - last + 0 * (last = at))})`)
          .join(", ")}`,
      );
      say(`Freezes over 0.1 s: ${freezes.map(([at, ms]) => `${Math.round(ms)} ms at ${since(at)}`).join(", ") || "none"}`);
      if (slow.size)
        say(
          `Slowest steps: ${[...slow]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 12)
            .map(([stage, ms]) => `${stage} ${ms}`)
            .join(", ")}`,
        );
      const asked = JSON.parse(await page.evaluate("JSON.stringify(window.__shown().__programs)")),
        chip = await page.evaluate(`(${chipOf})(document.createElement("canvas").getContext("webgl2"), navigator.userAgent)`),
        listed = listedFor(chip),
        // At whichever graphics level the page turned out to be.
        fresh = Math.min(
          ...["high", "low"].map((quality) => asked.filter((program) => !listed.has(nameOf(nameAt(map, quality), program))).length),
        );
      say(`Programs: ${asked.length}, ${fresh} of them not in src/program-list.json (npm run programs)`);
      const strange = new Set(
        asked.flatMap(({ vertex, fragment }) => `${vertex}\n${fragment}`.split("\n")).filter((line) => !knownLines.has(line)),
      );
      if (strange.size) say(`  Lines it lacks: ${[...strange].slice(0, 8).join(" | ")}`);
      const stray = asked.find((program) => !["high", "low"].some((quality) => listed.has(nameOf(nameAt(map, quality), program))));
      if (stray) {
        say(`  The chip: ${JSON.stringify(chip)}. The first of them, against the nearest on the list: ${apartFrom(stray, map, chip)}`);
      }
      if (!profile) continue;
      if (option("--out")) await writeFile(`${option("--out")}-${entry}-${visit}.cpuprofile`, JSON.stringify(profile));
      // The profile's clock is not the page's: both ended together, near enough.
      const length = (profile.endTime - profile.startTime) / 1000,
        shift = length - load.now;
      const spans = [
        ["Until the button", began, load.ready],
        ["Click to moving", load.clicked, load.moving],
      ];
      // What the longest freezes were busy with, and every one after the click.
      const worst = new Set([...before.toSorted((a, b) => b[1] - a[1]).slice(0, 6), ...after]);
      for (const [at, ms] of [...worst].sort((a, b) => a[0] - b[0])) {
        const { self, total } = busiest(profile, at + shift, at + ms + shift),
          names = (list, least) => list.filter(([, spent]) => spent > ms * least).map(([name, spent]) => `${name} ${spent.toFixed(0)}`);
        say(`  ${ms.toFixed(0)} ms at ${since(at)}: ${names(total, 0.15).slice(0, 22).join(", ")} | self: ${names(self, 0.06).join(", ")}`);
      }
      if (visit > 1) continue;
      for (const [name, from, to] of spans) {
        const { idle, self, total } = busiest(profile, from + shift, to + shift);
        say(`\n${name}: ${seconds(to - from)} s, ${seconds(idle)} s of it idle\n  total ms | self ms`);
        for (let i = 0; i < top; i++) {
          const cell = (row) => (row ? `${row[1].toFixed(0).padStart(6)} ${row[0]}` : "");
          say(`${cell(total[i]).slice(0, 78).padEnd(80)}${cell(self[i])}`);
        }
      }
    }
    page.close();
  } catch (error) {
    say(`${map}: ${error.message}`);
    process.exitCode = 1;
  } finally {
    chrome.kill();
    await delay(500);
    await rm(profileDir, { recursive: true, force: true }).catch(() => {});
  }
}
server.close();
say(
  "\n| Map | Visit | Button, s | Click to moving, s | Freezes over 0.1 s before / after | Longest before / after, ms |\n| --- | --- | --- | --- | --- | --- |",
);
for (const r of results)
  say(
    `| ${r.map} | ${r.visit} | ${seconds(r.ready)} | ${seconds(r.moving)} | ${r.freezes} / ${r.freezesAfter} | ${Math.round(r.worst)} / ${Math.round(r.worstAfter)} |`,
  );
