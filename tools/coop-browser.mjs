import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { CDP } from "./cdp.mjs";

const profile = await mkdtemp(join(tmpdir(), "sector-control-coop-"));
const frontend = "http://127.0.0.1:4173";
const worker = "http://127.0.0.1:8787";
const base = process.env.PAGES_BASE_PATH ?? "/";
const room = `review-${randomUUID()}`;
// COOP_MAP=trenches plays the round on another battlefield: tanks, artillery
// and craters that both screens must agree on. There the host also picks the
// map's second army, which the guest must follow.
const mapId = process.env.COOP_MAP ?? "fort-vaux";
const side = mapId === "fort-vaux" ? "blue" : "red";
// A CI runner's software renderer can take most of the 45 s briefing allowance
// to rebuild the battlefield after the guest's mid-round tab reload (longer on
// a big one), so the round must outlast that reload and the room holds the
// guest's seat longer than the live 30 s (local test rooms only). On Fort
// Vaux the rematch round also has to hold a third and fourth player joining.
// On Ypres the reload starts about 40 s in and passed 50 s on slow runners
// (2026-12-22, two branches): a 90 s round was over before the guest was back.
const roundSeconds = 150;
// The round's clock stands still while a phase falls: 18 s of lull and up to
// 9 s of scene each (src/lull.ts, src/phase-scenes.ts). Ypres lost one here on
// 2026-12-29, and the round ended 27 s after its time.
const phasePauses = 60;
const returnSeconds = mapId === "fort-vaux" ? 60 : 100;
const match = new URL(base, frontend);
match.search = new URLSearchParams({ coop: room, map: mapId, coopReview: "smoke", quality: "low" });
match.hash = "briefing";
const processes = [];
const clients = [];
const browserErrors = [];

function launch(name, command, args) {
  const child = spawn(command, args, {
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
  });
  const entry = { name, child, log: "" };
  for (const stream of [child.stdout, child.stderr]) {
    stream.on("data", (chunk) => {
      entry.log = (entry.log + chunk).slice(-6000);
    });
  }
  child.on("error", (error) => {
    entry.log += String(error);
  });
  processes.push(entry);
}

// Waiting for a briefing means a full battlefield build: on a shared CI runner,
// with the other browser playing, that can take well over 20 s. Ypres since its
// deeper rear and German line (PRs 343-347) has gone past 45 s on a guest
// reload: the page was ready moments after the old limit ran out.
const briefingLoad = 90_000;
// A cold Chrome on a fresh runner, started beside the Worker and up to three
// more browsers, wrote its first log line 18 s after launch and had not yet
// opened its debugging port when the default 20 s ran out (twice on
// 2026-12-10: trenches with two browsers, Fort Vaux with four).
const chromeStart = 60_000;
// Two battles drawn in software at once stand nearly still for their first
// seconds, and players' names come only once they run. On two cores that took
// 19 to 20 s (2026-12-25), and the default ran out twice in CI.
const battleStart = 120_000;
// How long a step may take is patience with the machine, not a test of the
// game: only something that never happens runs it out. Limits of 5 to 60 s
// failed releases that passed on a second try (2026-12-28 and 29).
const patience = 120_000;
async function waitFor(label, check, timeout = patience) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const stopped = processes.find(({ child }) => child.exitCode !== null || child.signalCode || !child.pid);
    if (stopped) throw Error(`${stopped.name} exited while waiting for ${label}`);
    try {
      const result = await check();
      if (result) return result;
    } catch (error) {
      // A page part way through loading (a reload, or a new round's
      // document) has no review hook yet: like a destroyed context, try again.
      if (
        !/context was destroyed|Cannot find context|Cannot find default execution context|Inspected target navigated or closed|sectorCoopReview is not a function/.test(
          String(error),
        )
      )
        throw error;
    }
    await delay(100);
  }
  throw Error("Timed out waiting for " + label);
}

async function status(url, code) {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(800) })).status === code;
  } catch {
    return false;
  }
}

// The guest plays over a simulated home connection: each direction waits
// 45 ms plus up to 70 ms of jitter, still in order like TCP, so packets bunch.
const guestLag = process.env.NO_LAG ? { baseMs: 0, jitterMs: 0 } : { baseMs: 45, jitterMs: 70 };

async function openBrowser(port, player, url, lag) {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = targets.find((entry) => entry.type === "page");
  assert.ok(target, `${player}'s Chrome instance has no page`);
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  const client = new CDP(socket);
  clients.push(client);
  client.on("Runtime.exceptionThrown", ({ exceptionDetails }) =>
    browserErrors.push(`${player}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`),
  );
  await client.send("Runtime.enable");
  await client.send("Page.enable");
  await client.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  // Record the real game socket so the test can sever its transport once.
  await client.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `
    const lag = ${JSON.stringify(lag ?? null)};
    // In-order delivery after a jittered delay, one queue per direction. A
    // single timer drains the queue, since separate timers can swap order.
    const lane = () => {
      const queue = [];
      let timer;
      const drain = () => {
        timer = undefined;
        while (queue.length && queue[0].at <= performance.now()) queue.shift().run();
        if (queue.length) timer = setTimeout(drain, queue[0].at - performance.now());
      };
      return run => {
        if (!lag) return run();
        const at = Math.max(queue.at(-1)?.at ?? 0, performance.now() + lag.baseMs + Math.random() * lag.jitterMs);
        queue.push({ at, run });
        if (timer === undefined) timer = setTimeout(drain, at - performance.now());
      };
    };
    window.WebSocket = class extends WebSocket {
      constructor(url, protocols) {
        super(url, protocols);
        this.review = new URL(url).pathname.startsWith("/coop/");
        if (this.review) window.reviewSocket = this;
        this.outbound = lane();
        this.inbound = lane();
      }
      addEventListener(type, listener, options) {
        // A close follows the messages before it, as on a real connection.
        if (!this.review || (type !== "message" && type !== "close")) return super.addEventListener(type, listener, options);
        super.addEventListener(type, event => this.inbound(() => listener.call(this, event)), options);
      }
      send(data) {
        if (this === window.reviewSocket) {
          const packet = JSON.parse(data);
          if (packet.type === "input") window.lastReviewInput = { sequence: packet.sequence,
            x: packet.command.x, z: packet.command.z };
        }
        if (!this.review) return super.send(data);
        this.outbound(() => { if (this.readyState === WebSocket.OPEN) super.send(data); });
      }
    };
  `,
  });
  await client.send("Page.navigate", { url: url.href });
  await waitFor(
    `${player}'s briefing`,
    () => client.evaluate("Boolean(document.querySelector('#primary:not(:disabled)') && window.sectorCoopReview)"),
    briefingLoad,
  );
  return client;
}

const state = (browser) => browser.evaluate("window.sectorCoopReview()");
// A player by the name in his own service record (src/soldier-name.ts): "J. Hartley".
const ownName = /\p{Lu}\. \p{L}+/u;
// How many players the corner lists after "You 40 ms", each with a latency or "offline".
const othersIn = (line) => (line ? line.split(" · ").length - 1 : 0);
const text = (browser, selector) => browser.evaluate(`document.querySelector(${JSON.stringify(selector + ":not([hidden])")})?.textContent`);
const key = (browser, code, type = "keydown") =>
  browser.evaluate(`dispatchEvent(new KeyboardEvent(${JSON.stringify(type)}, { code: ${JSON.stringify(code)}, bubbles: true }))`);
const press = async (browser, code) => {
  await key(browser, code);
  await key(browser, code, "keyup");
};
const joinRound = (browser) => browser.evaluate("document.querySelector('#primary').click()");
const pill = (browser, seat) => browser.evaluate(`document.querySelector('#coop-roster tr[data-seat="${seat}"] .pill')?.textContent`);
const moved = (from, to) => Math.hypot(from.x - to.x, from.z - to.z);

try {
  launch("Vite preview", process.execPath, [
    "node_modules/vite/bin/vite.js",
    "preview",
    "--host",
    "127.0.0.1",
    "--port",
    "4173",
    "--strictPort",
    "--base",
    base,
  ]);
  launch("Wrangler", process.execPath, [
    "node_modules/wrangler/bin/wrangler.js",
    "dev",
    "--local",
    "--config",
    "worker/wrangler.jsonc",
    "--ip",
    "127.0.0.1",
    "--port",
    "8787",
    "--persist-to",
    join(profile, "worker"),
    "--var",
    `COOP_TEST_SECONDS:${roundSeconds}`,
    "--var",
    `COOP_TEST_RETURN_SECONDS:${returnSeconds}`,
    // Players here wait on each other for long stretches; idle detection has unit tests.
    "--var",
    `COOP_TEST_IDLE_SECONDS:${process.env.COOP_TEST_IDLE_SECONDS ?? 600}`,
    // Ypres's briefing reload during the rematch lobby can take most of the
    // room's window on a CI runner.
    "--var",
    `COOP_TEST_REMATCH_SECONDS:${process.env.COOP_TEST_REMATCH_SECONDS ?? 150}`,
  ]);
  // Fort Vaux also seats a third and fourth player in the running rematch.
  const dropIn = mapId === "fort-vaux";
  const players = dropIn ? ["Host", "Guest", "Third", "Fourth"] : ["Host", "Guest"];
  const ports = players.map((player) => {
    const userData = join(profile, player);
    launch(`${player} Chrome`, process.env.CHROME_PATH ?? "/usr/bin/google-chrome", [
      "--headless=new",
      `--user-data-dir=${userData}`,
      "--remote-debugging-port=0",
      "--no-first-run",
      "--mute-audio",
      "--window-size=960,640",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "about:blank",
    ]);
    return waitFor(
      `${player}'s Chrome debugging port`,
      async () => {
        try {
          return (await readFile(join(userData, "DevToolsActivePort"), "utf8")).split("\n")[0];
        } catch {
          return false;
        }
      },
      chromeStart,
    );
  });
  const [hostPort, guestPort, ...waiting] = await Promise.all([
    ...ports,
    waitFor("the production preview", () => status(match, 200)),
    waitFor("the local Worker", () => status(worker + "/coop/" + room, 426)),
  ]);
  const first = await openBrowser(hostPort, "Host", match);
  await first.evaluate(`(() => {
    const input = document.querySelector('input[name="side"][value="${side}"]');
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  })()`);
  await joinRound(first);
  await waitFor("a waiting host", async () => (await text(first, "#coop-status"))?.includes("Send your friends the link"));
  await first.evaluate(`
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      writeText: async () => { throw new DOMException("Denied", "NotAllowedError"); },
    } });
    document.querySelector("#muster-invite").click();
  `);
  await waitFor("the manual copy fallback", () =>
    first.evaluate(`
    (() => {
      const field = document.querySelector("#muster-invite-url");
      return !field.hidden && document.activeElement === field &&
        field.selectionStart === 0 && field.selectionEnd === field.value.length;
    })()
  `),
  );
  const manualInvite = await first.evaluate('document.querySelector("#muster-invite-url").value');
  await first.evaluate(`
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      writeText: async value => { window.reviewCopiedInvite = value; },
    } });
    document.querySelector("#muster-invite").click();
  `);
  await waitFor("copy confirmation", async () => (await text(first, "#muster-invite-status")) === "Invite link copied.");
  assert.equal(await first.evaluate('document.querySelector("#muster-invite-url").hidden'), true);
  const copiedInvite = await first.evaluate("window.reviewCopiedInvite");
  assert.equal(copiedInvite, manualInvite);
  const invite = new URL(copiedInvite);
  assert.equal(invite.origin, frontend);
  assert.equal(invite.pathname, match.pathname);
  // The muster's invite puts the friend straight into the squad.
  assert.deepEqual(
    [...invite.searchParams],
    [
      ["coop", room],
      ["map", mapId],
      ["side", side],
      ["join", "1"],
      // The health page counts who came through a friend (src/friend-invite.ts).
      ["from", "friend"],
    ],
  );
  assert.equal(invite.hash, "");
  // Opt the guest into the loopback-only automation hooks after checking the invite.
  invite.searchParams.set("coopReview", "smoke");
  invite.searchParams.set("quality", "low");
  // A guest who opens the room without the battlefield (an older invite) is
  // taken to the one the room is fighting on.
  const bare = new URL(invite);
  if (mapId !== "fort-vaux") {
    bare.searchParams.delete("map");
    bare.searchParams.delete("side");
  }
  const second = await openBrowser(guestPort, "Guest", bare, guestLag);
  if (mapId !== "fort-vaux") {
    // The briefing asks the room what it's fighting and follows it before the
    // guest touches anything.
    await waitFor(
      "the guest to be sent to the room's battlefield before joining",
      async () =>
        new URL(await second.evaluate("location.href")).searchParams.get("map") === mapId &&
        new URL(await second.evaluate("location.href")).searchParams.get("side") === side &&
        second.evaluate("Boolean(document.querySelector('#primary:not(:disabled)') && window.sectorCoopReview)"),
    );
  }
  // Both pages list both soldiers, not ready, before anyone readies up.
  await waitFor("both musters to list the squad", async () => {
    const [host, guest] = await Promise.all([text(first, "#coop-roster"), text(second, "#coop-roster")]);
    return (
      host?.includes("2 of 4") &&
      /Player 1\s*you\s*squad leader/.test(host) &&
      (await pill(first, 1)) === "not ready" &&
      /Player 2\s*you/.test(guest ?? "") &&
      (await text(second, "#primary"))?.startsWith("Ready")
    );
  });
  assert.equal(await second.evaluate("Boolean(document.querySelector('#coop-next-map'))"), false, "only the squad leader sets the match");
  assert.equal(await first.evaluate("document.querySelector('#coop-next-map')?.value"), mapId);
  await second.evaluate(`(() => {
    const kit = document.querySelector('#loadout input[name="loadout"][value="marksman"]');
    kit.checked = true;
    kit.dispatchEvent(new Event("change", { bubbles: true }));
  })()`);
  await joinRound(second);
  await waitFor(
    "the host to see the guest ready with their kit",
    async () =>
      (await pill(first, 1)) === "ready" &&
      (await first.evaluate(`document.querySelector('#coop-roster tr[data-seat="1"]')?.textContent`))?.includes("Sniper"),
  );
  await joinRound(first);
  const starting = await waitFor(
    "two players and teammate markers",
    async () => {
      const [host, guest] = await Promise.all([state(first), state(second)]);
      return (
        host?.seat === 0 &&
        guest?.seat === 1 &&
        ownName.test(await text(first, "#coop-teammate")) &&
        ownName.test(await text(second, "#coop-teammate")) && [host, guest]
      );
    },
    battleStart,
  );
  assert.equal(starting[0].players[1].loadout, "marksman");
  for (const view of starting)
    assert.deepEqual(
      view.players.slice(0, 2).map((p) => p.team),
      [side, side],
    );
  // Each player sees both connections; the guest's lag shows on both screens.
  const latencies = async () => {
    const [host, guest] = await Promise.all([text(first, "#coop-ping span"), text(second, "#coop-ping span")]);
    const value = (line, who) => Number(line?.match(new RegExp(who + " (\\d+) ms", "u"))?.[1]);
    const result = { host: value(host, "You"), guestSeenByHost: value(host, ownName.source), guest: value(guest, "You") };
    return Object.values(result).every(Number.isFinite) && result;
  };
  // A second and more each way on two slow runners at once (2026-12-29), so half a minute.
  const pings = await waitFor("both players' latency in the corner", latencies);
  assert.ok(pings.guest > 2 * guestLag.baseMs, `guest latency ${pings.guest} ms includes the simulated lag`);
  assert.ok(pings.guestSeenByHost > 2 * guestLag.baseMs, "the host sees the guest's latency");
  // On a big battlefield a shared CI runner's simulation load (32 a side in the
  // local Worker, two software-rendered browsers) adds 200+ ms to both seats,
  // which swamps the guest's ~80 ms of simulated lag; compare them on Fort Vaux.
  // Even there the first readings are of two browsers still loading the round
  // (519 v 385 ms on a busy runner, 2026-12-25), so give them time to settle.
  if (mapId === "fort-vaux")
    await waitFor("the host's clean connection to read lower than the guest's", async () => {
      const now = await latencies();
      return now && now.host < now.guest;
    });
  if (process.env.COOP_SCREENSHOTS)
    for (const [name, browser] of [
      ["host", first],
      ["guest", second],
    ]) {
      const { data } = await browser.send("Page.captureScreenshot", { format: "png" });
      await writeFile(join(process.env.COOP_SCREENSHOTS, `${name}.png`), Buffer.from(data, "base64"));
    }
  assert.equal(starting[1].players[1].loadout, "marksman");
  for (const [seat, browser] of [first, second].entries()) {
    const other = 1 - seat;
    const before = await state(browser);
    await key(browser, "KeyW");
    try {
      const views = await waitFor(`player ${seat + 1}'s movement on both screens`, async () => {
        const result = await Promise.all([state(first), state(second)]);
        return result.every((view) => moved(before.players[seat], view.players[seat]) > 0.8) && result;
      });
      assert.ok(
        views.every((view) => moved(before.players[other], view.players[other]) < 0.45),
        `player ${other + 1} moved without an input`,
      );
    } catch (error) {
      const reports = await Promise.all(
        [first, second].map(async (client) => ({
          match: await client.evaluate(
            "(() => { const view = window.sectorCoopReview(); return { ...view, players: view.players.slice(0, 2) }; })()",
          ),
          input: await client.evaluate("window.lastReviewInput"),
        })),
      );
      const idleBefore = before.players[other];
      const near = (await state(first)).players
        .filter((p) => p.id !== other && moved(p, idleBefore) < 4)
        .map((p) => ({ id: p.id, team: p.team, hp: p.hp, x: p.x, z: p.z }));
      console.error("Movement state", JSON.stringify({ idleBefore, near, reports }));
      throw error;
    } finally {
      await key(browser, "KeyW", "keyup");
    }
    // The guest draws a lagged, buffered view; wait until both screens agree
    // that this player has stopped before the other one moves. Under load a
    // screen can go a second without a snapshot while the room still works
    // through the keys it has queued, so the soldier must stay put across half
    // a second of server ticks on both screens, not just between two looks.
    let rest;
    await waitFor(`player ${seat + 1} to come to rest on both screens`, async () => {
      const views = await Promise.all([state(first), state(second)]);
      const at = views.map((view) => view.players[seat]);
      if (moved(at[0], at[1]) >= 0.05 || !rest || at.some((p, i) => moved(p, rest.at[i]) >= 0.02)) {
        rest = { at, ticks: views.map((view) => view.tick) };
        return false;
      }
      return views.every((view, i) => view.tick >= rest.ticks[i] + 15);
    });
  }
  const [beforeSalute, watchingSalute] = await Promise.all([state(first), state(second)]);
  // The gesture lasts 0.7 s and can't be repeated for 4 s, so looking from here
  // a few times a second could miss its peak on a slow runner. Each page keeps
  // the most it drew in any frame instead.
  const watchHands = (browser) =>
    browser.evaluate(`(() => {
      const most = (window.mostGesture = { firstPerson: -99, teammate: -99, marker: false, frames: 0 });
      const look = () => {
        if (window.mostGesture !== most) return;
        const hands = window.sectorCoopReview().gestureHands;
        most.firstPerson = Math.max(most.firstPerson, hands.firstPerson);
        most.teammate = Math.max(most.teammate, hands.teammate);
        most.marker ||= !!document.querySelector("#coop-teammate[data-saluting]");
        most.frames++;
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    })()`);
  // A busy runner can draw under five pictures a second (2026-12-23: 14 in 3 s),
  // and then none may fall on the fist at its height, a call can be too old to
  // be heard, or the answer come after the call is over. The room lets a seat
  // call again after four seconds, so all of it is tried up to five times.
  const voicesPlayed = async () => (await Promise.all([state(first), state(second)])).map((view) => view.coopVoicesPlayed);
  for (let calls = 1; ; calls++) {
    let drawn;
    const before = await voicesPlayed(),
      heard = async (more) => (await voicesPlayed()).every((played, i) => played === before[i] + more);
    await Promise.all([watchHands(first), watchHands(second)]);
    await press(first, "KeyH");
    try {
      await waitFor(
        "the raised fist in first person and on the teammate, with a pulsing marker, and the callout once in both seats",
        async () => {
          const [host, guest] = await Promise.all([first, second].map((browser) => browser.evaluate("window.mostGesture")));
          drawn = { host, guest };
          return (
            guest.marker &&
            host.firstPerson - beforeSalute.gestureHands.firstPerson > 0.22 &&
            guest.teammate - watchingSalute.gestureHands.teammate > 0.25 &&
            (await heard(1))
          );
        },
        3_000,
      );
      assert.match(await text(second, "#coop-salute"), new RegExp(`${ownName.source} · Hold the line!`, "u"));
      await press(second, "KeyH");
      await waitFor(
        "the salute answer on both screens",
        async () =>
          (await text(first, "#coop-salute")) === "Together · Hold the line!" &&
          (await text(second, "#coop-salute")) === "Together · Hold the line!" &&
          (await heard(2)),
        3_000,
      );
      break;
    } catch (error) {
      const { salutes, tick, players } = await state(first);
      console.error(
        "Salute",
        calls,
        JSON.stringify({
          drawn,
          before: beforeSalute.gestureHands,
          watching: watchingSalute.gestureHands,
          voices: { before, now: await voicesPlayed() },
          salutes,
          tick,
          player: players[0],
        }),
      );
      if (calls >= 5) throw error;
      const last = Math.max(salutes[0], salutes[1]);
      await waitFor("both seats to be allowed another call", async () => (await state(first)).tick >= last + 125);
    } finally {
      await Promise.all([first, second].map((browser) => browser.evaluate("window.mostGesture = undefined")));
    }
  }

  const beforeDrop = await state(second);
  await second.evaluate('window.reviewSocket.close(4000, "Playtest interruption")');
  await waitFor("a disconnected teammate notice", async () =>
    (await text(first, "#coop-connection"))?.match(new RegExp(`${ownName.source} disconnected`, "u")),
  );
  const resumed = await waitFor("the guest to rejoin the same running round", async () => {
    const guest = await state(second);
    return (
      guest.seat === beforeDrop.seat &&
      guest.tick > beforeDrop.tick + 20 &&
      (await text(second, "#coop-connection")) === undefined &&
      (await text(first, "#coop-connection")) === undefined &&
      guest
    );
  });
  assert.equal(resumed.players[1].loadout, "marksman");
  assert.equal(resumed.coopVoicesPlayed, beforeDrop.coopVoicesPlayed, "nothing is called again on coming back");
  // Back the way the first walk came: that ground is known to be clear, where
  // forward may now be a trench wall (Ypres spawns in the reserve trench).
  await key(second, "KeyS");
  await waitFor(
    "the host to see the resumed player's new movement",
    async () => moved(resumed.players[1], (await state(first)).players[1]) > 0.65,
  );
  await key(second, "KeyS", "keyup");

  // A reload rebuilds the whole battlefield, as the first load does, while the
  // host's round keeps running, so it gets the first load's time.
  const reloadedAt = Date.now();
  await second.send("Page.reload");
  await waitFor(
    "the refreshed briefing during the round",
    async () => second.evaluate("Boolean(document.querySelector('#coop-status') && document.querySelector('#primary:not(:disabled)'))"),
    briefingLoad,
  );
  await joinRound(second);
  const afterReload = await waitFor(
    "the original seat and kit after a mid-round tab reload",
    async () => {
      // The page builds its own battle first, with everybody's usual kit, and the room's lies over it a moment later.
      const view = await state(second);
      return (
        view?.seat === 1 &&
        view.round === 1 &&
        view.phase === "playing" &&
        view.tick > resumed.tick &&
        view.players[1].loadout === "marksman" &&
        view
      );
    },
    briefingLoad,
  );
  assert.equal(afterReload.players[1].loadout, "marksman");
  console.log(`The guest's tab reload took ${((Date.now() - reloadedAt) / 1000).toFixed(1)} s of the ${roundSeconds} s round.`);

  const results = await waitFor(
    "both players to finish the round",
    async () => {
      const views = await Promise.all([state(first), state(second)]);
      return views.every((view) => view?.phase === "ended") && views;
    },
    (roundSeconds + 10 + phasePauses) * 1000,
  );
  assert.equal(results[0].tick, results[1].tick);
  // The room counts the round's honours once: both debriefs read the same podium.
  const podiums = await waitFor("both debriefs to show the round's honours", async () => {
    const read = await Promise.all(
      [first, second].map((browser) =>
        browser.evaluate(
          `[...document.querySelectorAll(".round-honours .podium li")].map((e) => e.innerText.match(/[\\d,]+ points/)?.[0])`,
        ),
      ),
    );
    return (results[0].scores.blue + results[0].scores.red === 0 || read.every((list) => list.length)) && read;
  });
  assert.deepEqual(podiums[0], podiums[1], "both players see the same podium");
  if (process.env.COOP_SCREENSHOTS)
    for (const [name, browser] of [
      ["debrief-host", first],
      ["debrief-guest", second],
    ]) {
      const { data } = await browser.send("Page.captureScreenshot", { format: "png" });
      await writeFile(join(process.env.COOP_SCREENSHOTS, `${name}.png`), Buffer.from(data, "base64"));
    }
  assert.deepEqual(results[0].scores, results[1].scores);
  // Both screens replayed the same craters and broken cover.
  for (const view of results) assert.equal(view.map, mapId);
  assert.deepEqual(
    results.map((view) => [view.cover, view.craters, view.cuts]),
    [
      [results[0].cover, results[0].craters, results[0].cuts],
      [results[0].cover, results[0].craters, results[0].cuts],
    ],
  );
  if (mapId !== "fort-vaux") assert.ok(results[0].cover > 0, "shells changed the battlefield during the round");
  const pickKit = (browser, kit) =>
    browser.evaluate(
      `(() => { const input = document.querySelector('#loadout input[name="loadout"][value="${kit}"]'); input.checked = true; input.dispatchEvent(new Event("change", { bubbles: true })); })()`,
    );
  const ready = (browser) => browser.evaluate('document.querySelector("#primary:not(:disabled)")?.click()');
  await waitFor(
    "both rematch scoreboards",
    async () =>
      (await text(first, "#coop-rematch-status"))?.includes("both players") &&
      (await text(second, "#coop-rematch-status"))?.includes("both players"),
  );
  await pickKit(first, "marksman");
  await ready(first);
  await waitFor(
    "one player ready without starting the next round",
    async () => (await text(second, "#coop-rematch-status")) === "Your teammate is ready",
  );
  await ready(first);
  await waitFor("ready cancellation", async () => (await text(second, "#coop-rematch-status"))?.includes("both players"));
  assert.equal((await state(first)).round, 1);

  await pickKit(second, "rifleman");
  await ready(second);
  await waitFor("the guest's ready selection", async () => (await text(second, "#primary")) === "Cancel ready");
  await second.send("Page.reload");
  await waitFor(
    "the refreshed guest briefing",
    async () => second.evaluate("Boolean(document.querySelector('#coop-status') && document.querySelector('#primary:not(:disabled)'))"),
    briefingLoad,
  );
  await joinRound(second);
  await waitFor(
    "the guest's final score and ready selection to survive reload",
    async () =>
      (await state(second))?.phase === "ended" &&
      (await text(second, "#primary")) === "Cancel ready" &&
      (await second.evaluate('document.querySelector("#loadout input[name=loadout]:checked")?.value')) === "rifleman",
  );
  assert.deepEqual((await state(second)).scores, results[1].scores);
  await ready(first);
  let lastRematch;
  const rematch = await waitFor(
    "both players in a fresh round using their selected kits",
    async () => {
      const views = await Promise.all([state(first), state(second)]);
      lastRematch = views.map((view) => view && { seat: view.seat, round: view.round, phase: view.phase, ready: view.ready });
      return views.every((view) => view?.round === 2 && view.phase === "playing") && views;
      // A new round starts a whole battlefield on both pages: on a loaded CI
      // runner that took 24 s (2026-12-19; 10 s on an idle machine), past the
      // 20 s default, so it gets the same allowance as a briefing load.
    },
    briefingLoad,
  ).catch(async (error) => {
    const buttons = await Promise.all([text(first, "#primary"), text(second, "#primary")]);
    const status = await Promise.all([text(first, "#coop-rematch-status"), text(second, "#coop-rematch-status")]);
    throw Error(`${error.message}: ${JSON.stringify({ views: lastRematch, buttons, status })}`);
  });
  for (const [seat, view] of rematch.entries()) {
    assert.equal(view.seat, seat);
    // Fresh scores. Flags held from the start can score once on a slow
    // runner before this read: on Ypres attack and defend Germany holds all
    // six objectives (K and C to G) at the whistle.
    for (const team of ["blue", "red"])
      assert.ok(
        view.scores[team] <= 6 && view.scores[team] < Math.max(7, results[0].scores[team] + 1),
        `the rematch starts with fresh scores (${JSON.stringify(view.scores)} at tick ${view.tick}, last round ${JSON.stringify(results[0].scores)})`,
      );
    // The battlefield starts fresh. On a slow runner the first shells of the
    // new round can land before this read, so a crater or two is allowed, and
    // on Ypres attack and defend zero hour's bombardment opens at once, so up
    // to a third of the last round's; carried-over destruction would be all of
    // it. A loaded runner can read the new round 30 s in (tick 909 with 137 of
    // the last round's 349 on 2026-12-19, as bots trade fire across no man's
    // land): then up to twice the last round's pace to that tick, never 80%.
    // Fort Vaux's attack opens with four sandbag walls up (src/barricades.ts),
    // each a change of its own; a carried-over field would hold the last round's too.
    const opening = mapId === "fort-vaux" ? 4 : 0;
    const pace = Math.min(0.8, (2 * view.tick) / Math.max(1, results[0].tick));
    assert.ok(
      view.cover <=
        opening +
          Math.max(Math.min(3, Math.max(0, results[0].cover - 1)), Math.floor(results[0].cover / 3), Math.floor(results[0].cover * pace)),
      `the rematch starts on a fresh battlefield (cover ${view.cover} at tick ${view.tick}, last round ${results[0].cover})`,
    );
    assert.deepEqual(
      view.players.slice(0, 2).map((player) => player.loadout),
      ["marksman", "rifleman"],
    );
  }
  await key(first, "KeyW");
  await waitFor(
    "fresh input accepted after the round tick and sequence resets",
    async () => moved(rematch[0].players[0], (await state(second)).players[0]) > 0.65,
  );
  await key(first, "KeyW", "keyup");
  const initialAmmo = rematch[0].players[0].ammo;
  await first.evaluate(`for (const type of ["mousedown", "mouseup"])
    dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true }));`);
  await waitFor("teammate sees the shot", async () => (await state(second)).players[0].ammo < initialAmmo);
  await press(first, "KeyR");
  await waitFor("teammate receives the active reload pose", async () => {
    const view = await state(second);
    return view.players[0].reloadAt > view.tick;
  });
  await waitFor(
    "both browsers see the completed reload",
    async () => (await state(first)).players[0].ammo === initialAmmo && (await state(second)).players[0].ammo === initialAmmo,
  );
  const [beforeRally, watchingRally] = await Promise.all([state(first), state(second)]);
  // As with the fist: each hand pose counts once seen while the beckon lasts,
  // 0.7 s. A page that takes that long over one picture shows and says nothing
  // of it, as it should, so on a slow machine he calls again (the room lets him after 5 s).
  let voices;
  const beckonUntilSeen = async (caller, label, seen) => {
    for (let calls = 1; ; calls++) {
      voices = await voicesPlayed();
      await press(caller, "KeyJ");
      try {
        return await waitFor(label, seen, 8_000);
      } catch (error) {
        if (calls >= 5 || !/Timed out/.test(String(error))) throw error;
        console.log(`${label}: not seen, so called again (${calls}).`);
      }
    }
  };
  const beckon = { host: false, guest: false };
  const anchor = await beckonUntilSeen(first, "the host's voiced beckon, painted hand poses, and pulsing guest marker", async () => {
    const [host, guest] = await Promise.all([state(first), state(second)]);
    beckon.host ||= host.gestureHands.firstPerson - beforeRally.gestureHands.firstPerson > 0.18;
    beckon.guest ||= guest.gestureHands.teammate - watchingRally.gestureHands.teammate > 0.15;
    return (
      host.coopVoicesPlayed === voices[0] + 1 &&
      guest.coopVoicesPlayed === voices[1] + 1 &&
      beckon.host &&
      beckon.guest &&
      (await text(second, "#coop-rally[data-pulsing]"))?.includes("On me") &&
      guest.rallies[0]?.beckon &&
      guest.rallies[0]
    );
  });
  assert.ok(moved(beforeRally.players[0], anchor.at) < 0.6);
  assert.ok(!(await text(first, "#coop-rally")));
  // Walk off the point, trying another direction if a trench wall or
  // sandbags block the first (spawn spots change with the side's size).
  let left = false;
  for (const direction of ["KeyA", "KeyD", "KeyW", "KeyS"]) {
    await key(first, direction);
    try {
      left = Boolean(
        await waitFor(
          "the host to leave the regroup point",
          async () => moved(anchor.at, (await state(second)).players[0]) > 0.65,
          6_000,
        ).catch((error) => (/Timed out/.test(String(error)) ? false : Promise.reject(error))),
      );
    } finally {
      await key(first, direction, "keyup");
    }
    if (left) break;
  }
  assert.ok(left, "the host could not leave the regroup point in any direction");
  const remainingRally = (await state(second)).rallies[0];
  assert.deepEqual(remainingRally.at, anchor.at);
  assert.equal(remainingRally.tick, anchor.tick);
  await waitFor(
    "the pulse to end while the point stays visible",
    async () => (await text(second, "#coop-rally"))?.includes("On me") && !(await text(second, "#coop-rally[data-pulsing]")),
  );

  await beckonUntilSeen(second, "the guest's voiced regroup call and host marker", async () => {
    const [host, guest] = await Promise.all([state(first), state(second)]);
    return (
      host.coopVoicesPlayed === voices[0] + 1 &&
      guest.coopVoicesPlayed === voices[1] + 1 &&
      host.rallies[1] &&
      (await text(first, "#coop-rally"))?.includes("On me")
    );
  });
  // The third and fourth briefings build (slow on a CI runner) while the two
  // play on, so they can join well inside the round. Not before both beckons are
  // seen: two pages building at once held the host's for most of a second, and a
  // beckon that old is neither heard nor drawn (a failed deploy, 2026-12-28).
  // Without &join=1 the briefing waits for them to press Deploy, as the test does below.
  const dropInvite = new URL(invite);
  dropInvite.searchParams.delete("join");
  const extra = dropIn
    ? Promise.all([openBrowser(waiting[0], "Third", dropInvite), openBrowser(waiting[1], "Fourth", dropInvite)])
    : undefined;
  extra?.catch(() => {}); // Awaited below; this keeps an early failure from going unhandled.
  await waitFor("both regroup markers to expire", async () => !(await text(first, "#coop-rally")) && !(await text(second, "#coop-rally")));
  // The guest points at a place on the map; the host sees who pointed, and answers on his own.
  for (const player of [second, first]) await press(player, "KeyN");
  await press(second, "KeyY");
  await waitFor("the guest's mark on the host's screen", async () =>
    (await state(first)).marks.some((mark) => /^◆ (Here|Flag \w+) · /.test(mark.text)),
  );
  await press(first, "KeyY");
  await waitFor("both to see the host's mark or answer", async () => {
    const seen = await Promise.all([state(first), state(second)]);
    return seen.every(({ marks }) => marks.length === 2 || marks[0]?.text.includes("going"));
  });
  for (const player of [second, first]) await press(player, "KeyN");

  if (dropIn) {
    // A third and fourth player open the invite while the round runs: each
    // takes a bot's place on the host's side, and everyone sees them.
    const [third, fourth] = await extra;
    await joinRound(third);
    const joined = await waitFor("a third player in the running round, named on every screen", async () => {
      const view = await state(third);
      const [host, guest] = await Promise.all([text(first, "#coop-ping span"), text(second, "#coop-ping span")]);
      return view?.seat === 2 && view.round === 2 && view.phase === "playing" && othersIn(host) === 2 && othersIn(guest) === 2 && view;
    });
    assert.equal(joined.players[2].team, side);
    await joinRound(fourth);
    await waitFor("four players, each seeing the other three", async () => {
      const views = await Promise.all([state(first), state(second), state(third), state(fourth)]);
      const lines = await Promise.all([first, second, third, fourth].map((b) => text(b, "#coop-ping span")));
      return views[3]?.seat === 3 && views.every((view) => view?.round === 2) && lines.every((line) => othersIn(line) === 3);
    });
    if (process.env.COOP_SCREENSHOTS) {
      const { data } = await first.send("Page.captureScreenshot", { format: "png" });
      await writeFile(join(process.env.COOP_SCREENSHOTS, "four-players-host.png"), Buffer.from(data, "base64"));
    }
    const before = (await state(first)).players[2];
    await key(third, "KeyW");
    try {
      // Four browsers share the machine by now, and the third has only just joined.
      await waitFor("the host sees the third player move", async () => moved(before, (await state(first)).players[2]) > 0.65);
    } catch (error) {
      const seat = (view) => ({ tick: view?.tick, ...view?.players?.[2] });
      console.log(
        "The third player stood",
        before,
        "then on the host",
        seat(await state(first)),
        "and on their own page",
        seat(await state(third)),
      );
      throw error;
    } finally {
      await key(third, "KeyW", "keyup");
    }
    // Leave test room, from the pause menu, hands the seat back to its bot;
    // the room plays on for the rest.
    await press(third, "Escape");
    await waitFor("the third player's pause menu", () => third.evaluate("Boolean(document.querySelector('#leave-room'))"));
    // Asked twice: the first press says what it costs.
    await third.evaluate("document.querySelector('#leave-room').click(); document.querySelector('#leave-room').click()");
    await waitFor("the third seat emptied on the others' screens", async () => {
      const [host, last] = await Promise.all([text(first, "#coop-ping span"), text(fourth, "#coop-ping span")]);
      return othersIn(host) === 2 && othersIn(last) === 2;
    });
    assert.equal((await state(first)).phase, "playing");
  }

  if (!dropIn) {
    // After the round the squad stays together and moves: the host (squad
    // leader) picks another battlefield and mode, both pages rebuild it,
    // rejoin their seats and fight the next round there.
    await waitFor(
      "the second round to end on both screens",
      async () => {
        const views = await Promise.all([state(first), state(second)]);
        return views.every((view) => view?.round === 2 && view.phase === "ended");
      },
      (roundSeconds + 30 + phasePauses) * 1000,
    );
    await waitFor("both rematch screens to list the squad", async () => {
      const [host, guest] = await Promise.all([text(first, "#coop-roster"), text(second, "#coop-roster")]);
      return (
        host?.includes("2 of 4") &&
        /Player 1\s*you\s*squad leader/.test(host) &&
        /Player 1\s*squad leader/.test(guest ?? "") &&
        /Player 2\s*you/.test(guest ?? "")
      );
    });
    // The scoreboard marks the other person apart from the bots' names.
    assert.match((await text(first, "#menu .table .human-soldier .player-tag")) ?? "", /Player 2/);
    assert.equal(
      await second.evaluate("Boolean(document.querySelector('#coop-next-map'))"),
      false,
      "only the squad leader picks the next battle",
    );
    assert.match((await text(second, "#muster-match")) ?? "", /Player 1 is the leader/);
    const pick = (id, value) =>
      first.evaluate(`(() => { const pick = document.querySelector('#${id}'); pick.value = "${value}";
      pick.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    await pick("coop-next-map", "st-eloi");
    // Picking alone moves nobody: the leader presses the button when done.
    assert.match((await text(first, "#coop-next-go")) ?? "", /Go to St Eloi Craters/);
    await pick("coop-next-mode", "ctf");
    assert.equal(await first.evaluate("location.search.includes('st-eloi')"), false);
    await first.evaluate("document.querySelector('#coop-next-go').click()");
    await waitFor(
      "both pages moved to St Eloi Craters, capture the flag, and back in the squad lobby",
      async () => {
        const urls = await Promise.all([first.evaluate("location.search"), second.evaluate("location.search")]);
        const lobbies = await Promise.all([text(first, "#coop-rematch-status"), text(second, "#coop-rematch-status")]);
        return (
          urls.every((url) => url.includes("map=st-eloi") && url.includes("mode=ctf")) &&
          lobbies.every(Boolean) &&
          (await text(second, "#muster-match"))?.includes("St Eloi Craters") &&
          (await text(second, "#muster-match"))?.includes("Capture the flag") &&
          (await first.evaluate("document.querySelector('#primary:not(:disabled)') !== null")) &&
          (await second.evaluate("document.querySelector('#primary:not(:disabled)') !== null"))
        );
      },
      briefingLoad * 2,
    );
    await ready(first);
    await ready(second);
    const nextRound = await waitFor(
      "the squad's next round: capture the flag at the St Eloi craters, same seats",
      async () => {
        const views = await Promise.all([state(first), state(second)]);
        return (
          views.every(
            (view) =>
              view?.round === 3 && view.phase === "playing" && view.map === "st-eloi" && view.scoring === "ctf" && view.ctfFlags === 6,
          ) && views
        );
      },
      briefingLoad,
    );
    assert.deepEqual(
      nextRound.map((view) => view.seat),
      [0, 1],
    );
  }

  assert.deepEqual(browserErrors, []);
  console.log(`Co-op browser test passed on ${mapId}:`, results[0].cover, "destruction changes on both screens.");
  console.log(
    `Co-op browser test passed: invite copying and fallback, joins, movement, voiced salute and answer, reconnect, active and post-round reloads, shared result, ready cancellation, rematch, and pinned voiced regroup markers from both seats${mapId === "fort-vaux" ? ", and third and fourth players joining the running round and one leaving" : ", and the squad moving together to capture the flag at St Eloi Craters for the next round"}.`,
  );
} catch (error) {
  try {
    for (const [name, client] of [
      ["host", clients[0]],
      ["guest", clients[1]],
    ])
      if (client)
        console.error(
          "DIAG",
          name,
          JSON.stringify(
            await client.evaluate(`(() => { const v = window.sectorCoopReview?.(); return { href: location.href,
        status: document.querySelector("#coop-status")?.textContent, primary: document.querySelector("#primary")?.outerHTML.slice(0, 160),
        ...(v && { tick: v.tick, phase: v.phase, voices: v.coopVoicesPlayed, salutes: v.salutes,
        salute: document.querySelector("#coop-salute")?.textContent, ping: document.querySelector("#coop-ping")?.textContent }) }; })()`),
          ),
        );
  } catch {
    /* diagnostics only */
  }
  for (const { name, log } of processes) console.error(`${name}:\n${log}`);
  if (browserErrors.length) console.error(browserErrors.join("\n"));
  throw error;
} finally {
  for (const client of clients) client.close();
  await Promise.all(
    processes.map(({ child }) => {
      if (!child.pid || child.exitCode !== null || child.signalCode) return;
      const exited = new Promise((resolve) => child.once("exit", resolve));
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {
        return;
      }
      return Promise.race([exited, delay(3_000, undefined, { ref: false })]);
    }),
  );
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
