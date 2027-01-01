// Plays the phone version (?phone=1, src/phone/) by touch: opens its page,
// loads the battle, skips the way in, walks, looks round, changes guns, aims, fires, pauses
// and goes on. Fails on a script error or a control that does nothing.
//
//   node tools/phone-check.mjs [--upright]     an iPhone's screen and touches in Chromium
//   node tools/phone-check.mjs --android [--upright]   the same with an Android phone's
//   node tools/phone-check.mjs --emulator      Chrome on a running Android emulator (or a phone on a cable): the whole screen,
//                                              sideways, and the loaded battle, for the emulator's own graphics
//                                              driver hangs or dies while a battle is drawn
//   node tools/phone-check.mjs --safari        Safari on a Mac, at a phone's size
//   node tools/phone-check.mjs --simulator     Safari on Apple's iPhone simulator (macOS with Xcode): only as far
//                                              as the loaded battle, for its graphics driver (SimMetalHost, which no
//                                              real phone has) dies once the battle is drawn
//
// --auto tries the "Auto move" switch instead (src/auto-walk.ts): it starts off, and he goes by himself while it is on.
// --auto-on comes in with it on already, as from the results of a battle where it was.
// --map fort-vaux (or zeppelin, sawmill) picks that battle on the first page; without it, Railhead.
// --link puts that battle in the address too, for one the page offers only to whoever has its link (souville).
// --map zeppelin-mission or flanders-sky-mission picks a mission, and looks at which buttons it leaves.
// --guns (with --map st-eloi) raises the field glasses, puts them away, and opens and closes the map.
// --settings changes side, class, bots and size on the first page, and looks for them in the battle (Railhead's sizes).
// --class medic (or another kit) picks that class first: Swap is there for one with a pistol, and gone for the others.
// Needs a build served at PHONE_URL (default http://127.0.0.1:4173, `npm run preview`).
// Pictures and phone.json go to playtest-artifacts/phone/. Neither says how fast
// a real phone is: the simulator uses the Mac's own chips.
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const base = process.env.PHONE_URL ?? "http://127.0.0.1:4173",
  simulator = process.argv.includes("--simulator"),
  android = process.argv.includes("--android"),
  emulator = process.argv.includes("--emulator"),
  mac = process.argv.includes("--safari"),
  upright = process.argv.includes("--upright"),
  autoOn = process.argv.includes("--auto-on"),
  map = process.argv.includes("--map") ? process.argv[process.argv.indexOf("--map") + 1] : undefined,
  kit = process.argv.includes("--class") ? process.argv[process.argv.indexOf("--class") + 1] : undefined,
  /** What --settings picks: nothing the page starts with. */
  chosen = { side: "red", class: "medic", bots: "veteran", size: "10" },
  out = "playtest-artifacts/phone";
await mkdir(out, { recursive: true });
const errors = [],
  facts = {
    where: simulator
      ? "Safari on the iPhone simulator"
      : mac
        ? "Safari on a Mac"
        : emulator
          ? "Chrome on an Android emulator"
          : `Chromium with an ${android ? "Android phone" : "iPhone"}'s screen`,
    upright,
  };

/** Android's own Chrome, driven over the cable (adb). The page comes through it too, so that it counts as local. */
async function onAndroid() {
  const { _android } = await import("playwright-core");
  const [device] = await _android.devices();
  if (!device) throw Error("No Android device: adb devices lists none");
  execFileSync("adb", ["reverse", `tcp:${new URL(base).port}`, `tcp:${new URL(base).port}`]);
  device.setDefaultTimeout(120_000);
  facts.android = (await device.shell("getprop ro.build.version.release")).toString().trim();
  const context = await device.launchBrowser();
  context.setDefaultTimeout(120_000);
  return touched(context, context.pages()[0] ?? (await context.newPage()), async () => {
    await context.close();
    await device.close();
  });
}

/** Chromium made to look like a phone; for an iPhone, with what those lack taken away. */
async function emulated() {
  const { launchBrowser } = await import("./browser-launch.mjs"),
    { devices } = await import("playwright-core");
  const browser = await launchBrowser("chromium", {
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"],
  });
  const { userAgent } = devices[android ? "Pixel 7" : "iPhone 15"];
  const [width, height] = upright ? [393, 852] : [852, 393];
  const context = await browser.newContext({
    viewport: { width, height },
    userAgent,
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  if (!android)
    await page.addInitScript(() => {
      delete Element.prototype.requestPointerLock;
      delete Document.prototype.exitPointerLock;
      delete Element.prototype.requestFullscreen;
      delete window.requestIdleCallback;
    });
  return touched(context, page, () => browser.close());
}

/** A Chromium page under two thumbs. */
async function touched(context, page, close) {
  page.on("pageerror", (e) => errors.push(e.message));
  const touch = await context.newCDPSession(page);
  const send = (type, points) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  return {
    // A software picture is slow: a quarter of the pixels leaves time for the controls.
    query: "&pixels=25&shadows=0",
    goto: (url) => page.goto(url),
    run: (fn, arg) => page.evaluate(fn, arg),
    async slide(from, to, holdMs) {
      await send("touchStart", [from]);
      for (let i = 1; i <= 8; i++)
        await send("touchMove", [[from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8]]);
      await delay(holdMs);
      await send("touchEnd", []);
    },
    shot: (name) => page.screenshot({ path: `${out}/${name}.png` }),
    memory: () => undefined,
    close,
  };
}

async function simulated() {
  const { launchSafari } = await import("./safari-page.mjs");
  const browser = await launchSafari(mac ? {} : { platformName: "iOS", "safari:useSimulator": true, "safari:deviceType": "iPhone" });
  const page = await browser.newPage(mac ? { viewport: { width: 852, height: 393 } } : {});
  page.on("pageerror", (e) => errors.push(e.message));
  // Safari's driver can put a finger down there but, on GitHub's busy Macs, not
  // lift it in time for a tap. So the page is told of each touch as events.
  const touch = (type, [x, y], start) =>
    page.evaluate(
      (o) => {
        const at = document.elementFromPoint(o.start[0], o.start[1]) ?? document.body,
          about = {
            bubbles: true,
            cancelable: true,
            composed: true,
            pointerId: 7,
            pointerType: "touch",
            isPrimary: true,
            clientX: o.x,
            clientY: o.y,
          };
        at.dispatchEvent(new PointerEvent(o.type, about));
        if (o.type === "pointerup" && Math.hypot(o.x - o.start[0], o.y - o.start[1]) < 8)
          (at.closest("button") ?? at).dispatchEvent(
            new MouseEvent("click", { bubbles: true, cancelable: true, clientX: o.x, clientY: o.y }),
          );
      },
      { type, x, y, start },
    );
  return {
    query: process.env.PHONE_QUERY || (mac ? "&pixels=50&shadows=0" : ""),
    goto: (url) => page.goto(url),
    run: (fn, arg) => page.evaluate(fn, arg),
    async slide(from, to, holdMs) {
      await touch("pointerdown", from, from);
      if (from !== to) await touch("pointermove", to, from);
      await delay(holdMs);
      await touch("pointerup", to, from);
    },
    shot: (name) => page.screenshot({ path: `${out}/${name}.png` }),
    /** What each of Safari's processes holds, in MB, as iOS itself counts it. */
    memory() {
      const lines = execFileSync("ps", ["-axo", "pid=,comm="], { encoding: "utf8" })
        .split("\n")
        .filter((l) => (mac || /CoreSimulator|simruntime/i.test(l)) && /WebKit\.(WebContent|GPU)/.test(l));
      const held = {};
      for (const line of lines) {
        const [, pid, name] = line.match(/^\s*(\d+)\s+(.*)$/) ?? [];
        try {
          const told = execFileSync("footprint", [pid], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
          held[`${name.split("/").at(-1)} ${pid}`] = told.match(/Footprint:\s*([^\n(]+)/i)?.[1].trim() ?? "?";
        } catch {
          held[`${name.split("/").at(-1)} ${pid}`] = "?";
        }
      }
      return held;
    },
    close: () => browser.close(),
  };
}

/**
 * What iOS and WebKit say about a page that died: crash reports, and who ended it.
 * True when it was the simulator's own graphics driver.
 */
async function whyItDied() {
  const { readdir, readFile, stat } = await import("node:fs/promises");
  let driver = false;
  const folder = `${process.env.HOME}/Library/Logs/DiagnosticReports`;
  for (const name of await readdir(folder).catch(() => [])) {
    const path = `${folder}/${name}`;
    if (!name.endsWith(".ips") || !/WebKit|WebContent|Safari/.test(name) || Date.now() - (await stat(path)).mtimeMs > 20 * 60_000) continue;
    const text = await readFile(path, "utf8"),
      told = JSON.parse(text.slice(text.indexOf("\n")));
    driver ||= /SimMetalHost/.test(JSON.stringify(told.termination ?? ""));
    const thread = told.threads?.find((t) => t.triggered) ?? told.threads?.[0];
    console.log("CRASH", name, JSON.stringify({ exception: told.exception, termination: told.termination, asi: told.asi }).slice(0, 1500));
    console.log(
      (thread?.frames ?? [])
        .slice(0, 25)
        .map((f) => `  ${told.usedImages?.[f.imageIndex]?.name} ${f.symbol ?? f.imageOffset}`)
        .join("\n"),
    );
  }
  const about =
    '(process CONTAINS "Safari" OR process CONTAINS "WebKit") AND (eventMessage CONTAINS[c] "terminated" OR eventMessage CONTAINS[c] "crash" OR eventMessage CONTAINS[c] "memory limit" OR eventMessage CONTAINS[c] "unresponsive" OR eventMessage CONTAINS[c] "context lost") AND NOT eventMessage CONTAINS "ackground"';
  const log = execFileSync(
    "xcrun",
    ["simctl", "spawn", "booted", "log", "show", "--last", "4m", "--style", "compact", "--predicate", about],
    {
      encoding: "utf8",
      maxBuffer: 1e8,
      timeout: 90_000,
    },
  );
  console.log(
    `LOG\n${log
      .split("\n")
      .slice(-60)
      .map((l) => l.slice(0, 400))
      .join("\n")}`,
  );
  return driver;
}

/**
 * What Android says about a page that died: who ended it, and the memory there was.
 * True when it was the graphics process, which on an emulator is the emulator's driver.
 */
async function whyAndroidEndedIt() {
  const adb = (...args) => execFileSync("adb", args, { encoding: "utf8", maxBuffer: 1e8, timeout: 60_000 });
  const log = adb("logcat", "-d");
  await writeFile(`${out}/logcat.txt`, log);
  const telling =
    /lowmemorykiller|lmkd|am_kill|Killing|died|FATAL|F DEBUG|ANR in|Out ?Of ?Memory|chromium.*(ERROR|FATAL)|cr_ChildProcess|GPU process|watchdog|crashpad|signal \d|swiftshader|goldfish|gralloc|EGL_|GL_/i;
  console.log(
    `LOG\n${log
      .split("\n")
      .filter((l) => telling.test(l) && !/OomAdjuster|lmkd/.test(l))
      .slice(-60)
      .map((l) => l.slice(0, 300))
      .join("\n")}`,
  );
  console.log(adb("shell", "head -5 /proc/meminfo; dumpsys meminfo | grep -iE 'chrome|Used RAM|Free RAM' | head -20"));
  return /GPU process exited unexpectedly/.test(log);
}

const phone = await (simulator || mac ? simulated() : emulator ? onAndroid() : emulated());
/** Asks the page something, again when a busy page let the first asking lapse. */
const ask = async (fn, arg) => {
  for (let left = 5; ; left--) {
    try {
      return await phone.run(fn, arg);
    } catch (error) {
      if (!left || error?.name !== "TimeoutError") throw error;
    }
  }
};
const until = async (what, fn, ms = 120_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await ask(fn)) return;
    await delay(300);
  }
  throw Error(`Timed out: ${what}`);
};
const middle = (selector) =>
  ask((s) => {
    const r = document.querySelector(s)?.getBoundingClientRect();
    return r?.width ? [r.x + r.width / 2, r.y + r.height / 2] : null;
  }, selector);
const tap = async (selector, holdMs = 60) => {
  const at = await middle(selector);
  if (!at) throw Error(`Nothing to tap at ${selector}`);
  await phone.slide(at, at, holdMs);
};
const state = () =>
  ask(() => ({
    ...window.__matchState(),
    ammo: document.querySelector("#ammo strong")?.textContent ?? "",
    weapon: window.__battle()?.game.localPlayer.weaponId ?? "",
    rate: document.querySelector(".touch-rate")?.textContent ?? "",
    stick: !document.querySelector(".touch-stick").hidden,
    aiming: !!document.querySelector('[data-press="aim"].lit'),
    place: document.querySelector("#labels")?.textContent.replace(/\s+/g, " ") ?? "",
    yaw: window.__battle()?.yaw,
    throwing: !!window.__battle()?.game.localPlayer.throwAction,
    bombs: window.__battle()?.game.localPlayer.grenades,
    walking: Math.hypot(window.__battle()?.game.localPlayer.vx, window.__battle()?.game.localPlayer.vz) > 1,
  }));
const must = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) errors.push(what);
};

try {
  play: {
    await phone.goto(`${base}/?phone=1${phone.query}${autoOn ? "&automove=1" : ""}${process.argv.includes("--link") ? `&map=${map}` : ""}`);
    await until("the phone's page", () => !!document.querySelector(".phone-go"), simulator || emulator ? 180_000 : 40_000);
    facts.device = await phone.run(() => {
      const gl = document.createElement("canvas").getContext("webgl2"),
        told = gl?.getExtension("WEBGL_debug_renderer_info");
      return {
        agent: navigator.userAgent,
        size: [innerWidth, innerHeight, devicePixelRatio],
        graphics: gl ? String(gl.getParameter(told ? told.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "no WebGL 2",
        largest: gl?.getParameter(gl.MAX_TEXTURE_SIZE),
        mouse: "requestPointerLock" in Element.prototype,
        wholeScreen: "requestFullscreen" in Element.prototype,
      };
    });
    console.log(JSON.stringify(facts.device));
    if (map) {
      await tap(`[data-map="${map}"]`);
      await delay(300);
      must(await phone.run((id) => !!document.querySelector(`[data-map="${id}"][aria-pressed="true"]`), map), `${map} is picked`);
    }
    await phone.shot("1-start");
    if (process.argv.includes("--settings") || kit) {
      const inShort = () => phone.run(() => document.querySelector(".phone-settings summary span").textContent);
      const scrolledTo = (selector) => phone.run((s) => document.querySelector(s).scrollIntoView({ block: "center" }), selector);
      await scrolledTo(".phone-settings summary");
      await tap(".phone-settings summary");
      await delay(300);
      await phone.shot("1-settings");
      for (const [set, value] of Object.entries(kit ? { class: kit } : chosen)) {
        const at = `[data-set="${set}"][data-value="${value}"]`;
        await scrolledTo(at);
        await tap(at);
        await delay(150);
        must(await phone.run((s) => document.querySelector(s).getAttribute("aria-pressed") === "true", at), `${set} ${value} is picked`);
      }
      facts.settings = await inShort();
      await phone.shot("1-settings-picked");
    }
    // What the page hears of a touch, for when one goes astray.
    await phone.run(() => {
      window.__heard = [];
      for (const type of ["touchstart", "touchend", "touchcancel", "pointerdown", "pointerup", "pointercancel", "click"])
        addEventListener(
          type,
          (e) => window.__heard.push(`${type} ${Math.round(e.clientX ?? 0)},${Math.round(e.clientY ?? 0)} ${e.target?.className ?? ""}`),
          true,
        );
    });
    const began = Date.now();
    await phone.run(() => document.querySelector(".phone-go").scrollIntoView());
    await tap(".phone-go");
    await delay(3000);
    facts.firstTap = await phone.run(() => ({
      heard: window.__heard.slice(0, 12),
      cover: !!document.querySelector(".loading-cover"),
      page: document.body.innerText.slice(0, 300),
    }));
    console.log(JSON.stringify(facts.firstTap));
    if (emulator) {
      await until("the whole screen, sideways", () => !!document.fullscreenElement && innerWidth > innerHeight, 60_000);
      must(true, "Play takes the whole screen and turns it sideways");
    }
    await until(
      "the battle to load",
      () => !!document.querySelector(".loading-cover.ready, .loading-cover.failed"),
      simulator || emulator ? 480_000 : 240_000,
    );
    facts.loadSeconds = (Date.now() - began) / 1000;
    facts.memoryLoaded = phone.memory();
    must(!(await phone.run(() => !!document.querySelector(".loading-cover.failed"))), `loaded in ${facts.loadSeconds} s`);
    await phone.shot("2-ready");
    if (simulator || emulator) break play;
    await tap(".cover-go");
    await until("the way in", () => window.__matchState().started, 30_000);
    await until("the touch controls", () => document.querySelector(".touch-play")?.hidden === false, 30_000);
    await delay(2000);
    await phone.shot("3-way-in");
    facts.wholeScreen = await phone.run(() => ({ on: !!document.fullscreenElement, size: [innerWidth, innerHeight] }));
    const [w, h] = facts.wholeScreen.size;
    await phone.slide([w * 0.6, h * 0.5], [w * 0.6, h * 0.5], 30);
    await until(
      "the battle",
      () => !document.body.classList.contains("intro-on") && window.__matchState().tick > window.__matchState().standTo,
    );
    await delay(500);
    await phone.shot("4-battle");
    // Safari on GitHub's Macs can't copy from or show any canvas, even an empty one
    // (2026-12-29: ordinary battles are as blank there), so only Chromium answers for the picture.
    if (!mac) {
      facts.colours = await phone.run(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => {
              const small = document.createElement("canvas"),
                ink = small.getContext("2d"),
                seen = new Set();
              ink.drawImage(document.querySelector("#game"), 0, 0, 48, 24);
              const { data } = ink.getImageData(0, 0, 48, 24);
              for (let i = 0; i < data.length; i += 4) seen.add(`${data[i] >> 4},${data[i + 1] >> 4},${data[i + 2] >> 4}`);
              done(seen.size);
            }),
          ),
      );
      must(facts.colours > 8, `the battle is drawn (${facts.colours} colours)`);
    }
    if (map?.endsWith("-mission")) {
      const shown = () =>
        phone.run(() =>
          [...document.querySelectorAll(".touch-play [data-press]")].filter((b) => b.checkVisibility()).map((b) => b.dataset.press),
        );
      const plane = map.startsWith("flanders");
      await delay(500);
      const buttons = await shown();
      must(!(await phone.run(() => document.querySelector("[data-auto]").checkVisibility())), "no Auto move in a mission");
      must(buttons.includes("fire") && buttons.includes("swap"), "Fire and Swap are there");
      must(!buttons.includes("crouch") && !buttons.includes("melee"), `nothing that does nothing in the air (${buttons.join(", ")})`);
      if (plane) {
        const covered = await phone.run(() => {
          const boxes = (s) => [...document.querySelectorAll(s)].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect());
          return boxes(".fl-dials, .fl-guns").some((a) =>
            boxes(".touch-main .touch-button").some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom),
          );
        });
        must(!covered, "no button stands on the plane's dials");
        await tap('[data-press="swap"]');
        await until("the rear gun", () => !!document.querySelector('[data-press="reload"]')?.checkVisibility(), 15_000);
        must(true, "Swap goes to the rear gun, which has Reload and Use");
        await phone.shot("5-rear-gun");
      }
      break play;
    }
    if (process.argv.includes("--settings")) {
      const now = await phone.run(() => {
        const { game } = window.__battle(),
          p = game.localPlayer;
        return {
          side: p.team,
          class: p.loadout,
          size: game.players.length / 2,
          bots: new URLSearchParams(location.search).get("difficulty"),
        };
      });
      must(
        now.side === chosen.side && now.class === chosen.class && now.size === Number(chosen.size) && now.bots === chosen.bots,
        `the battle is the one set (${facts.settings}: ${JSON.stringify(now)})`,
      );
      // The controls are the other runs' work: against hard bots he may fall while they are tried.
      break play;
    }
    const seen = (id) => phone.run((s) => !!document.querySelector(s)?.checkVisibility(), `.touch-main [data-press="${id}"]`);
    const asked = () =>
      phone.run(() => /USE/.test([...document.querySelectorAll("#capture, .hud-prompts, #health small")].map((e) => e.textContent).join()));
    if (!(await asked())) must(!(await seen("interact")), "Use is gone while there is nothing to use");
    let was = await state();
    if (autoOn) {
      must(
        await phone.run(() => document.querySelector("[data-auto]").getAttribute("aria-pressed") === "true"),
        "Auto move is on from the start",
      );
      await until("the sign that he goes by himself", () => document.querySelector(".touch-auto-on").checkVisibility(), 15_000);
      await until(
        "him to walk by himself",
        () => Math.hypot(window.__battle().game.localPlayer.vx, window.__battle().game.localPlayer.vz) > 1,
        30_000,
      );
      must(true, "he walks by himself, and the sign says so");
      await phone.shot("5-auto-on");
      break play;
    }
    if (process.argv.includes("--guns")) {
      const more = async (id) => {
        await tap("[data-more]");
        await delay(300);
        await tap(`.touch-more [data-press="${id}"]`);
      };
      await more("glasses");
      await until("the field glasses", () => document.querySelector('[data-press="aim"]').textContent === "PUT AWAY", 15_000);
      await phone.shot("5-glasses");
      must(!(await seen("grenade")) && !(await seen("melee")), "through the glasses only their own buttons are there");
      await tap('[data-press="aim"]');
      await until("the glasses put away", () => document.querySelector('[data-press="aim"]').textContent === "AIM", 15_000);
      must(await seen("grenade"), "Put away lowers them, and the other buttons are back");
      await more("tactical");
      await until("the map", () => !document.querySelector("#tactical-map").classList.contains("hidden"), 15_000);
      await delay(500);
      await phone.shot("6-map");
      const out = await phone.run(() => {
        const r = document.querySelector("#tactical-map > button").getBoundingClientRect(),
          s = document.querySelector("#tactical-map .tactical-grid").getBoundingClientRect();
        return {
          in: r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth,
          field: s.left >= 0 && s.top >= 0 && s.bottom <= innerHeight,
        };
      });
      must(out.in && out.field, "the whole map and its way out are on the screen");
      await tap("#tactical-map > button");
      await until("the map to close", () => document.querySelector("#tactical-map").classList.contains("hidden"), 15_000);
      must(true, "and it closes");
      break play;
    }
    if (process.argv.includes("--auto")) {
      const signed = () => phone.run(() => document.querySelector(".touch-auto-on").checkVisibility());
      await delay(1500);
      was = await state();
      must(!was.walking && !(await signed()), "Auto move starts off");
      await tap("[data-auto]");
      must(await signed(), "switched on, the screen says so");
      await until("him to set off by himself", () => {
        const p = window.__battle().game.localPlayer;
        window.__from ??= { x: p.x, z: p.z };
        return Math.hypot(p.x - window.__from.x, p.z - window.__from.z) > 5;
      });
      must(true, "he walks with no thumb on the stick");
      await phone.shot("5-auto");
      await tap("[data-auto]");
      await delay(1500);
      was = await state();
      await delay(1500);
      must((await state()).walking === false && was.walking === false, "switched off, he stands");
      break play;
    }
    // A shot first, while he is sure to be on his feet.
    await tap('[data-press="fire"]', 150);
    await delay(700);
    let now = await state();
    must(now.ammo !== was.ammo, `Fire fires (${was.ammo} -> ${now.ammo})`);
    await until("Reload, now that a round is gone", () => !!document.querySelector('[data-press="reload"]').checkVisibility(), 20_000);
    was = now;
    // From where the right thumb rests, which no button may cover.
    await phone.slide([w - 100, h - 100], [w - 210, h - 100], 100);
    await delay(400);
    must((await state()).yaw !== was.yaw, "the right thumb turns the view");
    was = await state();
    await phone.slide([w * 0.2, h * 0.75], [w * 0.2, h * 0.75 - 80], 1600);
    now = await state();
    must(now.place !== was.place, "the left thumb walks");
    must(!now.stick, "the stick goes when the thumb lifts");
    await phone.shot("5-walked");
    const bomb = await middle('[data-press="grenade"]');
    if (bomb) {
      was = await state();
      await phone.slide(bomb, [bomb[0] - 90, bomb[1] - 20], 100);
      await delay(400);
      now = await state();
      must(now.yaw !== was.yaw, "a thumb that lands on a button and slides turns the view");
      must(!now.throwing && now.bombs === was.bombs, "and doesn't press it");
    }
    const carried = await phone.run(() => {
      const p = window.__battle().game.localPlayer;
      return {
        class: p.loadout,
        up: p.hp > 0 && !p.downed,
        two: !!p.inventory?.sidearm && !["emplacement", "mortar", "spy"].includes(p.loadout),
      };
    });
    const swap = !!(await middle('[data-press="swap"]'));
    if (carried.up)
      must(
        swap === carried.two,
        `Swap is ${swap ? "there" : "gone"} for ${carried.class}, who ${carried.two ? "has" : "hasn't"} a second gun`,
      );
    if (swap && (await middle('[data-press="aim"]'))) {
      was = await state();
      await tap('[data-press="swap"]');
      await delay(900);
      now = await state();
      if (await middle('[data-press="aim"]')) must(now.weapon !== was.weapon, `Swap draws the other gun (${was.weapon} -> ${now.weapon})`);
      await tap('[data-press="swap"]');
      await delay(900);
    }
    if (await middle('[data-press="aim"]')) {
      await tap('[data-press="aim"]');
      await delay(700);
      // Shot meanwhile, he aims no more.
      if (await middle('[data-press="aim"]')) must((await state()).aiming, "Aim aims");
      await phone.shot("6-aim");
    }
    await tap("[data-more]");
    await delay(300);
    await phone.shot("7-more");
    await tap('[data-press="pause"]');
    await delay(700);
    must((await state()).paused, "Pause pauses");
    await phone.shot("8-pause");
    await tap("#primary");
    await delay(mac ? 6000 : 1500);
    now = await state();
    must(!now.paused, "Resume goes on");
    facts.rate = now.rate;
    facts.graphicsMemoryMB = Math.round(now.vram / 1e6);
    facts.worker = now.worker && !now.workerGaveOut;
    facts.memoryPlaying = phone.memory();
  }
} catch (error) {
  errors.push(String(error));
  await phone.shot("failed").catch(() => {});
  const driverDied =
    (simulator || emulator) && (await (simulator ? whyItDied() : whyAndroidEndedIt()).catch((e) => console.log(String(e).slice(0, 500))));
  if (driverDied) {
    // No phone has that driver, so its end says nothing about the game: what passed until then stands.
    facts.endedBy = `the ${simulator ? "simulator" : "emulator"}'s graphics driver`;
    errors.pop();
    console.log(`Stopped early: ${facts.endedBy} died`);
  }
  facts.cover = await phone.run(() => document.querySelector(".loading-cover")?.textContent ?? "").catch(() => "");
}
await phone.close();
facts.errors = errors;
await writeFile(`${out}/phone.json`, JSON.stringify(facts, null, 2));
console.log(JSON.stringify(facts, null, 2));
process.exitCode = errors.length ? 1 : 0;
