// Opens the live site as a visitor does and presses Play: at once, and after
// reading for a while, when the battle has been built behind the website
// (src/site/battle-ahead.ts). Either way a battle must run. For after a release;
// tools/phone-check.mjs does the phone version with PHONE_URL.
//
//   node tools/live-play.mjs [site]          default https://bellummagnum.com/
//   LIVE_CASES=fresh,read                    only these
//   LIVE_SAVED=<file>                        begin with what an earlier run saved in the browser there, and save it again
import { existsSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { glArgs } from "./browser-gl.mjs";
import { launchBrowser } from "./browser-launch.mjs";

const site = new URL(process.argv[2] ?? "https://bellummagnum.com/").href,
  only = process.env.LIVE_CASES?.split(","),
  saved = process.env.LIVE_SAVED;
// Patience with a machine that draws in software, no test of speed.
const patience = 300_000,
  readingMs = 90_000;

/** In the page: the battle the visitor sees, the website's own or the one built behind it. */
const battle = () => {
  const frame = document.querySelector("iframe.battle-ahead:not([inert])"),
    own = frame ? frame.contentWindow : window;
  return { ahead: !!frame, ...own.__matchState?.() };
};
/** The one more click a browser asks for when it keeps the mouse. */
const start = async (page) => {
  for (const frame of page.frames())
    await frame
      .locator(".cover-go:not([hidden])")
      .click({ timeout: 300 })
      .catch(() => {});
};

async function visit(reads) {
  // Automated browsers never count as visitors (src/visits.ts).
  const browser = await launchBrowser(process.env.PLAY_BROWSER ?? "chromium", { args: glArgs() });
  const faults = [];
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      storageState: saved && existsSync(saved) ? saved : undefined,
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => faults.push(`script error: ${e.message}`));
    page.on("crash", () => faults.push("the page crashed"));
    page.on("response", (r) => {
      if (r.status() >= 400 && new URL(r.url()).origin === new URL(site).origin)
        faults.push(`${r.status()} for ${new URL(r.url()).pathname}`);
    });
    // An automated browser gets no battle behind the website unless it asks for one.
    await page.goto(reads ? new URL("?ahead=1", site).href : site, { timeout: patience });
    await page.waitForSelector("#hero-deploy:not([disabled])", { timeout: patience });
    if (reads)
      for (const end = Date.now() + readingMs; Date.now() < end; await delay(2000)) {
        await page.mouse.move(300 + Math.random() * 200, 300);
        await page.mouse.wheel(0, Math.random() < 0.5 ? 200 : -200);
      }
    await page.evaluate(() => scrollTo(0, 0));
    const pressed = Date.now();
    await page.click("#hero-deploy");
    for (;;) {
      const now = await page.evaluate(battle).catch(() => ({}));
      if (now.started && now.phase === "playing" && now.tick > 60) {
        if (saved) await context.storageState({ path: saved, indexedDB: true });
        return { seconds: Math.round((Date.now() - pressed) / 1000), ahead: now.ahead, tick: now.tick, worker: now.worker, faults };
      }
      if (Date.now() - pressed > patience) throw Error(`no battle ${patience / 1000} s after Play: ${JSON.stringify(now).slice(0, 300)}`);
      if (!now.started) await start(page);
      await delay(500);
    }
  } catch (error) {
    faults.unshift(error.message.split("\n")[0]);
    return { faults, broken: true };
  } finally {
    await browser.close();
  }
}

let broken = false;
for (const [name, reads] of Object.entries({ fresh: false, read: true })) {
  if (only && !only.includes(name)) continue;
  const { faults, ...facts } = await visit(reads);
  broken ||= !!facts.broken;
  console.log(`${facts.broken ? "FAIL" : "ok  "} ${name} ${JSON.stringify(facts)}`);
  // It plays all the same, but the visitor waited as he would without it.
  if (reads && !facts.broken && !facts.ahead) faults.push("the battle built behind the website was not the one played");
  for (const fault of new Set(faults)) console.log(`     ${fault}`);
}
process.exit(broken ? 1 : 0);
