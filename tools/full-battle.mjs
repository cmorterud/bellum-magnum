// A full public battle: 32 automatic players over real connections to a local
// Worker, several battles in a row, while some come late, leave, drop out,
// reload or lose their Wi-Fi, and everybody moves to the next battlefield by
// vote. Nothing is drawn, so one machine with four cores carries it. Run it by
// itself: it needs all of them. Never point it at the live game.
//
//   node tools/full-battle.mjs [--maps spring-offensive,trenches,verdun] [--players 32]
//     [--seconds 240]  each battle cut to this (30 to 480); without it they run as players get them, intro included
//     [--servers]      the battle runs in a container, as live ones do (Docker, and npm run battles:build first; no memory readings)
//     [--calm]         nobody leaves, drops out or reloads
//     [--no-memory]    leaves out the readings of the server's memory, which hold it up for a moment
//     [--processes 8] [--out playtest-artifacts/full-battle]
//
// It fails when a player is put out, loses his place or his connection without
// being cut off, sees another battle than the rest, or stands still; when the
// next battle never begins; and when the server reports an error or falls behind.
import { execFileSync, fork, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { battleSummary, summarize } from "./full-battle-report.mjs";

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const maps = flag("maps", "spring-offensive,trenches,verdun").split(",");
const count = Number(flag("players", "32"));
const seconds = flag("seconds") && Number(flag("seconds"));
const calm = argv.includes("--calm");
const servers = argv.includes("--servers");
const out = resolve(flag("out", "playtest-artifacts/full-battle"));
const port = Number(flag("port", "8787"));
const inspector = port + 1000;
const room = `pb-${Array.from({ length: 12 }, () => "abcdefghjkmnpqrstuvwxyz23456789"[Math.floor(Math.random() * 31)]).join("")}`;
const problems = [];
const problem = (text) => {
  if (problems.length < 100) problems.push(text);
  console.log(`  !! ${text}`);
};
const began = Date.now();
const say = (text) => console.log(`${String(Math.round((Date.now() - began) / 1000)).padStart(5)} s  ${text}`);

mkdirSync(join(out, ".build"), { recursive: true });
const bundle = (entry, file) =>
  execFileSync(
    "npx",
    // biome-ignore format: a command line reads best as one
    ["esbuild", entry, "--bundle", "--platform=node", "--format=esm", "--target=node22", `--outfile=${join(out, ".build", file)}`, "--log-level=warning"],
    { stdio: "inherit" },
  );
bundle("tools/coop-sim-side.ts", "side.mjs");
bundle("tools/full-battle-players.ts", "players.mjs");

// ---- the server ----
const store = mkdtempSync(join(tmpdir(), "full-battle-"));
// Wrangler gives --var to the first Worker alone; the second reads this file.
const serverVars = "worker/battles/.dev.vars";
if (servers) writeFileSync(serverVars, seconds ? `COOP_TEST_SECONDS=${seconds}\n` : "");
const server = spawn(
  process.execPath,
  // biome-ignore format: a command line reads best as one
  ["node_modules/wrangler/bin/wrangler.js", "dev", "--local", "--config", "worker/wrangler.jsonc", ...(servers ? ["--config", "worker/battles/wrangler.jsonc"] : []), "--ip", "127.0.0.1", "--port", String(port),
    "--inspector-port", String(inspector), "--persist-to", store, ...(seconds ? ["--var", `COOP_TEST_SECONDS:${seconds}`] : [])],
  { detached: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WRANGLER_SEND_METRICS: "false" } },
);
const hosts = [];
const stop = () => {
  for (const host of hosts) {
    host.removeAllListeners("exit");
    host.kill();
  }
  try {
    process.kill(-server.pid);
  } catch {
    /* already gone */
  }
  rmSync(store, { recursive: true, force: true });
  if (servers) rmSync(serverVars, { force: true });
};
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    stop();
    process.exit(1);
  });
for (const stream of [server.stdout, server.stderr])
  stream.on("data", (chunk) => {
    for (const line of String(chunk).split("\n"))
      if (/\[ERROR\]|Uncaught|Co-op room .* failed|(report|cap \w+) dropped/.test(line)) problem(`server: ${line.slice(0, 500)}`);
  });
const get = (path) =>
  fetch(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(5000), headers: { Origin: "http://127.0.0.1:4173" } });
const stats = () =>
  get(`/coop/${room}/stats`)
    .then((r) => r.json())
    .catch(() => undefined);
for (let tries = 0; (await get("/coop/hello").catch(() => undefined))?.status !== 426; tries++) {
  if (tries > 120) throw Error("The local Worker never answered");
  await delay(500);
}

/** The room's clock second by second, by its own record, which keeps five minutes. */
async function clock(battle, s) {
  s ??= await stats();
  if (s?.round !== battle.round) return;
  for (const w of s.windows) {
    if (w.at <= battle.clockAt) continue;
    battle.clockAt = w.at;
    // The room steps 60 times a second, half a tick each.
    battle.windows.push(+((w.ticks * 30 * 1000) / (w.dueTicks * w.windowMs)).toFixed(1));
    battle.sent.push(Math.round((w.publishes * 1000) / w.windowMs));
  }
}

/** The Worker's memory in MB after a collection, by its inspector: Cloudflare allows 128. */
async function heap() {
  let socket;
  try {
    const targets = await (await fetch(`http://127.0.0.1:${inspector}/json`, { signal: AbortSignal.timeout(3000) })).json();
    socket = new WebSocket(targets[0].webSocketDebuggerUrl, { headers: { Origin: "http://127.0.0.1" } });
    let id = 0;
    const ask = (method) =>
      new Promise((resolve, reject) => {
        const n = ++id;
        setTimeout(() => reject(Error("no answer")), 8_000);
        socket.addEventListener("close", ({ reason }) => reject(Error(reason || "closed")));
        socket.addEventListener("message", ({ data }) => {
          const m = JSON.parse(data);
          if (m.id === n) resolve(m.result ?? {});
        });
        socket.send(JSON.stringify({ id: n, method }));
      });
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve);
      socket.addEventListener("error", reject);
    });
    for (const method of ["Runtime.enable", "HeapProfiler.enable", "HeapProfiler.collectGarbage"]) await ask(method);
    const { usedSize, backingStorageSize = 0 } = await ask("Runtime.getHeapUsage");
    return Math.round((usedSize + backingStorageSize) / 2 ** 20);
  } catch (error) {
    console.log(`  no memory reading: ${error.message ?? error}`);
    return undefined;
  } finally {
    // Only one may watch at a time.
    socket?.close();
  }
}

// ---- the players ----
const processes = Number(flag("processes", "8"));
const building = [];
const reports = new Map();
const said = new Map();
let late = 0;
for (let i = 0; i < processes; i++) {
  const ids = Array.from({ length: count }, (_, id) => id).filter((id) => id % processes === i);
  const options = { ids, sideUrl: pathToFileURL(join(out, ".build", "side.mjs")).href, port, room, route: maps, loadMs: [6_000, 25_000] };
  const host = fork(join(out, ".build", "players.mjs"), [JSON.stringify(options)], { execArgv: ["--max-old-space-size=4096"] });
  hosts.push(host);
  const ready = new Promise((resolve, reject) => {
    host.on("exit", (code) => {
      problem(`a process of players ended (${code})`);
      reject(Error("players gone"));
    });
    host.on("message", (m) => {
      if (m.ready) resolve();
      if (m.reports) {
        late = Math.max(late, m.lateMs);
        for (const r of m.reports) reports.set(r.id, r);
      }
      if (m.agree) {
        const first = said.get(m.agree);
        if (!first) said.set(m.agree, { value: m.value, id: m.id });
        else if (first.value !== m.value)
          problem(`players ${first.id} and ${m.id} disagree at ${m.agree}: ${first.value.slice(0, 200)} | ${m.value.slice(0, 200)}`);
      }
    });
  });
  building.push(ready);
}
await Promise.all(building);
const tell = (id, order) => hosts[id % processes].send({ id, ...order });
const look = async () => {
  for (const host of hosts) host.send({ do: "report" });
  await delay(1000);
};
const list = () => [...reports.values()];
const inBattle = () => list().filter((r) => r.state !== "away");
const away = () => list().filter((r) => r.state === "away" && !coming.has(r.id));
// Players told to come who haven't shown up as loading yet.
const coming = new Set();
const entered = new Map();
const enter = (id, map) => {
  entered.set(id, Date.now());
  coming.add(id);
  setTimeout(() => coming.delete(id), 3000);
  tell(id, { do: "enter", map });
};
const pick = (of) => of[Math.floor(Math.random() * of.length)];

// ---- the battles ----
const battles = [];
let done = false;
try {
  say(`${count} players, ${maps.join(" then ")}, room ${room}`);
  enter(0, maps[0]);
  for (let round = 1; round <= maps.length; round++) {
    const map = maps[round - 1],
      battle = { round, map, windows: [], sent: [], clockAt: "", heapMB: [], players: 0, snapshotsPerSecond: [], events: {} };
    battles.push(battle);
    const waiting = Date.now();
    let first;
    while (!(first = list().find((r) => r.round === round && r.phase === "playing"))) {
      if (Date.now() - waiting > 150_000) throw Error(`battle ${round} never began`);
      await look();
    }
    battle.breakSeconds = Math.round((Date.now() - waiting) / 1000);
    say(`battle ${round} on ${first.map} began${first.map === map ? "" : ` (wanted ${map})`}`);
    const start = Date.now();
    const did = (what) => (battle.events[what] = (battle.events[what] ?? 0) + 1);
    let arrivals = round === 1 ? 1 : count,
      nextEvent = start + 60_000,
      nextHeap = start,
      hiccup = calm ? Infinity : start + (seconds ? seconds * 600 : 150_000),
      still = new Map(),
      slow = new Map(),
      before = new Map();
    for (;;) {
      await look();
      const now = Date.now(),
        here = inBattle(),
        playing = here.filter((r) => r.round === round && r.phase === "playing");
      battle.players = Math.max(battle.players, playing.length);
      if (here.some((r) => r.round === round && r.phase === "ended")) break;
      // The battle is won and plays out for a few seconds: some lose the connection right then.
      if (!calm && !battle.closing && here.some((r) => r.round === round && r.phase === "ending")) {
        battle.closing = true;
        did("dropped out as it was won");
        const last = playing.concat(here).slice(0, 6);
        for (const [i, order] of [
          { do: "cut", ms: 2000 },
          { do: "cut", ms: 5000 },
          { do: "cut", ms: 25_000 },
          { do: "reload" },
          { do: "leave" },
          { do: "quit" },
        ].entries())
          if (last[i]) tell(last[i].id, order);
        continue;
      }
      if (now - start > (seconds ? seconds + 60 : 45 * 60) * 1000) throw Error(`battle ${round} is not over`);
      const tick = Math.max(0, ...playing.map((r) => r.tick));
      for (const r of playing) {
        const was = before.get(r.id);
        if (was && was.at < now) battle.snapshotsPerSecond.push(Math.round(((r.snapshots - was.snapshots) * 1000) / (now - was.at)));
        before.set(r.id, { at: now, snapshots: r.snapshots });
        const s = still.get(r.id);
        if (!s || s.tick !== r.tick) still.set(r.id, { tick: r.tick, at: now });
        else if (now - s.at > 75_000) {
          problem(`player ${r.id} has stood still since tick ${r.tick} (${r.map})`);
          s.at = Infinity;
        }
        // Once behind the battle (30 ticks a second), a player has a minute to catch up:
        // the others in his process stand still while one of them builds a battlefield.
        const behind = r.cutOff ? 0 : (tick - r.tick) / 30;
        battle.behind = Math.max(battle.behind ?? 0, behind);
        if (behind < 5) slow.set(r.id, now);
        else if (now - (slow.get(r.id) ?? now) > 60_000) {
          problem(`player ${r.id} is ${behind.toFixed(0)} s behind the battle (${r.map})`);
          slow.set(r.id, Infinity);
        } else if (!slow.has(r.id)) slow.set(r.id, now);
      }
      // Everyone the battle has kept a place for is back in it within a minute and a half.
      if (now - start > 90_000 && !battle.checked) {
        battle.checked = true;
        // One who only came lately may still be building the battlefield, or be sent on to another first.
        for (const r of here)
          if (r.round !== round && now - (entered.get(r.id) ?? 0) > 60_000 && now - start < 95_000)
            problem(`player ${r.id} is not in battle ${round}: ${r.state}, round ${r.round}`);
      }
      if (now > nextHeap) {
        nextHeap = now + 60_000;
        await clock(battle);
        const mb = await heap();
        if (mb) battle.heapMB.push(mb);
        say(
          `tick ${tick}, ${playing.length} playing of ${here.length}, ${battle.windows.at(-1) ?? "no"} ticks a second, server memory ${mb} MB, players' frames ${late.toFixed(0)} ms late, the furthest behind so far ${(battle.behind ?? 0).toFixed(1)} s`,
        );
        late = 0;
      }
      // They arrive a handful at a time, as friends do.
      if (arrivals < count && now - start > (arrivals / count) * 45_000)
        for (let n = 1 + Math.floor(Math.random() * 7); n > 0 && arrivals < count; n--) enter(arrivals++, first.map);
      if (calm || now < nextEvent || (seconds && now - start > (seconds - 10) * 1000)) continue;
      nextEvent = now + 5_000 + Math.random() * 10_000;
      if (now > hiccup) {
        hiccup = Infinity;
        did("everyone cut off");
        say("everyone is cut off for two seconds");
        for (const r of here) tell(r.id, { do: "cut", ms: 2000 });
        continue;
      }
      const gone = away();
      if (gone.length && (gone.length > 3 || Math.random() < 0.5)) {
        did("joined");
        enter(pick(gone).id, first.map);
        continue;
      }
      // Not one who is still cut off: twice in a row keeps him away longer than the minute his place is held.
      const connected = playing.filter((r) => !r.cutOff);
      const { id } = pick(connected.length ? connected : [{ id: 0 }]);
      const [what, order] = pick([
        ["left", { do: "leave" }],
        ["closed the page", { do: "quit" }],
        ["reloaded", { do: "reload" }],
        ["cut off for 1 s", { do: "cut", ms: 1000 }],
        ["cut off for 12 s", { do: "cut", ms: 12_000 }],
        ["cut off for 40 s", { do: "cut", ms: 40_000 }],
        ["stalled for 3 s", { do: "stall", ms: 3000 }],
      ]);
      did(what);
      tell(id, order);
    }
    battle.seconds = Math.round((Date.now() - start) / 1000);
    // The last pages see it a few seconds after the first.
    for (let tries = 0; tries < 6; tries++) await look();
    const s = await stats();
    await clock(battle, s);
    battle.server = s && { totals: s.totals, lastFiveMinutes: s.lastFiveMinutes };
    battle.heapMB.push((await heap()) ?? 0);
    const ended = list().filter((r) => r.rounds.some((x) => x.round === round));
    battle.finished = ended.length;
    say(`battle ${round} over after ${battle.seconds} s with ${ended.length} players at the end`);
    writeFileSync(join(out, "full-battle.json"), JSON.stringify({ battles, problems, players: list() }, null, 1));
    if (round < maps.length && !calm) {
      // Between battles: one leaves, one closes his page, and two more come in.
      const [a, b] = ended;
      if (a) tell(a.id, { do: "leave" });
      if (b) tell(b.id, { do: "quit" });
      for (const r of away().slice(0, 2)) enter(r.id, map);
    }
  }
  done = true;
} catch (error) {
  problem(error.message);
  console.log(JSON.stringify(await stats(), (k, v) => (k === "windows" ? undefined : v))?.slice(0, 3000));
} finally {
  stop();
}
for (const r of list()) for (const text of r.problems) problems.push(`player ${r.id}: ${text}`);
const result = summarize({ battles, problems, players: list(), wanted: maps.length, count });
writeFileSync(join(out, "full-battle.json"), JSON.stringify({ ...result, players: list() }, null, 1));
writeFileSync(join(out, "summary.md"), battleSummary(result));
console.log(`\n${battleSummary(result)}`);
process.exit(done && !result.problems.length ? 0 : 1);
