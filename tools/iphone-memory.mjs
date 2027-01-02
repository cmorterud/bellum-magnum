// What the phone version holds in memory, as Apple's systems count it: the size
// of Safari's two processes and what it is made of. With --safari, in Safari on
// the Mac at a phone's size: a battle with Auto move on, told every half minute.
// Without, in Safari on the iPhone simulator, as far as the loaded battle: its
// graphics driver (SimMetalHost) dies of more, drawn or not (2027-01-02).
// iOS ends a page at about 1,536 MB on a phone with 6 GB, sooner on a smaller
// one, and then the battle is gone and the website is back.
//
//   node tools/iphone-memory.mjs <map> [minutes] [--safari] [--query "&x=1"] [--then <map>]
//
// --then goes on to another battle in the same tab, as the results do, and says
// whether the browser kept the first one's page for its Back button.
//
// Needs a Mac with Xcode and a build served at PHONE_URL (default http://127.0.0.1:4173).
import { execFileSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { launchSafari } from "./safari-page.mjs";

const args = process.argv.slice(2),
  onMac = args.includes("--safari"),
  extra = args.includes("--query") ? args[args.indexOf("--query") + 1] : "",
  after = args.includes("--then") ? args[args.indexOf("--then") + 1] : undefined,
  [map = "railhead", minutes = "5"] = args.filter((a, i) => /^[\w.-]+$/.test(a) && !a.startsWith("--") && args[i - 1] !== "--then"),
  base = process.env.PHONE_URL ?? "http://127.0.0.1:4173";

const inMB = (text) => {
  const [, n, unit] = /([\d.]+)\s*(KB|MB|GB|B)?/.exec(text) ?? [];
  return Number(n) * { B: 1e-6, KB: 1e-3, MB: 1, GB: 1024 }[unit ?? "B"] || 0;
};
/** Safari's processes of one kind, the largest first: MB in all, and the parts over 3 MB. */
function held(kind) {
  const found = [];
  for (const line of execFileSync("ps", ["-axo", "pid=,comm="], { encoding: "utf8" }).split("\n")) {
    if (!line.includes(`WebKit.${kind}`) || (!onMac && !/CoreSimulator|simruntime/i.test(line))) continue;
    try {
      const told = execFileSync("footprint", [line.trim().split(/\s+/)[0]], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      const parts = told
        .split("\n")
        .map((l) => /^\s*([\d.]+ [KMG]?B)\s+[\d.]+ [KMG]?B\s+[\d.]+ [KMG]?B\s+\d+\s+(.+)$/.exec(l))
        .filter(Boolean)
        .map(([, size, name]) => [name.trim(), Math.round(inMB(size))])
        .filter(([name, mb]) => mb > 3 && name !== "TOTAL");
      found.push({ mb: Math.round(inMB(/Footprint:\s*([^\n(]+)/i.exec(told)?.[1] ?? "0")), parts, told });
    } catch {
      /* ended meanwhile */
    }
  }
  return found.sort((a, b) => b.mb - a.mb)[0] ?? { mb: 0, parts: [], told: "" };
}

const browser = await launchSafari(onMac ? {} : { platformName: "iOS", "safari:useSimulator": true, "safari:deviceType": "iPhone" }),
  page = await browser.newPage(onMac ? { viewport: { width: 852, height: 393 } } : {});
page.on("pageerror", (e) => console.log("ERROR", e.message));
let most = 0;
const say = (when, facts = "") => {
  const content = held("WebContent"),
    gpu = held("GPU");
  most = Math.max(most, content.mb);
  console.log(`${when}: page ${content.mb} MB, graphics process ${gpu.mb} MB ${facts}`);
  console.log(`    ${content.parts.map(([name, mb]) => `${name} ${mb}`).join(", ")}`);
  return content;
};
async function battle(map) {
  const address = `${base}/?phone=1&next=1&automove=1&map=${map}${extra}`;
  if (page.url().startsWith(base)) {
    // As the results screen goes on to the next battle.
    await page.evaluate((to) => {
      addEventListener("pagehide", (e) => sessionStorage.setItem("kept", String(e.persisted)));
      setTimeout(() => location.assign(to), 100);
    }, address);
    await delay(3000);
    console.log(`NEXT ${map}: the last page was kept for Back: ${await page.evaluate(() => sessionStorage.getItem("kept"))}`);
  } else await page.goto(address);
  const began = Date.now();
  let peak = 0;
  for (;;) {
    const state = await page
      .evaluate(() => {
        const c = document.querySelector(".loading-cover");
        return c?.classList.contains("ready") ? "ready" : c?.classList.contains("failed") ? c.textContent : "";
      })
      .catch(() => "");
    peak = Math.max(peak, held("WebContent").mb);
    if (state === "ready") break;
    if (state || Date.now() - began > 480_000) throw Error(`Never loaded: ${state}`);
    await delay(1000);
  }
  const first = say(`loaded in ${Math.round((Date.now() - began) / 1000)} s, at most ${peak} MB meanwhile`);
  if (!first.parts.length) console.log(first.told.slice(0, 4000));
  await page.evaluate(() => document.querySelector(".cover-go").click());
  const start = Date.now();
  let next = 15;
  while (onMac && Date.now() - start < Number(minutes) * 60_000) {
    await delay(1000);
    const seconds = (Date.now() - start) / 1000;
    if (seconds < next) continue;
    next += 30;
    const s = await page.evaluate(() => {
      if (document.body.classList.contains("intro-on"))
        document.querySelector("#game").dispatchEvent(new MouseEvent("mousedown", { button: 0, bubbles: true }));
      const s = window.__matchState?.(),
        p = window.__battle?.()?.game.localPlayer;
      return {
        tick: s?.tick,
        phase: s?.phase,
        graphics: Math.round((s?.vram ?? 0) / 1e6),
        walked: p && [Math.round(p.x), Math.round(p.z)],
        deaths: p?.deaths,
      };
    });
    say(`${Math.round(seconds)} s`, JSON.stringify(s));
  }
}
try {
  await battle(map);
  if (after) await battle(after);
  console.log(`MOST ${map}: ${most} MB`);
} catch (error) {
  console.log(`STOPPED: ${error}`);
  process.exitCode = 1;
}
await browser.close();
