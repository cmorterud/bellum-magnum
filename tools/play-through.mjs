// Plays battles from Deploy to the final whistle in a real browser, the
// player's soldier led by the game's own bot, and says what went wrong: script
// errors, a clock that stops, a battle that never ends, a worker that gives
// out, memory that grows from one battle to the next. The playable check
// before a deploy fights only the first five seconds of one battle; this one
// plays every battlefield, mode and mission, nightly (play-through.yml).
//
//   node tools/play-through.mjs [outDir]          on a build (npm run build)
//   PLAY_BATTLES=sawmill:default,zeppelin         default: all of them (tools/play-list.mjs)
//   PLAY_BROWSER=chrome|safari|firefox|chromium   BROWSER_GPU=1 on a Mac
//   PLAY_SECONDS=60 PLAY_ROUNDS=3                 every battle this long, this often
//   PLAY_QUALITY=high
//
// It needs a graphics chip: a battle keeps real time only where frames do.
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { glArgs } from "./browser-gl.mjs";
import { engineOf, launchBrowser } from "./browser-launch.mjs";
import { closeBrowser, watchForFreeze } from "./frozen-page.mjs";
import { everyBattle, nameOf, pick } from "./play-list.mjs";
import { growth, summary } from "./play-through-report.mjs";

const outDir = process.argv[2] ?? "playtest-artifacts/play-through";
const port = Number(process.env.PLAY_PORT ?? 4181);
const browserName = process.env.PLAY_BROWSER ?? "chromium";
const chromiumLike = engineOf(browserName) === "chromium";
const quality = process.env.PLAY_QUALITY ?? "high";
const battles = pick(await everyBattle(), process.env.PLAY_BATTLES).map((b) => ({
  ...b,
  seconds: Number(process.env.PLAY_SECONDS) || b.seconds,
  rounds: Number(process.env.PLAY_ROUNDS) || b.rounds,
}));
// A clock standing still this long is a freeze, whatever the machine.
const stuckMs = 45_000;
const loadLimitMs = 180_000;
// How many times slower than real time a battle may run here before it is given up as unfinished.
const patience = Number(process.env.PLAY_PATIENCE ?? 2.5);

const preview = spawn(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort", "--base", "/"],
  { stdio: "ignore" },
);
const origin = `http://127.0.0.1:${port}/`;
for (let tries = 0; ; tries++) {
  if (
    await fetch(origin)
      .then((r) => r.ok)
      .catch(() => false)
  )
    break;
  if (tries > 120) throw Error("The production preview never answered");
  await delay(500);
}

/** In the page: the longest gaps between frames, once a battle is on. */
const watchFrames = `(() => {
  let last = performance.now();
  const seen = (window.__frameGaps = { frames: 0, over50: 0, over100: 0, over250: 0, worst: 0, since: last });
  const tick = (now) => {
    const gap = now - last;
    last = now;
    seen.frames++;
    if (gap > 50) seen.over50++;
    if (gap > 100) seen.over100++;
    if (gap > 250) seen.over250++;
    if (gap > seen.worst) seen.worst = Math.round(gap);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})()`;

async function play(battle) {
  const label = nameOf(battle);
  const problems = [];
  const log = [];
  const rounds = [];
  const browser = await launchBrowser(browserName, {
    headless: process.env.PLAY_HEADED !== "1",
    args: chromiumLike ? [...glArgs(), "--mute-audio", "--autoplay-policy=no-user-gesture-required"] : [],
  });
  let page;
  try {
    page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const cdp = chromiumLike ? await page.context().newCDPSession(page) : undefined;
    if (chromiumLike) await watchForFreeze(page);
    page.on("pageerror", (e) => problems.push(`page error: ${e.stack?.slice(0, 1200) ?? e.message}`));
    page.on("crash", () => problems.push("the page crashed"));
    page.on("console", (m) => {
      const text = m.text().slice(0, 1200);
      log.push(`${m.type()}: ${text}`);
      if (m.type() === "error" && !/GL Driver|WebGL|favicon|Failed to load resource/i.test(text)) problems.push(`console: ${text}`);
    });
    /** Megabytes held once the rubbish is collected: the page's own objects, and the graphics card's textures and meshes. */
    const memory = async () => {
      const vram = Math.round((await page.evaluate(() => window.__matchState?.().vram ?? 0)) / 1048576);
      if (!cdp) return { vram };
      await cdp.send("HeapProfiler.collectGarbage");
      const { usedSize, backingStorageSize = 0 } = await cdp.send("Runtime.getHeapUsage");
      return { vram, heap: Math.round(usedSize / 1048576), buffers: Math.round(backingStorageSize / 1048576) };
    };
    const search = new URLSearchParams({ map: battle.map, quality, autoplay: "1", play: "1", duration: String(battle.seconds) });
    if (battle.mode !== "default") search.set("mode", battle.mode);
    const opened = Date.now();
    await page.goto(`${origin}?${search}`, { timeout: loadLimitMs });
    const state = () => page.evaluate(() => window.__matchState?.());
    // Pictures are for someone to look over. Chrome on GitHub's Macs now and then can't take one of a battle that
    // plays on ("Unable to capture screenshot", 2026-12-29); a page that has really stopped fails the clock's check.
    const shoot = (file) =>
      page
        .screenshot({ type: "jpeg", quality: 70, path: join(outDir, file) })
        .catch((error) => console.log(`     no picture ${file}: ${error.message.split("\n")[0]}`));
    for (let round = 1; round <= battle.rounds; round++) {
      const from = round === 1 ? opened : Date.now();
      // The next round starts where a player starts it: on the closing page, with this battlefield picked.
      if (round > 1) {
        const here = await page.$(`#next-battle [data-field="${battle.map}"]`);
        await here?.click();
        await page.click("#primary");
      }
      let now;
      while (!(now = await state().catch(() => undefined))?.started || now.phase !== "playing" || now.tick < 1) {
        if (Date.now() - from > loadLimitMs) throw Error(`round ${round} never started: ${JSON.stringify(now)}`);
        // The loading screen's one button, up once the battlefield is ready.
        if (round === 1)
          await page
            .evaluate(() =>
              [...document.querySelectorAll(".loading-cover button")]
                .find((b) => !b.disabled && /start battle/i.test(b.textContent))
                ?.click(),
            )
            .catch(() => {});
        await delay(100);
      }
      const result = { round, loadSeconds: (Date.now() - from) / 1000, start: await memory() };
      rounds.push(result);
      await page.evaluate(watchFrames);
      const began = Date.now();
      // The battle's own clock: an attack adds up its phases, so Ypres can last over 20 minutes, and capture
      // the flag may add two at the end.
      const limit = () => (now.duration / 30) * 1000 * patience + 60_000;
      let moved = Date.now();
      let tick = now.tick;
      let shots = 0;
      while (now.phase !== "ended") {
        await delay(1000);
        now = await state();
        if (!now?.started) throw Error(`the page left the battle for ${page.url()}`);
        if (now.tick !== tick) [tick, moved] = [now.tick, Date.now()];
        // The end screen pauses the battle.
        if (now.phase === "ended") break;
        if (now.paused) problems.push(`paused by itself at tick ${now.tick}`);
        if (now.paused || Date.now() - moved > stuckMs) {
          if (!now.paused) problems.push(`the clock stopped at tick ${now.tick}`);
          break;
        }
        if (Date.now() - began > limit()) {
          problems.push(`round ${round} had not ended after ${Math.round((Date.now() - began) / 1000)} s (tick ${now.tick})`);
          break;
        }
        // A picture a minute, for someone to look over.
        if (Date.now() - began > shots * 60_000) {
          shots++;
          await shoot(`${label.replace(":", "-")}-${round}-${shots}.jpg`);
        }
      }
      const took = (Date.now() - began) / 1000;
      Object.assign(result, {
        tick: now.tick,
        seconds: Math.round(took),
        // Under 1: the battle ran slower than real time here.
        pace: Number((now.tick / 30 / took).toFixed(2)),
        frames: await page.evaluate(() => {
          const { since, ...seen } = window.__frameGaps;
          return { fps: Math.round(seen.frames / ((performance.now() - since) / 1000)), ...seen };
        }),
        worker: now.worker,
      });
      if (now.workerGaveOut) problems.push("the simulation worker gave out");
      // Every battle here has a worker to run in; on the page it costs the frames.
      else if (!now.worker) problems.push("the battle ran on the page, not in its worker");
      if (now.phase !== "ended") break;
      await page.waitForSelector("#primary:not([disabled])", { timeout: 60_000 });
      await shoot(`${label.replace(":", "-")}-${round}-end.jpg`);
      result.end = await memory();
    }
  } catch (error) {
    problems.push(`check failed: ${error instanceof Error ? error.message.split("\n")[0] : error}`);
    await page?.screenshot({ path: join(outDir, `${label.replace(":", "-")}-failed.png`) }).catch(() => {});
  } finally {
    await closeBrowser(browser);
  }
  problems.push(...growth(rounds));
  return { label, browser: browserName, problems: [...new Set(problems)], rounds, log: log.slice(-40) };
}

await mkdir(outDir, { recursive: true });
const results = [];
try {
  for (const battle of battles) {
    const result = await play(battle);
    results.push(result);
    console.log(`${result.problems.length ? "FAIL" : "ok  "} ${result.label} ${JSON.stringify(result.rounds)}`);
    for (const problem of result.problems) console.log(`     ${problem}`);
    await writeFile(join(outDir, "play-through.json"), JSON.stringify(results, null, 2));
  }
} finally {
  preview.kill();
}
const table = summary(results);
await writeFile(join(outDir, "summary.md"), table);
console.log(table);
if (results.some((r) => r.problems.length)) process.exit(1);
