// Plays a stranger's first battle, before every full release: the website as
// someone new finds it, a class picked, a battle fought with the keys and the
// mouse, artillery called, a death, coming back as another class, the final
// whistle, the results and the next battle. A picture is taken at each step,
// and the first step that doesn't happen fails the check.
//
// The playable check stops five seconds after the whistle and the nightly
// play-through is led by the game's own bot, so nothing pressed the keys a
// player presses. Here every action is a real key, click or mouse movement.
// The battle goes by the check's own clock (tools/held-clock.mjs), so one
// build always gives one battle, on a slow machine too.
// The one thing the check reads from inside is where to look (window.__battle,
// src/app/intro.ts), as a player's eyes would tell him.
//
//   node tools/first-battle.mjs [outDir]     on a build (npm run build)
//   PLAY_BROWSER=chrome|chromium             Chrome only: Safari's driver can't hold the mouse
//   BROWSER_GPU=1                            on a Mac: draws on its graphics chip
//   FIRST_BATTLE_WINDOW=480x300              a smaller window in battle, where there is none
//   FIRST_BATTLE_BLIND=1                     draws nothing, for a machine with no graphics chip
//   FIRST_BATTLE_CHANCE=3                    another battle than the one the game deals
//   FIRST_BATTLE_TRACE=file                  every look he takes, to compare two runs
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { glArgs } from "./browser-gl.mjs";
import { launchBrowser } from "./browser-launch.mjs";
import { closeBrowser, watchForFreeze } from "./frozen-page.mjs";
import { heldClock } from "./held-clock.mjs";

const outDir = process.argv[2] ?? "playtest-artifacts/first-battle";
const port = Number(process.env.PLAY_PORT ?? 4183);
const browserName = process.env.PLAY_BROWSER ?? "chromium";
const [width, height] = (process.env.FIRST_BATTLE_WINDOW ?? "1280x720").split("x").map(Number);
const origin = `http://127.0.0.1:${port}/`;
const loadLimitMs = 180_000;
// Seconds of battle each part may take. All of it fits in the battle's eight minutes.
const limits = { walk: 30, fight: 90, guns: 200, die: 60, comeBack: 12 };
/** How far the view turns for a pixel of mouse travel (src/app/input.ts). */
const turnPerPixel = { eyes: 0.002, sights: 0.0013, glasses: 0.0008 };

const preview = spawn(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort", "--base", "/"],
  { stdio: "ignore" },
);
const answers = () =>
  fetch(origin)
    .then((r) => r.ok)
    .catch(() => false);
for (let tries = 0; !(await answers()); tries++) {
  if (tries > 120) throw Error("The production preview never answered");
  await delay(500);
}

/** In the page: what the player sees, as numbers. */
function eyes() {
  const state = window.__matchState?.(),
    battle = window.__battle?.();
  if (!state?.started || !battle) return undefined;
  const { game, yaw, pitch, glasses } = battle,
    p = game.localPlayer,
    height = (q) => (q.prone ? 0.4 : q.downed ? 0.45 : q.crouched ? 1.1 : 1.65),
    far = (q) => Math.hypot(q.x - p.x, q.z - p.z);
  const to = (at, y) => {
    const turn = Math.atan2(at.x - p.x, p.z - at.z) - yaw;
    return {
      turn: Math.atan2(Math.sin(turn), Math.cos(turn)),
      up: Math.atan2(y - p.y - height(p), far(at)) - pitch,
      metres: far(at),
    };
  };
  const eye = { x: p.x, y: p.y + height(p), z: p.z };
  const enemy = game.players
    .filter((q) => q.team !== p.team && q.hp > 0 && !q.downed && q.tank === undefined && far(q) < 110)
    .sort((a, b) => far(a) - far(b))
    .find((q) => game.collision.ray(eye, { x: q.x, y: q.y + height(q) - 0.35, z: q.z }) > 0.99);
  const flag = game.sectors.filter((s) => s.owner !== p.team).sort((a, b) => far(a) - far(b))[0];
  const banner = document.getElementById("artillery-banner"),
    mission = game.artillery.missions.find((m) => m.actor === p.id);
  return {
    ...state,
    alive: p.hp > 0,
    downed: !!p.downed,
    x: p.x,
    z: p.z,
    pitch,
    kit: p.loadout,
    ammo: p.ammo,
    reserve: p.reserve,
    everyone: game.players.reduce((a, q) => a + q.x * 3 + q.z + q.hp, 0),
    kills: p.kills,
    deaths: p.deaths,
    captures: p.captures,
    enemy: enemy && to(enemy, enemy.y + height(enemy) - 0.35),
    flag: flag && to(flag, p.y + height(p)),
    glasses,
    gunsReady: game.tick >= game.artillery.readyAt[p.team] && !game.artillery.missions.some((m) => m.team === p.team),
    mission: mission && { id: mission.id, shells: mission.launched },
    banner: banner && !banner.hidden ? banner.textContent : "",
    notice: document.querySelector(".lost-graphics")?.textContent.trim().slice(0, 80),
    deathCard: document.querySelector(".death-card")?.textContent ?? "",
  };
}

const problems = [],
  notes = [],
  steps = [],
  log = [];
const started = Date.now();
let page,
  clock,
  cardLost = false;

/** One thing a new player does. It throws when it doesn't happen; the picture shows the screen just after. */
async function step(name, run) {
  const from = Date.now(),
    file = `${String(steps.length + 1).padStart(2, "0")}-${name.toLowerCase().replace(/[^a-z]+/g, "-")}.jpg`,
    entry = { name, picture: file, ok: false };
  steps.push(entry);
  try {
    entry.said = (await run()) ?? "";
    entry.ok = true;
  } finally {
    entry.seconds = Math.round((Date.now() - from) / 1000);
    await page.screenshot({ type: "jpeg", quality: 80, path: join(outDir, file) }).catch(() => (entry.picture = ""));
    console.log(`${entry.ok ? "ok  " : "FAIL"} ${name} (${entry.seconds} s) ${entry.said ?? ""}`);
  }
}

/** The player's hands: which keys and buttons are down, and where the mouse has got to. */
const hands = {
  keys: new Set(),
  aiming: false,
  mouse: { x: width / 2, y: height / 2 },
  async hold(...wanted) {
    for (const key of [...this.keys])
      if (!wanted.includes(key)) {
        this.keys.delete(key);
        await page.keyboard.up(key);
      }
    for (const key of wanted)
      if (!this.keys.has(key)) {
        this.keys.add(key);
        await page.keyboard.down(key);
      }
  },
  async aim(on) {
    if (on === this.aiming) return;
    this.aiming = on;
    await (on ? page.mouse.down({ button: "right" }) : page.mouse.up({ button: "right" }));
  },
  async rest() {
    await this.hold();
    await this.aim(false);
  },
  /** Turns the view; the page has the mouse, so it only counts how far it moved. */
  async look(turn, up, perPixel) {
    this.mouse.x += turn / perPixel;
    this.mouse.y -= up / perPixel;
    await page.mouse.move(this.mouse.x, this.mouse.y);
  },
  async shoot() {
    await page.mouse.down();
    await clock.pass(66);
    await page.mouse.up();
  },
};

// Every look he takes, added up: two runs of one build play one battle, and say so with one number.
let looks = 0;
const sum = createHash("sha256");
async function see() {
  const now = await page.evaluate(eyes);
  if (now?.phase === "playing" && clock.held) {
    looks++;
    sum.update(`${now.tick} ${now.x} ${now.z} ${now.ammo} ${now.kills} ${now.deaths} ${now.everyone};`);
  }
  if (process.env.FIRST_BATTLE_TRACE && now)
    await appendFile(
      process.env.FIRST_BATTLE_TRACE,
      `${now.tick} ${now.x} ${now.z} ${now.ammo} ${now.kills} ${now.deaths} ${now.everyone}\n`,
    );
  return now;
}

/** Walks to the nearest flag that isn't his, round what is in the way. */
const walker = { x: 0, z: 0, tick: 0, side: "KeyA", aside: 0 };
async function walk(now) {
  await hands.aim(false);
  if (!now.flag || now.flag.metres < 5) return hands.hold();
  await hands.look(now.flag.turn, -now.pitch, turnPerPixel.eyes);
  if (now.tick - walker.tick > 40) {
    if (Math.hypot(now.x - walker.x, now.z - walker.z) < 1.2 && hands.keys.has("KeyW")) {
      // Over it if it is low, or else along it.
      await page.keyboard.press("Space");
      walker.side = walker.side === "KeyA" ? "KeyD" : "KeyA";
      walker.aside = now.tick + 45;
    }
    Object.assign(walker, { x: now.x, z: now.z, tick: now.tick });
  }
  await hands.hold("KeyW", "ShiftLeft", ...(now.tick < walker.aside ? [walker.side] : []));
}

const tally = { shots: 0, reloads: 0, ammo: undefined };
/** Shoots whoever he sees, and otherwise goes for the flag. */
async function fight(now) {
  if (now.ammo < tally.ammo) tally.shots += tally.ammo - now.ammo;
  if (now.ammo > tally.ammo) tally.reloads++;
  tally.ammo = now.ammo;
  if (now.ammo === 0 && now.reserve > 0) await page.keyboard.press("KeyR");
  // Nobody in sight, or nothing left to fire: on to the flag.
  if (!now.enemy || !(now.ammo || now.reserve)) return walk(now);
  await hands.hold();
  await hands.aim(true);
  const { turn, up, metres } = now.enemy;
  await hands.look(turn, up, turnPerPixel.sights);
  // A man is half a metre wide.
  if (Math.hypot(turn, up) < 0.35 / Math.max(3, metres) + 0.004 && now.ammo > 0) await hands.shoot();
}

/**
 * Something else on the computer took the window's focus (a message from
 * macOS): the battle is meant to pause, and he presses Resume. A pause for any
 * other reason is a failure.
 */
async function resumeAfterLostFocus(what) {
  await clock.pass(500);
  const lost = await page.evaluate(() => performance.now() - (window.__lostFocus ?? -Infinity) < 3000);
  if (!lost || ++resumes > 3) throw Error(`the battle paused by itself before ${what}`);
  notes.push(`${steps.at(-1).name}: the window lost its focus, so the battle paused and he resumed it.`);
  await hands.rest();
  await page.bringToFront();
  await page.click("#primary", { timeout: 15_000 });
  await goesOn();
}
let resumes = 0;

/**
 * Plays on until `done` says something about what he sees, and returns it.
 * `seconds` are of battle; a clock that stands still is a failure of its own.
 */
async function until(what, seconds, done, act = fight) {
  let now = await see();
  const from = now?.tick ?? 0;
  let still = 0,
    tick = from;
  for (;;) {
    if (!now) throw Error(`the page left the battle for ${page.url()}`);
    const answer = await done(now);
    if (answer) return answer;
    if (now.phase === "ended") throw Error(`the battle was over before ${what}`);
    if (now.paused) {
      await resumeAfterLostFocus(what);
      still = 0;
      now = await see();
      continue;
    }
    if (now.tick !== tick) [tick, still] = [now.tick, 0];
    if (++still > 300) throw Error(`the clock stopped at tick ${now.tick} before ${what}`);
    if ((now.tick - from) / 30 > seconds) return undefined;
    // On the ground he does what the screen says: hold E to give up. Dead, he waits.
    if (now.downed) {
      await hands.aim(false);
      await hands.hold("KeyE");
    } else if (!now.alive || now.phase !== "playing") await hands.rest();
    else await act(now);
    await clock.pass(66);
    now = await see();
  }
}
/** The battle runs again after a pause. */
async function goesOn() {
  for (let frames = 0; await page.evaluate(() => window.__matchState().paused); frames++) {
    if (frames > 450) throw Error("he pressed Resume and the battle stayed paused");
    await clock.pass(33);
  }
}
const must = (value, message) => {
  if (!value) throw Error(message);
  return value;
};

/** From the click that starts a battle to the whistle, skipping the way in as most players do. */
async function toTheWhistle() {
  const from = Date.now();
  let skipped = false;
  for (;;) {
    const now = await see().catch(() => undefined);
    // The battle just fought still stands there until the next one is made.
    if (now && now.phase === "playing" && now.tick > 0) {
      if (now.paused) throw Error("the battle opened paused");
      if (!skipped) {
        skipped = true;
        await page.keyboard.press("KeyK");
      }
      if (now.tick > now.standTo + 15) return now;
    }
    if (Date.now() - from > loadLimitMs) throw Error(`no whistle after ${Math.round((Date.now() - from) / 1000)} s`);
    // A browser that kept the mouse at the click offers one button when the battle is ready.
    const go = page.getByRole("button", { name: /^Start battle/i });
    if (!now && (await go.isEnabled({ timeout: 200 }).catch(() => false))) await go.click({ timeout: 5000 }).catch(() => {});
    // Loading takes real time as well.
    if (!now) await delay(5);
    await clock.pass(33);
  }
}

/** Raises the glasses, looks about until they say the guns can fire there, and clicks. */
async function callGuns() {
  await hands.rest();
  await page.keyboard.press("KeyQ");
  await clock.pass(500);
  for (const aside of [0, 0.25, -0.25, 0.5, -0.5, 0.9, -0.9])
    for (const down of [0.04, 0.02, 0.07, 0]) {
      const now = await see();
      if (!now?.alive || now.downed || !now.glasses) return undefined;
      await hands.look((now.flag?.turn ?? 0) + aside, -down - now.pitch, turnPerPixel.glasses);
      await clock.pass(133);
      // What the glasses say under the cross: a click fires, or why it wouldn't.
      refused = await page.evaluate(() => document.querySelector(".glasses-slip .refused")?.textContent);
      if (refused) continue;
      await hands.shoot();
      for (let i = 0; i < 6; i++) {
        await clock.pass(133);
        const after = await see();
        if (after?.mission) return after;
      }
    }
  await page.keyboard.press("KeyQ");
  return undefined;
}
let refused;

async function play() {
  await step("The website", async () => {
    await page.goto(origin, { timeout: loadLimitMs });
    await page.waitForSelector("#hero-deploy:not([disabled])", { timeout: loadLimitMs });
    const button = await page.textContent("#hero-deploy");
    must(/^Play now/.test(button), `someone new is offered "${button}", not "Play now"`);
    return button;
  });
  await step("Pick a class", async () => {
    await page.click(".solo-door");
    // The battle a stranger is offered, by its shorter rules: at most eight minutes, artillery included.
    await page.click('.mode-tiles .tile[data-value="domination"]');
    await page.click('.size-tiles .tile[data-value="16"]');
    await page.click('.class-card[data-class="assault"]', { timeout: loadLimitMs });
    const shown = await page.textContent(".kit-detail h3");
    must(shown === "Assault", `picked Assault, and the page shows ${shown}`);
    return page.textContent(".strip-what");
  });
  await step("Into the battle", async () => {
    await page.click("#solo-deploy");
    await clock.hold();
    if (process.env.FIRST_BATTLE_WINDOW) await page.setViewportSize({ width, height });
    const now = await toTheWhistle();
    must(now.kit === "assault", `picked Assault, and came as ${now.kit}`);
    must(now.worker, "the battle did not run in its worker");
    tally.ammo = now.ammo;
    return `${now.duration / 30} s to play`;
  });
  await step("Walk", async () => {
    const { x, z } = await see();
    const now = must(
      await until("he had walked 10 m", limits.walk, (now) => Math.hypot(now.x - x, now.z - z) > 10 && now, walk),
      "he pressed W and got nowhere",
    );
    return `${Math.round(now.flag?.metres ?? 0)} m to the flag`;
  });
  let deaths = 0;
  await step("Fight", async () => {
    await until("his first kill", limits.fight, (now) => now.kills > 0 && tally.shots > 0 && now);
    // Whether he hits is luck, and dying first is no fault; a gun that never fires is.
    if (!tally.shots)
      must(await until("his first shot", limits.fight, () => tally.shots > 0), "he saw nobody to shoot, or his gun never fired");
    const now = await see();
    return `${tally.shots} shots, ${now.kills} kills`;
  });
  await step("Call artillery", async () => {
    let prompted = "",
      again = 0;
    const { tick } = await see();
    const called = await until("he had called the guns", limits.guns, async (now) => {
      if (/CALL ARTILLERY/.test(now.banner)) prompted ||= now.banner;
      if (!now.alive || now.downed || !now.gunsReady || /GET DOWN/.test(now.banner) || (now.enemy && now.enemy.metres < 25))
        return undefined;
      // The game tells a newcomer about the guns once he has killed somebody; he gives it a moment to.
      if (!prompted && now.tick - tick < 10 * 30) return undefined;
      // Nothing to be seen from where he stood: he goes on for a few seconds before he looks again.
      if (now.tick < again) return undefined;
      const answer = await callGuns();
      again = (await see()).tick + 4 * 30;
      return answer;
    });
    must(called, `the guns never took his call in ${limits.guns} s; the glasses last said: ${refused ?? "nothing"}`);
    if (!prompted) notes.push("The prompt to call artillery wasn't seen before he called it.");
    // Shells falling on him come first on the screen, for as long as they fall; his own call is said after them.
    const said = new Set();
    const told = must(
      await until(
        "the screen said so",
        12,
        (now) => {
          said.add(now.banner || "nothing");
          return (/COMING|LANDING/.test(now.banner) || !now.alive || now.downed) && now;
        },
        () => hands.rest(),
      ),
      `he called the guns and the screen said only: ${[...said].join(", ")}`,
    );
    if (/COMING|LANDING/.test(told.banner)) return told.banner;
    must(
      [...said].some((words) => /GET DOWN/.test(words)),
      `he called the guns, and fell before the screen said so: ${[...said].join(", ")}`,
    );
    notes.push("The enemy's shells hit him before the screen could speak of his own.");
  });
  await step("The shells land", async () => {
    const { mission } = await see();
    must(
      await until(
        "the shells fell",
        15,
        (now) => (!now.mission || now.mission.id !== mission?.id || now.mission.shells >= 6) && now,
        async (now) => {
          if (now.glasses) return hands.rest();
          await fight(now);
        },
      ),
      "the shells never fell",
    );
  });
  await step("Die", async () => {
    if ((await see()).glasses) await page.keyboard.press("KeyQ");
    // He may have fallen already; only a death from here on is watched. He runs at them without firing.
    const back = must(
      await until("he was on his feet", 15, (now) => now.alive && !now.downed && now),
      "he never came back from an earlier death",
    );
    deaths = back.deaths;
    let fell = await until("he fell", limits.die, (now) => !now.alive && now.deaths > deaths && now, walk);
    if (!fell) {
      notes.push("Nobody shot him, so he used Start over from base.");
      await hands.rest();
      await page.keyboard.press("Escape");
      await page.click("#redeploy", { timeout: 15_000 });
      fell = must(
        await until(
          "he fell",
          10,
          (now) => !now.alive && now.deaths > deaths && now,
          () => hands.rest(),
        ),
        "he never died",
      );
    }
    await hands.rest();
    must(
      await until(
        "the card came up",
        5,
        (now) => now.deathCard,
        () => hands.rest(),
      ),
      "he died and no card said how",
    );
    return (await see()).deathCard.slice(0, 120);
  });
  await step("Change class", async () => {
    await page.keyboard.press("Escape");
    await page.click("#pause-tab-kit", { timeout: 15_000 });
    await page.click('#pause-panel-kit .class-card[data-class="rifleman"]', { timeout: 15_000 });
    must((await page.textContent("#pause-panel-kit .kit-detail h3")) === "Rifleman", "the pause page didn't take Rifleman");
  });
  await step("Come back", async () => {
    await page.click("#primary");
    await goesOn();
    const now = must(await until("he came back", limits.comeBack, (now) => now.alive && now), `he was not back in ${limits.comeBack} s`);
    must(now.kit === "rifleman", `he chose Rifleman and came back as ${now.kit}`);
    tally.ammo = now.ammo;
    must(
      await until(
        "he had walked again",
        limits.walk,
        (after) => (Math.hypot(after.x - now.x, after.z - now.z) > 5 || !after.alive) && after,
        walk,
      ),
      "he came back and could not move",
    );
  });
  await step("The end of the battle", async () => {
    const { duration, tick } = await see();
    const now = must(await until("the end", (duration - tick) / 30 + 30, (now) => now.phase === "ended" && now), "the battle never ended");
    await hands.rest();
    await clock.free();
    await page.waitForSelector("#primary:not([disabled])", { timeout: 60_000 });
    const result = await page.textContent("#menu h1");
    must(/^(Victory|Defeat|Draw)$/.test(result), `the results say "${result}"`);
    must(await page.$(".honours, .round-honours"), "the results show no honours");
    return `${result} after ${Math.round(now.tick / 30)} s: ${now.kills} kills, ${now.deaths} deaths, ${now.captures} flags, ${tally.shots} shots, ${tally.reloads} reloads`;
  });
  await step("The next battle", async () => {
    const button = await page.textContent("#primary");
    must(/^(Next:|Play again)/.test(button.trim()), `the main button says "${button}"`);
    // Another battlefield is another page. Nothing can be asked of this one while it leaves, its clock least of all.
    const from = page.url(),
      gone = /^Play again/.test(button.trim())
        ? undefined
        : page.waitForURL((url) => url.href !== from, { waitUntil: "commit", timeout: 60_000 });
    await Promise.all([gone, page.click("#primary")]);
    await clock.hold();
    const now = await toTheWhistle();
    must(
      await until(
        "he had walked in it",
        limits.walk,
        (after) => (Math.hypot(after.x - now.x, after.z - now.z) > 5 || !after.alive) && after,
        walk,
      ),
      "he could not move in it",
    );
    must((await see()).worker, "the second battle did not run in its worker");
    return button.trim();
  });
}

await mkdir(outDir, { recursive: true });
const browser = await launchBrowser(browserName, {
  args: [
    ...glArgs(),
    "--mute-audio",
    ...(process.env.BROWSER_LOG ? ["--enable-logging=stderr"] : []),
    ...(process.env.CI ? [] : ["--no-sandbox"]),
  ],
});
try {
  // A fresh browser: nothing stored, nobody who has played before.
  page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  clock = await heldClock(page, Number(process.env.FIRST_BATTLE_CHANCE ?? 0));
  await watchForFreeze(page, 60_000);
  page.on("pageerror", (e) => problems.push(`page error: ${e.stack?.slice(0, 1200) ?? e.message}`));
  page.on("crash", () => problems.push("the page crashed"));
  page.on("console", (m) => {
    const text = m.text().slice(0, 1200);
    log.push(`${m.type()}: ${text}`);
    cardLost ||= /lost the graphics card/.test(text);
    if (/the picture stood still|the graphics card/.test(text)) notes.push(`${steps.at(-1)?.name}: ${text.replace("[first battle] ", "")}`);
    if (m.type() === "error" && !/GL Driver|WebGL|favicon|Failed to load resource/i.test(text)) problems.push(`console: ${text}`);
  });
  // Why a battle paused, or the mouse was let go: only the page can say.
  if (process.env.FIRST_BATTLE_BLIND)
    await page.addInitScript(() => {
      const nothing = () => {};
      for (const draw of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced", "drawRangeElements"])
        WebGL2RenderingContext.prototype[draw] = nothing;
    });
  await page.addInitScript(() => {
    const say = (what) => console.info(`[first battle] ${what} at tick ${window.__matchState?.().tick}`);
    document.addEventListener("pointerlockchange", () => say(document.pointerLockElement ? "has the mouse" : "let the mouse go"), true);
    document.addEventListener("pointerlockerror", () => say("was refused the mouse"), true);
    document.addEventListener("visibilitychange", () => say(`is ${document.visibilityState}`), true);
    addEventListener(
      "blur",
      (e) => {
        if (e.target !== window) return;
        window.__lostFocus = performance.now();
        say("lost focus");
      },
      true,
    );
    addEventListener(
      "webglcontextlost",
      () => {
        const g = window.__battle?.()?.game;
        say(
          `lost the graphics card (${JSON.stringify({ moment: g?.moment, craters: g?.craters?.length, vram: window.__matchState?.().vram })})`,
        );
      },
      true,
    );
    addEventListener("webglcontextrestored", () => say("has the graphics card back"), true);
    // Whether the game let the mouse go, and where, or the browser took it.
    const letGo = document.exitPointerLock;
    document.exitPointerLock = function () {
      if (document.pointerLockElement)
        say(`is letting the mouse go itself: ${Error().stack?.split("\n").slice(2, 6).join(" <").replace(/\s+/g, " ")}`);
      return letGo.call(this);
    };
    addEventListener("keydown", (e) => !e.repeat && /Escape|Enter|Tab/.test(e.code) && say(`heard ${e.code}`), true);
    // A picture that stood still while the battle went on: what he sees is then late, whatever the clock says.
    let last;
    const draw = (now) => {
      const state = window.__matchState?.();
      if (last && state?.phase === "playing" && now - last > 1000) say(`the picture stood still for ${((now - last) / 1000).toFixed(1)} s`);
      last = now;
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  });
  await play();
  if ((await see())?.workerGaveOut) problems.push("the simulation worker gave out");
} catch (error) {
  problems.unshift(`${steps.at(-1)?.name}: ${error instanceof Error ? error.message.split("\n").slice(0, 4).join(" ") : error}`);
  log.push(`last seen ${JSON.stringify(await see().catch(() => undefined))}`);
} finally {
  await closeBrowser(browser);
  preview.kill();
}

const minutes = ((Date.now() - started) / 60_000).toFixed(1);
const summary = [
  `### A new player's first battle: ${problems.length ? "failed" : "passed"} in ${minutes} min`,
  "",
  "| Step | | Seconds | |",
  "| --- | --- | --- | --- |",
  ...steps.map((s) => `| ${s.name} | ${s.ok ? "✓" : "✗"} | ${s.seconds} | ${(s.said ?? "").replace(/\s+/g, " ").replaceAll("|", "/")} |`),
  "",
  ...[...new Set(problems)].map((p) => `- **${p}**`),
  ...notes.map((n) => `- ${n}`),
  `- The battle as he saw it: ${sum.digest("hex").slice(0, 12)} in ${looks} looks. The same build gives the same number, unless its graphics card was lost.`,
  "",
].join("\n");
await writeFile(join(outDir, "summary.md"), summary);
await writeFile(join(outDir, "first-battle.json"), JSON.stringify({ steps, problems, notes, log: log.slice(-60) }, null, 2));
console.log(summary);
if (problems.length) {
  // Chrome's graphics process stops by itself on GitHub's virtual Macs in about one run in five, and
  // twice in two minutes is where Chrome gives no card back (Apple's driver for virtual machines aborts). He starts over,
  // once, in another battle: it stops at the same moments of the same battle (2027-01-01: ticks 3137 and 3995, twice).
  if (cardLost && !process.env.FIRST_BATTLE_AGAIN) {
    console.log("The graphics card was lost in this battle: once more from the start, in another battle.");
    await delay(2000);
    const again = spawn(process.execPath, [process.argv[1], join(outDir, "again")], {
      stdio: "inherit",
      env: { ...process.env, FIRST_BATTLE_AGAIN: "1", FIRST_BATTLE_CHANCE: String(Number(process.env.FIRST_BATTLE_CHANCE ?? 0) + 1) },
    });
    const [code] = await once(again, "exit");
    await appendFile(join(outDir, "summary.md"), `\n${await readFile(join(outDir, "again", "summary.md"), "utf8").catch(() => "")}`);
    process.exit(code ?? 1);
  }
  // The pictures and the rest are in the artifact; what the page said last is worth having in the log too.
  console.log(log.slice(-25).join("\n"));
  console.error(`::error title=A new player's first battle::${problems[0].split("\n")[0]}`);
  process.exit(1);
}
