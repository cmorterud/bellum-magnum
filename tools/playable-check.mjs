// Playable check: the gate before anything deploys. It opens the production
// build (dist/) the way a player does, in each browser engine we ship to (Chrome, Firefox, WebKit):
// the home page, Deploy, the loading screen (and its one button, if the browser
// didn't hand over the mouse at the click), a key to skip the intro, and then
// the battle must actually run: the clock past the whistle and still
// ticking, with no script errors. It plays the default path, so a solo
// battle on a battlefield the simulation worker runs must run in that worker.
//
// Born of 2026-12-19: the worker default froze every solo battle in Safari at
// the "3" of the countdown, and nothing before the deploy played a match the
// way a player does (the renders and the live check use review modes that
// keep the simulation on the page).
//
//   node tools/playable-check.mjs [outDir]
//   PLAYABLE_BROWSERS=chromium,firefox,webkit PLAYABLE_MAPS=sawmill,trenches
//   PLAYABLE_BROWSERS=chrome,msedge,firefox (Windows) or safari,webkit (macOS)
//   CHROME_PATH=/usr/bin/google-chrome uses that Chrome for chromium.
//   PLAYABLE_AHEAD=1 presses Play once the battle is built behind the website (src/site/battle-ahead.ts).
//   BROWSER_GPU=1 draws Chrome's battle on a Mac's graphics chip.
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { glArgs } from "./browser-gl.mjs";
import { engineOf, launchBrowser } from "./browser-launch.mjs";

const outDir = process.argv[2] ?? "playtest-artifacts/playable";
const base = process.env.PAGES_BASE_PATH ?? "/";
const port = Number(process.env.PLAYABLE_PORT ?? 4180);
const browsers = (process.env.PLAYABLE_BROWSERS ?? "chromium").split(",").filter(Boolean);
// PLAYABLE_SLOW_IS_FINE=1: a battle still running when time is up passes with a
// warning. Windows' runners draw a frame every few seconds, so there only a
// battle that stops says anything about the game.
const slowIsFine = process.env.PLAYABLE_SLOW_IS_FINE === "1";
const ahead = process.env.PLAYABLE_AHEAD === "1";
const maps = (process.env.PLAYABLE_MAPS ?? "sawmill").split(",").filter(Boolean);
// Seconds of battle that must pass after the whistle.
const playSeconds = 5;
// How long the battle may take to get there, as patience with the machine, not
// a speed test: a battle that stops still fails. Firefox on a GPU-less Linux
// runner takes about 4 s a frame, spent on triangles in Mesa's one drawing
// thread, and needed 465 to 493 s of an earlier 480 s limit.
const battleLimitMs = 720_000;
const loadLimitMs = 150_000;
// The window once the battle is up. The check reads the battle's clock, not its
// picture, and a quarter of the pixels took a frame from 1.03 s to 0.6 s in
// Chrome's software renderer. It does little for Firefox.
const battleWindow = { width: 320, height: 200 };

const preview = spawn(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort", "--base", base],
  { stdio: ["ignore", "pipe", "pipe"] },
);
let previewLog = "";
for (const stream of [preview.stdout, preview.stderr]) stream.on("data", (chunk) => (previewLog = (previewLog + chunk).slice(-4000)));

async function waitForPreview(url) {
  const until = Date.now() + 60_000;
  while (Date.now() < until) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not up yet */
    }
    await delay(500);
  }
  throw Error(`The production preview never answered at ${url}\n${previewLog}`);
}

async function play(engineName, mapId) {
  const chromiumLike = engineOf(engineName) === "chromium";
  const browser = await launchBrowser(engineName, {
    // PLAYABLE_HEADED=1 under xvfb-run: headless Firefox on Linux has no WebGL at all.
    headless: process.env.PLAYABLE_HEADED !== "1",
    // Runners have no GPU. SwiftShader: on Windows, Chrome and Edge's own fallback drew about a frame a second.
    args: chromiumLike ? [...glArgs(), "--mute-audio"] : [],
    // Headless Firefox on a GPU-less runner refuses WebGL 2 unless told the software one is fine.
    ...(engineName === "firefox"
      ? {
          firefoxUserPrefs: {
            "webgl.force-enabled": true,
            "webgl.disabled": false,
            "webgl.enable-webgl2": true,
            "media.autoplay.default": 0,
          },
        }
      : {}),
  });
  const label = `${engineName} · ${mapId}`;
  const errors = [];
  const log = [];
  let page;
  try {
    page = await browser.newPage({ viewport: { width: 640, height: 400 } });
    page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
    // PLAYABLE_CPU_SLOWDOWN=4: a slow machine, to reproduce a CI runner's timing locally (Chrome only).
    if (chromiumLike && Number(process.env.PLAYABLE_CPU_SLOWDOWN) > 1)
      await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", {
        rate: Number(process.env.PLAYABLE_CPU_SLOWDOWN),
      });
    page.on("console", async (m) => {
      // An Error passed to console.error prints as JSHandle@object: read its stack.
      let text = m.text();
      if (m.type() === "error" && /JSHandle@/.test(text))
        text = (
          await Promise.all(
            m.args().map((a) => a.evaluate((v) => (v instanceof Error ? `${v.message}\n${v.stack}` : String(v))).catch(() => "?")),
          )
        ).join(" ");
      log.push(`${m.type()}: ${text.slice(0, m.type() === "error" ? 1200 : 300)}`);
      if (m.type() === "error" && !/GL Driver|WebGL|favicon|Failed to load resource/i.test(text))
        errors.push(`console: ${text.slice(0, 1200)}`);
      if (/Simulation worker/i.test(text)) errors.push(`console: ${text.slice(0, 1200)}`);
    });
    page.on("worker", (w) => log.push(`worker ${w.url().split("/").pop()}`));
    page.on("framenavigated", (f) => f === page.mainFrame() && log.push(`navigated to ${f.url()}`));
    page.on("crash", () => errors.push("the page crashed"));
    const warnings = [];
    const url = new URL(base, `http://127.0.0.1:${port}`);
    url.search = new URLSearchParams({ map: mapId, quality: "low", ...(ahead ? { ahead: "1" } : {}) }).toString();
    await page.goto(url.href, { timeout: loadLimitMs });
    await page.waitForSelector("#hero-deploy:not([disabled])", { timeout: loadLimitMs });
    // Real clicks, as a player's: a click made in script is no user gesture,
    // so the battle can't take the mouse and opens paused. On a slow Windows
    // runner a click sometimes landed while the page still laid out and hit
    // the Training Grounds link beside the button: then go back and click
    // again, noted as a warning (the final check still fails a page that
    // ends up off the battlefield).
    const onBattlefield = async (what) => {
      if (page.url().includes(`map=${mapId}`)) return true;
      warnings.push(`${what} landed on ${page.url()} while the page laid out; went back`);
      await page.goto(url.href, { timeout: loadLimitMs });
      return false;
    };
    for (let attempt = 0; ; attempt++) {
      await page.waitForSelector("#hero-deploy:not([disabled])", { timeout: loadLimitMs });
      if (ahead) {
        const by = Date.now() + loadLimitMs;
        const built = () =>
          page.evaluate(() => {
            // A reader moves the mouse.
            dispatchEvent(new PointerEvent("pointermove"));
            return !!document.querySelector("iframe.battle-ahead")?.contentDocument?.querySelector(".cover-go:not([hidden])");
          });
        while (!(await built())) {
          if (Date.now() > by) throw Error("the battle was never built behind the website");
          await delay(500);
        }
      }
      await page.click("#hero-deploy");
      // The loading screen goes up with the click, and the battle's address follows.
      await page.waitForFunction(() => new URLSearchParams(location.search).has("play"), undefined, { timeout: 15_000 }).catch(() => {});
      if ((await onBattlefield("Play")) || attempt >= 2) break;
    }
    // Wait for the battle, then skip the intro as most players do.
    // A navigation mid-poll (the page reloading itself) is noted and polled through, not thrown.
    const state = () =>
      page
        .evaluate(() => {
          const shown = document.querySelector("iframe.battle-ahead:not([inert])");
          return { ...(shown ? shown.contentWindow : window).__matchState?.(), framed: !!shown };
        })
        .catch((e) => {
          if (!/context was destroyed|navigat/i.test(e.message)) throw e;
          log.push(`navigated while polling: ${page.url()}`);
          return undefined;
        });
    /** Where a button of the battle built ahead is on the screen. */
    const buttonInFrame = (button) =>
      page.evaluate((button) => {
        const at = document
          .querySelector("iframe.battle-ahead:not([inert])")
          ?.contentDocument?.querySelector(button)
          ?.getBoundingClientRect();
        return at?.width ? [at.x + at.width / 2, at.y + at.height / 2] : undefined;
      }, button);
    const until = Date.now() + battleLimitMs;
    let skipped = false;
    let polls = 0;
    let previousTick;
    let last;
    let whistle;
    while (Date.now() < until) {
      previousTick = last?.tick;
      last = await state();
      if (++polls % 15 === 0) {
        log.push(`state ${JSON.stringify(last)}`);
        if (!last?.started)
          log.push(
            `page ${await page
              .evaluate(() => {
                const cover = document.querySelector(".loading-cover");
                return `${location.pathname}${location.search}${location.hash} · menu hidden ${document.getElementById("menu")?.classList.contains("hidden")} · loading screen ${cover ? `"${cover.querySelector('[data-cover="stage"]')?.textContent}" ${cover.dataset.done}` : "gone"}`;
              })
              .catch((e) => String(e))}`,
          );
      }
      // A browser that kept the mouse at the click (Safari, a page without focus)
      // gets one button on the loading screen once the battle is ready.
      if (!last?.started) {
        const inside = ahead && (await buttonInFrame(".cover-go:not([hidden])"));
        if (inside) {
          log.push("clicked Start battle");
          await page.mouse.click(...inside);
        }
        const go = page.getByRole("button", { name: /^Start (battle|training)/i });
        if (await go.isEnabled({ timeout: 1000 }).catch(() => false)) {
          log.push("clicked Start battle");
          await go.click({ timeout: 5000 }).catch(() => {});
        }
      }
      // A page that lost focus pauses, as for a player who clicks away; they
      // click Resume (or the battlefield, when no menu is up), and so does this.
      if (last?.started && last.paused) {
        await page.bringToFront();
        const inside = ahead && (await buttonInFrame("#primary"));
        if (inside) await page.mouse.click(...inside);
        const resume = page.getByRole("button", { name: /^Resume/i });
        if (await resume.isEnabled({ timeout: 1000 }).catch(() => false)) await resume.click({ timeout: 5000 }).catch(() => {});
        else await page.mouse.click(battleWindow.width / 2, battleWindow.height / 2);
      }
      if (last?.started && last.tick > 0 && !skipped) {
        await page.keyboard.press("KeyK");
        skipped = true;
        // Real Safari keeps the window it has: it is quick, and its driver can't resize.
        await page.setViewportSize?.(battleWindow);
      }
      if (last?.started && last.tick >= last.standTo) whistle ??= last.tick;
      if (whistle !== undefined && last.tick >= whistle + playSeconds * 30) break;
      if (last?.phase && last.phase !== "playing") break;
      await delay(1000);
    }
    await mkdir(outDir, { recursive: true });
    // A picture for the artifact; a page too slow to draw one has already said so in its ticks.
    await page
      .screenshot({ path: join(outDir, `${engineName}-${mapId}.png`) })
      .catch((e) => log.push(`no screenshot: ${e.message.split("\n")[0]}`));
    const problems = [];
    if (!last?.started) problems.push("the battle never started");
    else if (whistle === undefined) problems.push(`the countdown never ended (tick ${last.tick}, whistle at ${last.standTo})`);
    else if (last.tick < whistle + playSeconds * 30) {
      const stopped = last.tick === previousTick;
      (stopped || !slowIsFine ? problems : warnings).push(
        `only ${((last.tick - whistle) / 30).toFixed(1)} s of battle after the whistle in ${battleLimitMs / 1000} s (${stopped ? "stopped" : "still running, too slowly"})`,
      );
    }
    if (ahead && last?.started && !last.framed) problems.push("the battle built behind the website was not the one played");
    if (last?.phase && last.phase !== "playing") problems.push(`the battle ended at once (${last.phase})`);
    if (!page.url().includes(`map=${mapId}`)) problems.push(`the page left the battlefield for ${page.url()}`);
    if (last?.workerGaveOut) problems.push(`the simulation worker gave out and the battle restarted on the page (${last.workerGaveOut})`);
    // Chrome and Safari must run the default path: Safari's worker is what froze on 2026-12-19.
    else if ((chromiumLike || engineName === "safari") && last?.started && !last.worker)
      problems.push("the battle did not run in the simulation worker, the default path");
    problems.push(...errors);
    if (problems.length) problems.push(`last page messages:\n       ${log.slice(-25).join("\n       ")}`);
    return { label, state: last, problems, log, warnings };
  } catch (error) {
    // Whatever the page said before the step failed is the clue.
    await mkdir(outDir, { recursive: true });
    await page?.screenshot({ path: join(outDir, `${engineName}-${mapId}-failed.png`) }).catch(() => {});
    const hero = await page
      ?.evaluate(() => document.querySelector(".s-hero, .loading-cover")?.outerHTML.slice(0, 600) ?? "no hero")
      .catch(() => "");
    const problems = [`check failed: ${error instanceof Error ? error.message.split("\n")[0] : error}`, ...errors];
    problems.push(`hero: ${hero}`, `last page messages:\n       ${log.slice(-25).join("\n       ")}`);
    return { label, problems, log };
  } finally {
    await browser.close();
  }
}

const results = [];
try {
  await waitForPreview(new URL(base, `http://127.0.0.1:${port}`).href);
  for (const engineName of browsers)
    for (const mapId of maps) {
      const started = Date.now();
      let result;
      try {
        result = await play(engineName, mapId);
      } catch (error) {
        result = {
          label: `${engineName} · ${mapId}`,
          problems: [`check failed: ${error instanceof Error ? error.message : error}`],
          log: [],
        };
      }
      result.seconds = Math.round((Date.now() - started) / 1000);
      results.push(result);
      console.log(
        `${result.problems.length ? "FAIL" : "ok  "} ${result.label} (${result.seconds} s) ${JSON.stringify(result.state ?? {})}` +
          [...(result.warnings ?? []).map((w) => `warning: ${w}`), ...result.problems].map((p) => `\n     ${p}`).join(""),
      );
      for (const w of result.warnings ?? []) console.log(`::warning title=Playable check (${result.label})::${w}`);
    }
} finally {
  preview.kill();
}
await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, "playable.json"), JSON.stringify(results, null, 2));
const failed = results.filter((r) => r.problems.length);
if (failed.length) {
  console.error(`::error::Not playable: ${failed.map((r) => r.label).join(", ")}`);
  process.exit(1);
}
console.log(`Playable in ${results.map((r) => r.label).join(", ")}`);
