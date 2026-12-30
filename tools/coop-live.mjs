// Live co-op check: two headless Chrome players play co-op on the deployed
// site through the deployed Cloudflare Worker, the way anyone does: the host
// opens the landing page and clicks Raise a co-op squad, unticks Open squad so
// the test squad stays off the public Join a squad list, and joins; the guest
// opens the host's invite link and joins. Both must see each other in the
// same round. It runs after the site and Worker deploy, so a site and Worker
// on different game versions ("This client has a different game version")
// fail the pipeline instead of reaching players. That refusal exits with 75:
// for a moment after a deploy an edge can still answer with the old Worker, so
// the pipeline tries again a little later before it counts.
//
// The live site has no automation hooks (they exist on loopback only), so this
// drives the page the way a player does and reads only what is on screen.
//   REVIEW_BASE_URL  the published site, e.g. https://bellummagnum.com/
//   COOP_MAP         battlefield to raise the squad on (default fort-vaux)
//
// Profile mode (.github/workflows/coop-profile.yml): COOP_PROFILE_SECONDS set
// plays that long with &netprofile on both players, then saves both match
// profiles (src/coop/net-profile.ts) and summarises them with
// tools/net-profile.mjs. COOP_URL (the Worker) adds the squad's own /stats.
// The runners draw with SwiftShader, so frame rate there says nothing about
// players' machines; the snapshot timing, round trip and the room's tick rate
// are the Cloudflare side and are real.
import { spawn, execFileSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { CDP } from "./cdp.mjs";

const base = process.env.REVIEW_BASE_URL;
const profileSeconds = Number(process.env.COOP_PROFILE_SECONDS ?? 0);
const profiling = profileSeconds > 0;
const mapId = process.env.COOP_MAP ?? "fort-vaux";
const out = process.argv[2] ?? (profiling ? "playtest-artifacts/coop-profile" : "playtest-artifacts/coop-live");
if (!base) throw Error("Set REVIEW_BASE_URL to the published site.");
// The squad's name, once raised. The run logs are public, so it is never printed.
let room = "";
const hide = (text) => (room ? String(text).split(room).join("<squad>") : String(text));

const profile = await mkdtemp(join(tmpdir(), "sector-control-coop-live-"));
await mkdir(out, { recursive: true });
// The page settings these headless players use on top of a player's link.
const testParams = { quality: "low", ...(profiling ? { netprofile: "", render: "0" } : {}) };
const withTestParams = (href) => {
  const link = new URL(href, base);
  for (const [k, v] of Object.entries(testParams)) link.searchParams.set(k, v);
  return link.href;
};
// The website's co-op page, where a squad is raised.
const coopPage = new URL("co-op/", base);
coopPage.search = new URLSearchParams({ map: mapId, ...testParams }).toString();
const players = [];
const errors = [];
const briefingLoad = 90_000;

async function waitFor(label, check, timeout = 90_000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    for (const p of players) if (p.chrome.exitCode !== null) throw Error(`${p.name}'s Chrome exited while waiting for ${label}`);
    try {
      const result = await check();
      if (result) return result;
    } catch (error) {
      if (!/context was destroyed|Cannot find context|Cannot find default execution context/.test(String(error))) throw error;
    }
    await delay(250);
  }
  throw Error("Timed out waiting for " + label);
}

async function open(name, address) {
  const userData = join(profile, name);
  const chrome = spawn(
    process.env.CHROME_PATH ?? "/usr/bin/google-chrome",
    [
      "--headless=new",
      ...(process.env.CHROME_NO_SANDBOX ? ["--no-sandbox"] : []),
      `--user-data-dir=${userData}`,
      "--remote-debugging-port=0",
      "--remote-debugging-address=127.0.0.1",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--mute-audio",
      `--window-size=${profiling ? "320,200" : "960,640"}`,
      ...(profiling
        ? ["--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows"]
        : []),
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "ignore"] },
  );
  const player = { name, chrome };
  players.push(player);
  const port = await waitFor(`${name}'s Chrome`, async () => {
    try {
      return (await readFile(join(userData, "DevToolsActivePort"), "utf8")).split("\n")[0];
    } catch {
      return false;
    }
  });
  const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page");
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  const client = (player.client = new CDP(socket));
  client.on("Runtime.exceptionThrown", ({ exceptionDetails }) =>
    errors.push(`${name}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`),
  );
  client.on("Runtime.consoleAPICalled", (p) => {
    if (p.type === "error" || p.type === "assert") errors.push(`${name}: ${p.args.map((a) => a.value ?? a.description ?? "").join(" ")}`);
  });
  client.on("Network.responseReceived", (p) => {
    if (p.response.status >= 400 && !p.response.url.endsWith("/favicon.ico"))
      errors.push(`${name}: HTTP ${p.response.status}: ${p.response.url}`);
  });
  await client.send("Runtime.enable");
  await client.send("Network.enable");
  await client.send("Page.enable");
  await client.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  if (profiling) {
    player.downloads = join(out, name.toLowerCase());
    await mkdir(player.downloads, { recursive: true });
    await client.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: player.downloads });
  }
  await client.send("Page.navigate", { url: address });
  return client;
}
// Presses the website's button; the battlefield then loads behind the loading
// screen and the page joins the squad by itself.
async function press(client, name, button) {
  await waitFor(
    `${name}'s ${button} button`,
    () => client.evaluate(`Boolean(document.querySelector('${button}:not(:disabled)'))`),
    briefingLoad,
  );
  await client.evaluate(`document.querySelector('${button}').click()`);
}
const mustered = (client, name) =>
  waitFor(
    `${name}'s place in the muster`,
    async () => {
      await noRefusal(name, client);
      return client.evaluate("Boolean(document.querySelector('#coop-muster #muster-invite'))");
    },
    briefingLoad,
  );

const status = (client) => client.evaluate("document.querySelector('#coop-status')?.textContent ?? ''");
// By the name in his own service record (src/soldier-name.ts): "J. Hartley".
const ownName = /\p{Lu}\. \p{L}+/u;
const teammate = (client) => client.evaluate("document.querySelector('#coop-teammate:not([hidden])')?.textContent ?? ''");
// Anything the server refused with ends the wait at once, with its own words.
const refusal = /different game version|timed out|invalid|full|not accept|could not|unreachable|closed/i;
async function noRefusal(name, client) {
  const text = await status(client);
  if (refusal.test(text)) throw Error(`${name} was refused: "${hide(text)}"`);
  return text;
}

const saved = async (player) => (await readdir(player.downloads)).find((f) => /^sector-control-coop-.*\.json(\.gz)?$/.test(f));
const key = (client, type, code, keyName = code) =>
  client.send("Input.dispatchKeyEvent", {
    type,
    code,
    key: keyName,
    windowsVirtualKeyCode: { KeyW: 87, KeyA: 65, KeyD: 68, F9: 120 }[code],
  });

// Both players play for profileSeconds (walking on and off so inputs flow and
// the room has movement to send), then F9 saves each profile, unless the round
// ended first and &netprofile already saved it at the final whistle.
async function playAndProfile(host, guest) {
  const clients = [host, guest];
  const until = Date.now() + profileSeconds * 1000;
  let step = 0,
    stats;
  // The runner's own round trip to the Worker, apart from the browsers' frame
  // loop: a plain HTTPS request to the room's /stats every few seconds.
  const statsUrl = process.env.COOP_URL && new URL(`coop/${room}/stats`, process.env.COOP_URL.replace(/\/?$/, "/"));
  const rtts = [];
  const probe = async () => {
    if (!statsUrl) return;
    const t = performance.now();
    try {
      const response = await fetch(statsUrl, { cache: "no-store" });
      const body = response.ok ? await response.json() : undefined;
      rtts.push(performance.now() - t);
      if (body) stats = body;
    } catch (error) {
      console.error("Worker stats unavailable: " + hide(error));
    }
  };
  console.log(`Profiling ${profileSeconds} s on ${mapId}…`);
  while (Date.now() < until) {
    for (const p of players) if (p.chrome.exitCode !== null) throw Error(`${p.name}'s Chrome exited while profiling`);
    if ((await Promise.all(players.map(saved))).every(Boolean)) break;
    await noRefusal("Host", host);
    await noRefusal("Guest", guest);
    await probe();
    const move = ["KeyW", "KeyA", "KeyW", "KeyD"][step++ % 4];
    await Promise.all(clients.map((c) => key(c, "keyDown", move, move.slice(3).toLowerCase())));
    await delay(Math.min(3000, Math.max(0, until - Date.now())));
    await Promise.all(clients.map((c) => key(c, "keyUp", move, move.slice(3).toLowerCase())));
    await delay(Math.min(2000, Math.max(0, until - Date.now())));
  }
  // The room keeps five minutes of one-second windows: read them while it still has players.
  await probe();
  if (stats)
    await writeFile(join(out, "worker-stats.json"), hide(JSON.stringify({ ...stats, runnerRoundTripMs: rtts.map(Math.round) }, null, 1)));
  for (const [i, p] of players.entries())
    if (!(await saved(p))) {
      await key(clients[i], "keyDown", "F9");
      await key(clients[i], "keyUp", "F9");
    }
  const files = await waitFor(
    "both profiles to download",
    async () => {
      const names = await Promise.all(players.map(saved));
      return names.every((n) => n && !n.endsWith(".crdownload")) && names.map((n, i) => join(players[i].downloads, n));
    },
    120_000,
  );
  execFileSync(process.execPath, [new URL("./net-profile.mjs", import.meta.url).pathname, ...files, "--out", out], { stdio: "inherit" });
  if (stats?.lastFiveMinutes) {
    const s = stats.lastFiveMinutes;
    const lines = [
      "",
      "## The Worker's own view (/stats, last five minutes)",
      "",
      `- ${s.seconds} s of one-second windows, ${s.soldiers} soldiers at most.`,
      `- Ticks a second: mean ${s.ticksPerSecond.mean}, worst second ${s.ticksPerSecond.min} (${s.ticksPerSecond.due ?? 30} due). Ticks owed at most ${s.behindMaxTicks}, timer gap at most ${s.timerGapMaxMs} ms, ${s.lateTimers} late timers.`,
      `- Snapshots ${s.snapshotsPerSecond} a second, ${Math.round(s.snapshotBytes.mean / 1024)} KB mean (max ${Math.round(s.snapshotBytes.max / 1024)} KB), ${s.kbOutPerSecondPerPlayer} KB/s to each player.`,
      `- Inputs a second (per seat, host first): ${s.inputsPerSecond.join(" / ")}; folded ${s.folded.join(" / ")}; backlog max ${s.backlogMax.join(" / ")}. Real players send up to 45; the headless players send one an animation frame, so the room carries a lighter input load here.`,
    ];
    if (rtts.length) {
      const sorted = rtts.toSorted((a, b) => a - b),
        at = (q) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]);
      lines.push(
        `- The runner's HTTPS round trip to the Worker (${rtts.length} requests, not tied to the browsers' frames): p50 ${at(0.5)} ms, p95 ${at(0.95)} ms, max ${at(1)} ms.`,
      );
    }
    lines.push(
      "",
      "Reading this run: the runners draw with SwiftShader at about one frame a second, so FPS, frame times and inputs a second above are not a player's. Snapshot gaps, sizes, the room's ticks and the runner's round trip are the live Worker.",
    );
    await writeFile(join(out, "summary.md"), (await readFile(join(out, "summary.md"), "utf8")) + lines.join("\n") + "\n");
  }
  console.log(`Co-op profile written to ${join(out, "summary.md")}.`);
}

let passed = false;
try {
  // The host raises a squad on the co-op page, as a player does, invite-only
  // so the test squad stays off the public list.
  const host = await open("Host", coopPage.href);
  await waitFor("the co-op page's Make squad button", () => host.evaluate("Boolean(document.querySelector('#raise-squad'))"), briefingLoad);
  const listed = await host.evaluate(
    "(() => { const box = document.querySelector('#squad-listed'); if (!box) return null; if (box.checked) box.click(); return box.checked; })()",
  );
  if (listed !== false) throw Error("The co-op page has no Open squad switch to turn off.");
  await press(host, "Host", "#raise-squad");
  room = await waitFor("the squad's address", () => host.evaluate("new URLSearchParams(location.search).get('coop') ?? ''"));
  if (!/^sq-/.test(room)) throw Error("Make squad opened no squad.");
  await mustered(host, "Host");
  // The guest follows the invite link the muster copies.
  const invite = await host.evaluate(
    "(document.querySelector('#muster-invite').click(), document.querySelector('#muster-invite-url').value)",
  );
  if (!invite.includes(room)) throw Error("The muster shows no invite link.");
  const guest = await open("Guest", withTestParams(invite));
  await press(guest, "Guest", "#join-invite");
  await mustered(guest, "Guest");
  // Both soldiers stand in the squad's muster; the round starts when both are ready.
  await waitFor(
    "both players in the muster",
    async () => {
      await noRefusal("Host", host);
      await noRefusal("Guest", guest);
      const rosters = await Promise.all([host, guest].map((p) => p.evaluate("document.querySelector('#coop-roster')?.textContent ?? ''")));
      return (
        rosters.every((r) => r.includes("2 of 4")) &&
        (await guest.evaluate("Boolean(document.querySelector('#coop-muster #primary, #primary:not(:disabled)'))"))
      );
    },
    120_000,
  );
  for (const player of [guest, host]) await player.evaluate("document.querySelector('#primary:not(:disabled)')?.click()");
  await waitFor(
    "both players to see their teammate in the round",
    async () => {
      await noRefusal("Host", host);
      await noRefusal("Guest", guest);
      return ownName.test(await teammate(host)) && ownName.test(await teammate(guest));
    },
    120_000,
  );
  if (profiling) await playAndProfile(host, guest);
  if (errors.length) throw Error(`${errors.length} browser errors`);
  passed = true;
  if (!profiling)
    console.log(
      `Live co-op passed on ${mapId}: the host raised an invite-only squad, the guest joined by its invite link, and both saw each other.`,
    );
} catch (error) {
  for (const { name, client } of players)
    if (client) {
      try {
        console.error(`${name}: status "${hide(await status(client))}"`);
        const { data } = await client.send("Page.captureScreenshot", { format: "png" });
        await writeFile(join(out, `${name.toLowerCase()}-failure.png`), Buffer.from(data, "base64"));
      } catch {
        /* diagnostics only */
      }
    }
  for (const e of errors) console.error("  " + hide(e).slice(0, 500));
  console.error(hide(error?.stack ?? error));
  process.exitCode = /different game version/.test(String(error?.message)) ? 75 : 1;
} finally {
  // Leaving through the page frees the seats for real players straight away.
  for (const { client } of players) {
    try {
      await client.send("Page.navigate", { url: "about:blank" });
    } catch {
      /* closing anyway */
    }
  }
  await delay(500);
  for (const { client, chrome } of players) {
    try {
      client?.close();
    } catch {
      /* */
    }
    chrome.kill("SIGTERM");
  }
  await writeFile(
    join(out, "report.json"),
    JSON.stringify({ map: mapId, passed, ...(profiling ? { profileSeconds } : {}), errors: errors.map(hide) }, null, 2),
  );
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
