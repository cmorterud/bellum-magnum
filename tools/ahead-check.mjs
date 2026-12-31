// The battle built behind the website (src/site/battle-ahead.ts), pressed as visitors press it: once it
// is ready, half built, before it is begun, after another map was picked, and after it broke. Every
// time the battle he picked must run. Then the ways out of it: a refresh, back, and leaving the
// battle, each of which must open in the whole tab. And until Play is pressed the battle keeps to
// itself: it stores nothing, sends nothing and makes no sound.
//
//   node tools/ahead-check.mjs              on dist/ (npm run build)
//   AHEAD_BROWSER=firefox|webkit|chrome     another browser than Playwright's Chromium
//   AHEAD_CASES=ready,broken                only these
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { glArgs } from "./browser-gl.mjs";
import { engineOf, launchBrowser } from "./browser-launch.mjs";

const name = process.env.AHEAD_BROWSER ?? "chromium",
  only = process.env.AHEAD_CASES?.split(","),
  base = process.env.PAGES_BASE_PATH ?? "/",
  port = Number(process.env.AHEAD_PORT ?? 4183),
  home = `http://127.0.0.1:${port}${base}?map=railhead&quality=low&ahead=1`;
// Patience with the machine, no test of speed: a runner draws in software.
const patience = 300_000;

const preview = spawn(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort", "--base", base],
  { stdio: "ignore" },
);

/** What the page the player sees says of its battle. */
const battle = (page) =>
  page
    .evaluate(() => {
      const frame = document.querySelector("iframe.battle-ahead:not([inert])"),
        own = frame ? frame.contentWindow : window;
      return { framed: !!frame, address: location.search, ...own.__matchState?.() };
    })
    .catch(() => ({}));
const hidden = (page) => page.frames().find((frame) => frame.name() === "battle-ahead");
const until = async (what, found) => {
  for (const end = Date.now() + patience; Date.now() < end; await delay(200)) {
    const it = await found().catch(() => undefined);
    if (it) return it;
  }
  throw Error(`never: ${what}`);
};
/** The mouse moves, as a reader's does: the battle is begun at the first such sign. */
const read = async (page, done) => {
  let x = 300;
  return until("built behind the website", async () => {
    await page.mouse.move((x = x === 300 ? 310 : 300), 300);
    return done();
  });
};
const built = (page) => async () => (await hidden(page)?.evaluate(() => !!document.querySelector(".cover-go:not([hidden])"))) || undefined;
const pick = (page, value) => page.evaluate((value) => document.querySelector(`.tile[data-value="${value}"] input`).click(), value);
const press = (page) => page.click("#hero-deploy");
/** The battle runs: its clock goes on, on the map he picked. */
async function runs(page, map, framed) {
  await until("a running battle", async () => {
    const now = await battle(page);
    // Without the mouse the browser asks him for one click more.
    if (!now.started) {
      const frame = now.framed ? hidden(page) : page.mainFrame();
      await frame
        ?.locator(".cover-go:not([hidden])")
        .click({ timeout: 500 })
        .catch(() => {});
    }
    return now.started && now.tick > 30;
  });
  const now = await battle(page);
  if (now.framed !== framed) throw Error(framed ? "the battle built ahead was not used" : "the battle ran in the frame");
  if (new URLSearchParams(now.address).get("map") !== map) throw Error(`the address says ${now.address}, not ${map}`);
  const inside = await (framed ? hidden(page) : page.mainFrame()).evaluate(() => location.search);
  if (new URLSearchParams(inside).get("map") !== map) throw Error(`the battle is ${inside}, not ${map}`);
}
/** The website, in the whole tab. */
const atHome = (page) =>
  until("the website in the whole tab", () =>
    page.evaluate(() => !!document.querySelector("#hero-deploy") && !document.querySelector("iframe.battle-ahead:not([inert])")),
  );

const cases = {
  /** Read to the end, then played, left, and played once more. */
  async ready(page, { sent }) {
    const stored = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
    const before = await stored();
    await read(page, built(page));
    if ((await stored()) !== before) throw Error(`the battle wrote to the browser before Play: ${before} -> ${await stored()}`);
    if (sent.length) throw Error(`the battle sent something before Play: ${sent.join(", ")}`);
    const loud = await hidden(page).evaluate(() => window.__sounds ?? 0);
    if (loud) throw Error(`${loud} sounds were started before Play`);
    // For whoever reads the log: how smoothly the website ran beside it. Not a limit, as a runner is as busy as it is.
    const late = await page.evaluate(() => window.__late);
    console.log(`     website frames over 0.1 s while it was built: ${late.map(([ms, at]) => `${ms} ms at ${at} s`).join(", ") || "none"}`);
    await press(page);
    await runs(page, "railhead", true);
    // He leaves: the website again, and not inside the battle's frame.
    await hidden(page).evaluate(() => location.assign("/"));
    await atHome(page);
  },
  async half(page) {
    await read(page, () => hidden(page)?.evaluate(() => performance.getEntriesByName("load:files").length > 0));
    await press(page);
    await runs(page, "railhead", true);
    await page.reload();
    await runs(page, "railhead", false);
  },
  async early(page) {
    await press(page);
    await runs(page, "railhead", false);
  },
  /** Another map, and Play at once; then time enough for the new one. */
  async repicked(page) {
    await read(page, built(page));
    await pick(page, "sawmill");
    await press(page);
    await runs(page, "sawmill", false);
  },
  async rebuilt(page) {
    await read(page, built(page));
    await pick(page, "sawmill");
    await until("the first battle gone", async () => !hidden(page));
    await read(page, built(page));
    await press(page);
    await runs(page, "sawmill", true);
  },
  /** Another mode on the same map. */
  async mode(page) {
    await read(page, built(page));
    await pick(page, "ctf");
    await press(page);
    await runs(page, "railhead", false);
    const played = await page.mainFrame().evaluate(() => window.__battle().game.scoring);
    if (played !== "ctf") throw Error(`picked capture the flag, got ${played}`);
  },
  /** The other side and a harder enemy are not in the address: the battle must have them all the same. */
  async sides(page) {
    await read(page, built(page));
    const side = await page.evaluate(() => document.querySelector('input[name="side"]:not(:checked)').value);
    await pick(page, side);
    await pick(page, "veteran");
    await press(page);
    await runs(page, "railhead", false);
    const fought = await page.mainFrame().evaluate(() => {
      const { game } = window.__battle();
      return [game.localPlayer.team, game.botSettings.difficulty];
    });
    if (`${fought}` !== `${[side, "veteran"]}`) throw Error(`picked ${side}, veteran; got ${fought}`);
  },
  /** Esc, and the battle left by its own button; then one more, and another map from its menu. */
  async paused(page) {
    for (const leave of ["home", "map"]) {
      await read(page, built(page));
      await press(page);
      await runs(page, "railhead", true);
      const frame = hidden(page);
      await until("the pause page", () =>
        frame.evaluate(() => {
          document.exitPointerLock();
          return !!document.querySelector("#pause-title") && window.__matchState().paused;
        }),
      );
      if (leave === "home") {
        await frame.evaluate(() => document.querySelector("#headquarters").click());
        await frame.evaluate(() => document.querySelector("#headquarters").click());
        await atHome(page);
        await page.goto(home);
        await page.waitForSelector("#hero-deploy:not([disabled])");
      } else {
        await frame.evaluate(() => document.querySelector("#pause-tab-match").click());
        await frame.evaluate(() => document.querySelector('.map-choice a[href*="map=sawmill"]').click());
        await until("the other map in the whole tab", async () => page.url().includes("map=sawmill") && !hidden(page));
      }
    }
  },
  async broken(page) {
    await read(page, built(page));
    await hidden(page).evaluate(() => void setTimeout(() => Promise.reject(Error("ahead-check breaks it"))));
    await until("the broken battle gone", async () => !hidden(page));
    await press(page);
    await runs(page, "railhead", false);
  },
  /** The battle's code never comes. */
  async unreachable(page) {
    let cut = true;
    await page.route(/\/assets\/main-[^/]*\.js$/, (route) =>
      cut && route.request().frame() !== page.mainFrame() ? route.abort() : route.continue(),
    );
    await read(page, async () => (await page.evaluate(() => performance.now())) > 15_000);
    if (await built(page)()) throw Error("it was built without its code");
    cut = false;
    await press(page);
    await runs(page, "railhead", false);
  },
  /** The frame's page never comes either, and holds the browser's own error page. */
  async refused(page) {
    let tried = false;
    await page.route("**/*", (route) => {
      const request = route.request();
      if (request.resourceType() !== "document" || request.frame() === page.mainFrame()) return route.continue();
      tried = true;
      return route.abort();
    });
    await read(page, async () => tried);
    await delay(1000);
    await press(page);
    await runs(page, "railhead", false);
  },
  /** An ad blocker stops the script that our host adds to every page to count visits: the battle is none the worse. */
  async blocker(page) {
    let stopped = false;
    await page.route("https://static.cloudflareinsights.com/**", (route) => {
      stopped ||= route.request().frame() !== page.mainFrame();
      return route.abort();
    });
    await page.route(`${home.split("?")[0]}?*`, async (route) => {
      if (route.request().frame() === page.mainFrame()) return route.continue();
      const response = await route.fetch(),
        script = '<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js"></script></body>';
      return route.fulfill({ response, body: (await response.text()).replace("</body>", script) });
    });
    await read(page, built(page));
    if (!stopped) throw Error("the counting script was never asked for");
    await press(page);
    await runs(page, "railhead", true);
  },
  async back(page) {
    await read(page, built(page));
    await press(page);
    await runs(page, "railhead", true);
    await page.goBack();
    await atHome(page);
  },
};

const failed = [];
try {
  await until("the preview", async () => (await fetch(home)).ok);
  for (const [what, play] of Object.entries(cases)) {
    if (only && !only.includes(what)) continue;
    const browser = await launchBrowser(name, {
      headless: process.env.PLAYABLE_HEADED !== "1",
      args: engineOf(name) === "chromium" ? [...glArgs(), "--mute-audio"] : [],
      ...(name === "firefox"
        ? { firefoxUserPrefs: { "webgl.force-enabled": true, "webgl.disabled": false, "webgl.enable-webgl2": true } }
        : {}),
    });
    const from = Date.now(),
      page = await browser.newPage({ viewport: { width: 900, height: 600 } }),
      sent = [],
      errors = [];
    page.on("pageerror", (error) => !/ahead-check/.test(error.message) && errors.push(error.message));
    page.on("request", (request) => request.method() !== "GET" && sent.push(request.url()));
    // Every sound the page starts, counted, and every frame that came late.
    await page.addInitScript(() => {
      window.__late = [];
      let last = performance.now();
      const frame = (now) => {
        if (now - last > 100) window.__late.push([Math.round(now - last), (last / 1000).toFixed(1)]);
        last = now;
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
      const start = AudioScheduledSourceNode.prototype.start;
      AudioScheduledSourceNode.prototype.start = function (...when) {
        window.__sounds = (window.__sounds ?? 0) + 1;
        return start.apply(this, when);
      };
      const buffered = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...when) {
        window.__sounds = (window.__sounds ?? 0) + 1;
        return buffered.apply(this, when);
      };
    });
    let trouble;
    try {
      // The full picture once, as a good computer has it.
      await page.goto(what === "ready" ? home.replace("quality=low", "quality=high") : home);
      await page.waitForSelector("#hero-deploy:not([disabled])");
      await play(page, { sent });
      if (errors.length) trouble = errors.join("; ");
    } catch (error) {
      trouble = `${error.message.split("\n")[0]}${errors.length ? `; ${errors.join("; ")}` : ""} (${page.url()}, ${JSON.stringify(await battle(page))})`;
    }
    console.log(
      `${trouble ? "FAIL" : "ok  "} ${name} · ${what} (${Math.round((Date.now() - from) / 1000)} s)${trouble ? `\n     ${trouble}` : ""}`,
    );
    if (trouble) failed.push(what);
    await browser.close();
  }
} finally {
  preview.kill();
}
if (failed.length) {
  console.error(`::error::The battle built behind the website: ${failed.join(", ")}`);
  process.exit(1);
}
