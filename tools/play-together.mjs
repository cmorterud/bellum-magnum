// Four players online, in four pages of a real browser against a local Worker,
// from the muster to the end of the round and into the next one. A scripted
// player works each page's controls (?coopReview=play). It fails on script or
// server errors, a dropped connection, a clock that stops, screens that
// disagree about where people are, and a round that never ends or whose end
// the screens tell differently. tools/coop-browser.mjs checks the buttons and
// the reconnecting; this plays every mission and map right through.
//
//   node tools/play-together.mjs [outDir]         on a build (npm run build)
//   PLAY_BATTLES=zeppelin:mission,trenches        default: all of them (tools/play-list.mjs)
//   PLAY_SECONDS=150 PLAY_ROUNDS=2 PLAY_PLAYERS=4 BROWSER_GPU=1 (a Mac)
import { execFile, spawn, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir, totalmem } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { glArgs } from "./browser-gl.mjs";
import { launchBrowser } from "./browser-launch.mjs";
import { busyThreads } from "./busy-threads.mjs";
import { closeBrowser, FrozenPage, watchForFreeze } from "./frozen-page.mjs";
import { everyBattle, nameOf, pick } from "./play-list.mjs";
import { apart, excused, groupSeconds, heldByMachine, togetherSummary } from "./play-through-report.mjs";

const outDir = process.argv[2] ?? "playtest-artifacts/play-together";
const seconds = Number(process.env.PLAY_SECONDS ?? 150);
const rounds = Number(process.env.PLAY_ROUNDS ?? 2);
const mostPlayers = Number(process.env.PLAY_PLAYERS ?? 4);
// More than this swapped out, and a page that stops is the machine's doing: the battle is played again with one player fewer.
const swapLimitMB = 1500;
// Four pages of these drew no frame a second in the 7 GB of GitHub's Mac, and Verdun lost a player's
// connection for it (2026-12-28), so two play them there. Four at once on them is tools/coop-sim.mjs's to test.
// Night Raid holds as much as Ypres; with four, one page stood still for two minutes (2026-12-28, twice).
const largest = ["gallipoli", "night-raid", "spring-offensive", "trenches", "verdun", "village"];
const playersFor = (battle) => (totalmem() < 12e9 && largest.includes(battle.map) ? Math.min(2, mostPlayers) : mostPlayers);
const patience = Number(process.env.PLAY_PATIENCE ?? 2);
const battles = pick(await everyBattle(), process.env.PLAY_BATTLES);
const loadLimitMs = 240_000;
const slowLoadMs = 50_000;
const stuckMs = 30_000;
const site = "http://127.0.0.1:4173";
const store = await mkdtemp(join(tmpdir(), "play-together-"));

const serverErrors = [];
function launch(command, onText = () => {}) {
  const child = spawn(process.execPath, command, {
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
  });
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => onText(String(chunk)));
  return child;
}
const servers = [
  launch(["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", "4173", "--strictPort", "--base", "/"]),
  launch(
    // biome-ignore format: a command line reads best as one
    ["node_modules/wrangler/bin/wrangler.js", "dev", "--local", "--config", "worker/wrangler.jsonc", "--ip", "127.0.0.1", "--port", "8787",
      "--persist-to", store, "--var", `COOP_TEST_SECONDS:${seconds}`, "--var", "COOP_TEST_IDLE_SECONDS:900", "--var", "COOP_TEST_REMATCH_SECONDS:300"],
    (text) => {
      for (const line of text.split("\n")) if (/\[ERROR\]|Uncaught|Co-op room .* failed/.test(line)) serverErrors.push(line.slice(0, 600));
    },
  ),
];
const answers = async (url, want) => (await fetch(url, { signal: AbortSignal.timeout(1000) }).catch(() => undefined))?.status === want;
for (let tries = 0; !((await answers(site, 200)) && (await answers("http://127.0.0.1:8787/coop/hello", 426))); tries++) {
  if (tries > 180) throw Error("The preview or the local Worker never answered");
  await delay(500);
}

// Asks the Worker for its hello once a second. A Worker that doesn't answer for seconds drops everybody's
// connection at once: that is this machine's doing, or a job in the room that holds everything up. The
// processor time it used meanwhile tells which.
const silences = [];
const workerSeconds = () =>
  new Promise((done) => execFile("ps", ["-A", "-o", "pgid=,time="], (_, listing) => done(groupSeconds(listing ?? "", servers[1].pid))));
let answeredAt = Date.now();
let usedThen = await workerSeconds();
const heartbeat = setInterval(async () => {
  if (Date.now() - answeredAt > 60_000) return;
  if (!(await answers("http://127.0.0.1:8787/coop/hello", 426))) return;
  const [from, now] = [answeredAt, Date.now()];
  // Several asks made in one silence are answered together: the first to come back tells it.
  answeredAt = now;
  const before = usedThen;
  usedThen = await workerSeconds();
  const silent = (now - from) / 1000;
  if (silent > 3) silences.push({ at: from, seconds: Math.round(silent), used: Math.round((usedThen - before) * 10) / 10 });
}, 1000);
heartbeat.unref();

/** In the page, before its own code: why each of the room's connections closed, and which side did it. */
const tellCloses = () => {
  const closed = (window.__closed = []),
    { close } = WebSocket.prototype;
  WebSocket.prototype.close = function (...why) {
    this.byPage ??= new Error().stack
      .split("\n")
      .slice(2, 6)
      .map((line) => line.trim().replace(/https?:.*\//, ""))
      .join(" < ");
    return close.apply(this, why);
  };
  const Native = WebSocket;
  window.WebSocket = class extends Native {
    constructor(...to) {
      super(...to);
      const opened = Date.now();
      this.addEventListener("close", ({ code, reason }) =>
        closed.push({ at: Date.now(), lasted: Date.now() - opened, code, reason, byPage: this.byPage }),
      );
    }
  };
};

/**
 * In the page, before its own code: while `__resting`, a frame a second. Pages already in the muster draw
 * as fast as they can, and Chrome's graphics process then left the one still loading waiting for a single
 * WebGL answer for minutes: 13 of 16 fourth pages on GitHub's Macs, none of 15 while the others rested
 * (2026-12-29). Players have a graphics card each.
 */
const restWhenAsked = () => {
  const frame = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (draw) => frame((now) => (window.__resting ? setTimeout(() => draw(performance.now()), 1000) : draw(now)));
};
const rest = (page, resting) =>
  page.evaluate((on) => {
    window.__resting = on;
  }, resting);

/** Megabytes the machine has moved out of its memory: a Mac with 7 GB can't hold four copies of the largest battles. */
function swappedMB() {
  if (process.platform !== "darwin") return 0;
  const said = spawnSync("sysctl", ["-n", "vm.swapusage"], { encoding: "utf8" }).stdout ?? "";
  return Math.round(Number(/used = ([\d.]+)M/.exec(said)?.[1] ?? 0));
}

/** In the page: its main button, and what the lobby's status line says. */
const lobbyText = () =>
  ["#primary", "#coop-rematch-status", "#coop-status"]
    .map((id) => document.querySelector(id)?.textContent.trim())
    .filter(Boolean)
    .join(" · ");

/** In the page: the last step of its loading, for one that never comes to an end. */
const loadStep = () =>
  performance
    .getEntriesByType("mark")
    .filter(({ name }) => name.startsWith("load:"))
    .map(({ name, startTime }) => `${name.slice(5)} ${(startTime / 1000).toFixed(0)} s`)
    .at(-1) ?? "none";

/** How long ago a page last heard from the room; a rejoining one has nothing to count from. */
const heard = ({ net }) => (net?.silentMs > 0 ? `heard the room ${(net.silentMs / 1000).toFixed(1)} s ago` : "is rejoining");
/** In the page: what its connection line and its menu say, when a clock stops. */
const clockText = () =>
  ["#coop-connection", "#coop-ping", "#menu:not(.hidden) p"]
    .map((id) => document.querySelector(id)?.textContent.trim())
    .filter(Boolean)
    .join(" · ");

async function play(battle, index, playerCount) {
  const label = nameOf(battle);
  const problems = [];
  const results = [];
  const opened = Date.now();
  let outOfMemory = false;
  const errorsBefore = serverErrors.length;
  const browser = await launchBrowser(process.env.PLAY_BROWSER ?? "chromium", {
    headless: true,
    // Four pages of one browser: none may be slowed for being behind another.
    args: [
      ...glArgs(),
      "--mute-audio",
      "--disable-renderer-backgrounding",
      "--disable-background-timer-throttling",
      "--disable-backgrounding-occluded-windows",
    ],
  });
  const pages = [];
  // A page between two states fails to answer once; a frozen one ends the battle.
  const orFrozen = (otherwise) => (error) => {
    if (error instanceof FrozenPage) throw error;
    return otherwise;
  };
  const seen = async (page) => page.evaluate(() => window.sectorCoopReview?.() ?? null).catch(orFrozen(null));
  const shoot = (name) =>
    Promise.all(
      pages.map((page, i) =>
        page.screenshot({ type: "jpeg", quality: 60, path: join(outDir, `${label.replace(":", "-")}-${name}-player${i + 1}.jpg`) }),
      ),
    ).catch(() => {});
  try {
    const search = new URLSearchParams({
      coop: `play-${index}-${Date.now()}`,
      map: battle.map,
      quality: "low",
      coopReview: "play",
      join: "1",
    });
    if (battle.mode !== "default") search.set("mode", battle.mode);
    for (let i = 0; i < playerCount; i++) {
      const asked = Date.now();
      // Its own context: each player has his own saved name and seat.
      const page = await (await browser.newContext({ viewport: { width: 640, height: 400 } })).newPage();
      pages.push(page);
      await watchForFreeze(page);
      await page.addInitScript(tellCloses);
      await page.addInitScript(restWhenAsked);
      const who = `player ${i + 1}`;
      page.on("pageerror", (e) => problems.push(`${who}: ${e.stack?.slice(0, 1000) ?? e.message}`));
      page.on("crash", () => problems.push(`${who}: the page crashed`));
      page.on("console", (m) => {
        if (m.type() === "error" && !/GL Driver|WebGL|favicon|Failed to load resource/i.test(m.text()))
          problems.push(`${who}: ${m.text().slice(0, 1000)}`);
      });
      page.sockets = 0;
      page.on("websocket", (socket) => {
        if (new URL(socket.url()).pathname.startsWith("/coop/")) page.sockets++;
      });
      // Slow to get in: what its threads are at, once.
      const slow = setTimeout(async () => {
        for (const line of await busyThreads(browser, page).catch((error) => [error.message])) console.log(`     ${who} is slow: ${line}`);
      }, slowLoadMs);
      await page.goto(`${site}/?${search}`, { timeout: loadLimitMs });
      // The first one in raises the room and leads.
      await page.waitForFunction((seat) => document.querySelector(`#coop-roster tr[data-seat="${seat}"]`)?.textContent.includes("you"), i, {
        timeout: loadLimitMs,
      });
      clearTimeout(slow);
      await rest(page, true);
      if (Date.now() - asked > slowLoadMs) console.log(`     ${label}: ${who} got in after ${Math.round((Date.now() - asked) / 1000)} s`);
    }
    const socketsAtMuster = pages.map((page) => page.sockets);
    const musteredAt = Date.now();
    let last = 0;
    for (let round = 1; round <= rounds; round++) {
      // Everyone readies up, the leader last.
      for (const page of [...pages.slice(1), pages[0]]) {
        await page.waitForSelector("#primary:not([disabled])", { timeout: 60_000 });
        await page.evaluate(() => document.querySelector("#primary").click());
      }
      await Promise.all(pages.map((page) => rest(page, false)));
      const asked = Date.now();
      let views;
      let saidAt = asked;
      while (!(views = await Promise.all(pages.map(seen))).every((v) => v?.phase === "playing" && v.round > last && v.tick > 0)) {
        if (Date.now() - asked > loadLimitMs) throw Error(`round ${round} never began for everyone`);
        // Slow to begin: what each page says it waits for.
        if (Date.now() - saidAt > 30_000) {
          saidAt = Date.now();
          const said = await Promise.all(pages.map((page) => page.evaluate(lobbyText).catch(orFrozen("no answer"))));
          console.log(`     ${label} round ${round} not begun after ${Math.round((saidAt - asked) / 1000)} s: ${said.join(" / ")}`);
        }
        await delay(250);
      }
      last = views[0].round;
      const result = { round, startSeconds: (Date.now() - asked) / 1000, worst: 0 };
      results.push(result);
      const seats = views.map((v) => v.seat);
      if (new Set(seats).size !== playerCount) problems.push(`round ${round}: seats ${seats} are not all different`);
      const began = Date.now();
      const limit = (battle.mode === "mission" ? 900 : seconds + 150) * 1000 * patience;
      let moved = began;
      let tick = 0;
      let far = 0;
      let shots = 0;
      while (views.some((v) => v && v.phase !== "ended")) {
        await delay(1000);
        views = await Promise.all(pages.map(seen));
        if (views.some((v) => !v)) throw Error(`round ${round}: player ${views.findIndex((v) => !v) + 1} left the battle`);
        const slowest = Math.min(...views.map((v) => v.tick));
        if (slowest !== tick) [tick, moved] = [slowest, Date.now()];
        // A page put out of the room says so on its menu, while the others fight on.
        const out = await Promise.all(
          pages.map((page) =>
            page
              .evaluate(() => {
                const menu = document.querySelector("#menu:not(.hidden)");
                return /Moved out for being idle|Co-op room closed|Rejoin the squad/.test(menu?.textContent)
                  ? menu.querySelector("p").textContent
                  : "";
              })
              .catch(orFrozen("")),
          ),
        );
        const left = out.findIndex(Boolean);
        if (left >= 0) {
          problems.push(`round ${round}: player ${left + 1} was put out of the room at tick ${views[left].tick}: ${out[left]}`);
          break;
        }
        // Over at one page and not yet at another: the next look will tell.
        if (Date.now() - moved > stuckMs) {
          const said = await Promise.all(pages.map((page) => page.evaluate(clockText).catch(orFrozen("no answer"))));
          problems.push(
            `round ${round}: a clock stopped at tick ${tick} (${views.map((v, i) => `${v.tick} ${v.phase} ${v.frames} frames, ${heard(v)} ${said[i]}`.trim()).join(", ")})`,
          );
          break;
        }
        if (Date.now() - began > limit) {
          problems.push(`round ${round}: not over after ${Math.round((Date.now() - began) / 1000)} s (tick ${tick})`);
          break;
        }
        // Screens lag each other by a moment, so only a gap that lasts counts.
        const gap = apart(views, seats);
        result.worst = Math.max(result.worst, gap);
        far = gap > 12 ? far + 1 : 0;
        if (far === 8) problems.push(`round ${round}: screens put a player ${gap.toFixed(0)} m apart for 8 s (tick ${tick})`);
        if (Date.now() - began > shots * 45_000) {
          const at = Math.round((Date.now() - began) / 1000);
          console.log(
            `     ${label} round ${round}, ${at} s: ticks ${views.map((v) => v.tick)}, frames ${views.map((v) => v.frames)}, inputs on their way ${views.map((v) => v.net?.waiting)}`,
          );
          await shoot(`${round}-${++shots}`);
        }
      }
      await delay(1500);
      views = (await Promise.all(pages.map(seen))).map((v, i) => v ?? views[i]);
      Object.assign(result, {
        seconds: Math.round((Date.now() - began) / 1000),
        tick: views[0].tick,
        winner: views[0].winner,
        mission: views[0].mission,
        fps: Math.round(views[0].frames / ((Date.now() - began) / 1000)),
      });
      const told = views.map((v) => `${v.winner} ${v.mission?.result ?? ""}`);
      if (new Set(told).size > 1) problems.push(`round ${round}: the screens tell the end differently (${told.join(" | ")})`);
      if (views.some((v) => v.phase !== "ended")) break;
      await shoot(`${round}-end`);
    }
    const closes = await Promise.all(pages.map((page) => page.evaluate(() => window.__closed).catch(orFrozen([]))));
    pages.forEach((page, i) => {
      const lost = page.sockets - socketsAtMuster[i];
      const unexplained = lost - closes[i].filter((close) => close.at > musteredAt && excused(close, silences)).length;
      if (lost > 0 && unexplained > 0) problems.push(`player ${i + 1} lost the connection ${unexplained} times`);
    });
    for (const [i, all] of closes.entries())
      for (const { at, lasted, code, reason, byPage } of all.slice(0, 6))
        console.log(
          `     player ${i + 1}'s connection closed ${Math.round((at - opened) / 1000)} s in, after ${Math.round(lasted / 1000)} s: ${code} ${reason} ${byPage ? `by the page, ${byPage}` : ""}`,
        );
    for (const silence of silences.filter((s) => s.at > opened))
      console.log(
        `     the Worker did not answer for ${silence.seconds} s, ${Math.round((silence.at - opened) / 1000)} s in, and used ${silence.used} s of processor time: ${heldByMachine(silence) ? "the machine kept it waiting" : "a job held it up"}`,
      );
  } catch (error) {
    if (!(error instanceof FrozenPage))
      for (const [i, page] of pages.entries())
        console.log(
          `     player ${i + 1}'s page says: ${await page.evaluate(lobbyText).catch(() => "no answer")} (last load step: ${await page.evaluate(loadStep).catch(() => "no answer")})`,
        );
    const swapped = swappedMB();
    outOfMemory = error instanceof FrozenPage && swapped > swapLimitMB;
    console.log(`     ${label}: stopped with ${pages.length} pages open and ${swapped} MB swapped out`);
    problems.push(`check failed: ${error instanceof Error ? error.message.split("\n")[0] : error}`);
    if (!(error instanceof FrozenPage)) await shoot("failed");
  } finally {
    await closeBrowser(browser);
  }
  problems.push(...serverErrors.slice(errorsBefore).map((line) => `server: ${line}`));
  return { label, players: playerCount, outOfMemory, problems: [...new Set(problems)], rounds: results };
}

await mkdir(outDir, { recursive: true });
const results = [];
try {
  for (const [index, battle] of battles.entries()) {
    let result;
    for (let players = playersFor(battle); ; players--) {
      result = await play(battle, `${index}-${players}`, players);
      if (!result.outOfMemory || players <= 2) break;
      console.log(`     ${result.label}: ${players} players don't fit in this machine, so again with ${players - 1}`);
    }
    results.push(result);
    console.log(`${result.problems.length ? "FAIL" : "ok  "} ${result.label} with ${result.players} ${JSON.stringify(result.rounds)}`);
    for (const problem of result.problems) console.log(`     ${problem}`);
    await writeFile(join(outDir, "play-together.json"), JSON.stringify(results, null, 2));
  }
} finally {
  for (const { pid } of servers) {
    try {
      process.kill(-pid);
    } catch {
      /* already gone */
    }
  }
  await rm(store, { recursive: true, force: true }).catch(() => {});
}
const table = togetherSummary(results);
await writeFile(join(outDir, "summary.md"), table);
console.log(table);
process.exit(results.some((r) => r.problems.length) ? 1 : 0);
