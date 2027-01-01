// Plays one battlefield for a long time in Chrome, battle after battle on one page, and says what piles up
// in memory: what the page and its workers hold after a forced clean-up, what the card holds, and, at the
// end, which code made the card's newest buffers and pictures. A battle of a minute shows nothing of this;
// give it half an hour. Firefox is another matter: tools/firefox-memory.mjs.
//
//   node tools/long-battle.mjs <map> [minutes, 30]     on dist/ (npm run build; unminified tells more)
//   LONG_EVERY=120      seconds of battle between two lines
//   LONG_QUERY=...      more of the page's address, such as teamSize=16&mode=ctf
//   LONG_HEAPS=3,15     minutes at which every heap is written to LONG_OUT (/tmp), to compare in Chrome's tools
//
// Nothing is drawn, so that a machine without a graphics chip keeps a player's pace. So the graphics process
// tells nothing here, and neither does the frame rate.
import { spawn } from "node:child_process";
import { createWriteStream, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { glArgs } from "./browser-gl.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"),
  [, , map = "verdun", minutes = "30"] = process.argv,
  { env } = process,
  every = Number(env.LONG_EVERY ?? 120),
  heaps = (env.LONG_HEAPS ?? "").split(",").filter(Boolean).map(Number),
  port = Number(env.LONG_PORT ?? 4188),
  debugPort = port + 1000;
const preview = spawn(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort", "--base", "/"],
  { stdio: "ignore" },
);

/** In the page, before anything else: remembers what was made on the card and by whom. */
function countCard() {
  Error.stackTraceLimit = 14;
  const gl = WebGL2RenderingContext.prototype,
    known = new WeakMap(),
    held = new Set(),
    bound = {},
    // Held weakly: what the page has forgotten goes with the browser's clean-up, as it would without this.
    gone = new FinalizationRegistry((made) => held.delete(made));
  for (const kind of ["Buffer", "Texture", "VertexArray", "Framebuffer", "Program"]) {
    const make = gl[`create${kind}`],
      remove = gl[`delete${kind}`];
    gl[`create${kind}`] = function () {
      const it = make.call(this);
      if (!it) return it;
      const made = { kind, at: performance.now(), bytes: 0, by: new Error().stack };
      known.set(it, made);
      held.add(made);
      gone.register(it, made);
      return it;
    };
    gl[`delete${kind}`] = function (it) {
      if (it) held.delete(known.get(it));
      return remove.call(this, it);
    };
  }
  const { bindBuffer, bufferData } = gl;
  gl.bindBuffer = function (target, it) {
    bound[target] = it;
    return bindBuffer.call(this, target, it);
  };
  gl.bufferData = function (target, data, ...rest) {
    const made = bound[target] && known.get(bound[target]);
    if (made) made.bytes = typeof data === "number" ? data : data.byteLength;
    return bufferData.call(this, target, data, ...rest);
  };
  const lines = (by) =>
    by
      .split("\n")
      .slice(2)
      .map((l) => l.trim().replace(/^at (\S+).*\/([^/?]+?)(-[\w-]{8})?\.js.*$/, "$1 ($2)"));
  window.__card = {
    drawNothing() {
      for (const name of [
        "drawArrays",
        "drawElements",
        "drawArraysInstanced",
        "drawElementsInstanced",
        "drawRangeElements",
        "clear",
        "clearBufferfv",
        "blitFramebuffer",
        "generateMipmap",
      ])
        gl[name] = () => {};
    },
    counts() {
      const counts = {};
      for (const { kind, bytes } of held) {
        const c = (counts[kind] ??= { n: 0, MB: 0 });
        c.n++;
        c.MB += bytes / 2 ** 20;
      }
      return counts;
    },
    newest(since) {
      const groups = new Map();
      for (const { kind, at, bytes, by } of held) {
        if (at < since) continue;
        const key = `${kind} < ${lines(by).slice(0, 9).join(" < ")}`,
          g = groups.get(key) ?? { n: 0, bytes: 0 };
        g.n++;
        g.bytes += bytes;
        groups.set(key, g);
      }
      return [...groups].sort(([, a], [, b]) => b.bytes - a.bytes || b.n - a.n).slice(0, 15);
    },
  };
}

const errors = new Set();
let browser;
try {
  for (const by = Date.now() + 60_000; ; await delay(500)) {
    if (
      await fetch(`http://127.0.0.1:${port}/`)
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    if (Date.now() > by) throw Error("the preview never answered: is there a dist/ ?");
  }
  browser = await chromium.launch({
    executablePath: env.CHROME_PATH,
    args: [...glArgs(), "--no-sandbox", "--mute-audio", `--remote-debugging-port=${debugPort}`],
  });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.on("pageerror", (e) => errors.add(e.message.slice(0, 300)));
  page.on("crash", () => errors.add("THE PAGE CRASHED"));
  await page.addInitScript(countCard);
  const chrome = await attach();
  await page.goto(`http://127.0.0.1:${port}/?map=${map}&quality=medium&autoplay=1&play=1&${env.LONG_QUERY ?? ""}`, { timeout: 180_000 });
  const state = () => page.evaluate(() => window.__matchState?.());
  const playing = async () => {
    for (const by = Date.now() + 300_000; Date.now() < by; await delay(250)) {
      const now = await state().catch(() => undefined);
      if (now?.started && now.phase === "playing" && now.tick > 0) return now;
      await page.evaluate(() => document.querySelector(".cover-go:not([hidden])")?.click()).catch(() => {});
    }
    throw Error("the battle never began");
  };
  let { tick } = await playing(),
    played = 0,
    battle = 1,
    next = 60,
    settled = 0;
  await page.evaluate(() => window.__card.drawNothing());
  while (played < Number(minutes) * 60) {
    await delay(1000);
    const now = await state();
    if (now.tick > tick) played += (now.tick - tick) / 30;
    tick = now.tick;
    if (now.phase === "ended") {
      // On to the next battle as a player goes, with this battlefield picked.
      await page.waitForFunction(() => !!document.querySelector("#primary:not([disabled])"), undefined, { timeout: 60_000 });
      await page.evaluate((map) => {
        document.querySelector(`#next-battle [data-field="${map}"]`)?.click();
        document.querySelector("#primary").click();
      }, map);
      await delay(1500);
      ({ tick } = await playing());
      battle++;
      continue;
    }
    if (played < next) continue;
    next += every;
    console.log(`${Math.round(played)} s, battle ${battle}: ${await weigh(page, chrome, now)}`);
    // What is made from here on is growth; before, it is the battlefield.
    settled ||= await page.evaluate(() => performance.now());
    while (heaps.length && played >= heaps[0] * 60) await writeHeaps(chrome, heaps.shift());
  }
  console.log("\nMade on the card since the first line, and still there:");
  for (const [by, { n, bytes }] of await page.evaluate((since) => window.__card.newest(since), settled))
    console.log(`${(bytes / 2 ** 20).toFixed(1)} MB in ${n}: ${by}`);
  console.log(`\nErrors: ${[...errors].join(" | ") || "none"}`);
  if (errors.size) process.exitCode = 1;
} finally {
  await browser?.close();
  preview.kill();
}

/** Chrome's own channel to the page and every worker it starts. */
async function attach() {
  const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${debugPort}/json/version`)).json(),
    socket = new WebSocket(webSocketDebuggerUrl),
    waiting = new Map(),
    targets = new Map(),
    files = new Map();
  let id = 0;
  const send = (method, params = {}, sessionId) =>
    new Promise((done, failed) => {
      waiting.set(++id, { done, failed });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  const follow = (session) =>
    send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, session).catch(() => {});
  socket.onmessage = ({ data }) => {
    const { id, method, params, sessionId, result, error } = JSON.parse(data);
    if (id) {
      const { done, failed } = waiting.get(id);
      waiting.delete(id);
      return error ? failed(Error(error.message)) : done(result);
    }
    if (method === "HeapProfiler.addHeapSnapshotChunk") files.get(sessionId)?.write(params.chunk);
    if (method === "Target.attachedToTarget") {
      const { type, url } = params.targetInfo;
      targets.set(params.sessionId, type === "page" ? "page" : url.split("/").pop().split(/[.-]/)[0]);
      void follow(params.sessionId);
    }
    if (method === "Target.detachedFromTarget") targets.delete(params.sessionId);
  };
  await new Promise((open) => (socket.onopen = open));
  await follow();
  return { send, targets, files };
}

async function weigh(page, { send, targets }, { vram = 0 }) {
  const parts = [];
  for (const [session, name] of targets) {
    // A worker may end in between.
    const used = await send("HeapProfiler.collectGarbage", {}, session)
      .then(() => send("Runtime.getHeapUsage", {}, session))
      .catch(() => undefined);
    if (used) parts.push(`${name} ${mb(used.usedSize)} + ${mb(used.backingStorageSize ?? 0)}`);
  }
  const card = await page.evaluate(() => window.__card.counts()),
    own = await privateMemory(page);
  return [
    `heap + arrays, MB: ${parts.join(", ")}`,
    own && `the page's process ${own} MB`,
    `on the card ${mb(vram)} MB`,
    Object.entries(card)
      .map(([kind, { n, MB }]) => `${n} ${kind}${MB ? ` (${MB.toFixed(0)} MB)` : ""}`)
      .join(", "),
  ]
    .filter(Boolean)
    .join("; ");
}
function mb(bytes) {
  return Math.round(bytes / 2 ** 20);
}
/** What the largest page's process has to itself. Only Linux says. */
async function privateMemory(page) {
  const { processInfo } = await (await page.context().browser().newBrowserCDPSession()).send("SystemInfo.getProcessInfo");
  let most = 0;
  for (const { id, type } of processInfo) {
    if (type !== "renderer") continue;
    try {
      const said = readFileSync(`/proc/${id}/smaps_rollup`, "utf8");
      most = Math.max(
        most,
        [...said.matchAll(/^(?:Private_\w+|SwapPss):\s+(\d+)/gm)].reduce((sum, [, kb]) => sum + Number(kb), 0),
      );
    } catch {
      // Another system, or a process that has just ended.
    }
  }
  return Math.round(most / 1024);
}
async function writeHeaps({ send, targets, files }, minute) {
  for (const [session, name] of targets) {
    const path = join(env.LONG_OUT ?? "/tmp", `${map}-${minute}-${name}.heapsnapshot`),
      file = createWriteStream(path);
    files.set(session, file);
    await send("HeapProfiler.takeHeapSnapshot", { reportProgress: false }, session).catch(() => {});
    await new Promise((done) => file.end(done));
    files.delete(session);
    console.log(`  ${path}`);
  }
}
