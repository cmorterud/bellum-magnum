// A live room as a player's line delivers it, with no page in the way: the real
// CoopClient joins the published site's Worker from a bare process, stands still
// for a few minutes and times every snapshot. What is uneven here is the room or
// the road from it; what is uneven only on a page is the page
// (.github/workflows/coop-profile.yml, "line").
//   COOP_URL=https://bellummagnum.com node <bundle> --maps gallipoli,ypres --seconds 90 [--players 2] [--times 5] [--loading 4]
// COOP_TRIAL_URL and COOP_TRIAL_KEY time a second server in turn with the first,
// battle for battle (docs/BATTLE_SERVERS.md).
import * as side from "./coop-sim-side";
import { newSquadRoom } from "../src/coop/squads";

const argv = process.argv.slice(2);
const flag = (name: string, fallback: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const live = process.env.COOP_URL ?? "https://bellummagnum.com",
  trial = process.env.COOP_TRIAL_URL,
  // Only the trial's own server is ever sent its key.
  headersFor = (address: string | URL): Record<string, string> => {
    const { origin, host } = new URL(address);
    const key: Record<string, string> = trial && host === new URL(trial).host ? { "X-Trial-Key": process.env.COOP_TRIAL_KEY ?? "" } : {};
    return { Origin: origin.replace(/^ws/, "http"), ...key };
  },
  seconds = Number(flag("seconds", "90")),
  players = Number(flag("players", "2")),
  loading = Number(flag("loading", "4"));

// Node has a sessionStorage of its own by now, one for the whole process: with it
// both players would hold the same seat and put each other out for ever.
Object.defineProperty(globalThis, "sessionStorage", { value: undefined, configurable: true });

const refusals: string[] = [];
/** Every connection says where it comes from, as a browser would. */
const Plain = globalThis.WebSocket;
globalThis.WebSocket = class extends Plain {
  constructor(url: string | URL) {
    super(url, { headers: headersFor(url) } as never);
    // Why a door stays shut, which a page is never told.
    this.addEventListener("close", ({ code, reason }) => refusals.push(`closed ${code} ${reason}`));
    this.addEventListener("error", (event) => {
      const { message, error } = event as ErrorEvent;
      refusals.push(`${message} ${(error as Error | undefined)?.cause ?? ""}`);
    });
  }
} as typeof WebSocket;

const spread = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b),
    at = (q: number) => Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? NaN);
  return `${at(0.5)} / ${at(0.95)} / ${at(0.99)} / ${at(1)}`;
};
const delay = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Where the way's time goes, while the battle is on: to Cloudflare's edge and, on the timing copy, on to the server's Durable Object and to the server. */
async function hops(url: URL, base: string) {
  const time = async (address: URL, headers: Record<string, string> = {}) => {
    const took: number[] = [];
    let said = "";
    for (let i = 0; i < 25; i++) {
      const asked = performance.now();
      said = await (await fetch(address, { headers: { ...headersFor(base), ...headers } })).text();
      took.push(performance.now() - asked);
      await delay(30);
    }
    // The first opens the connection.
    const s = took.slice(1).sort((a, b) => a - b);
    return { said, ms: `${s[0].toFixed(1)}/${s[s.length >> 1].toFixed(1)}` };
  };
  try {
    if (base !== trial) {
      const { said, ms } = await time(new URL("/cdn-cgi/trace", base));
      return `edge ${/colo=(\w+)/.exec(said)?.[1]} ${ms}`;
    }
    const at = new URL(url.pathname, base),
      found: string[] = [];
    for (const to of ["edge", "object", "server"]) {
      const { said, ms } = await time(at, { "X-Trial-Hop": to });
      found.push(`${to}${to === "edge" ? ` ${said}` : ""} ${ms}`);
    }
    const tried = await fetch(at, { headers: { ...headersFor(base), "X-Trial-Hop": "tried" } });
    return `${found.join(", ")}; servers tried, from the object: ${await tried.text()}`;
  } catch (error) {
    return `not timed: ${error}`;
  }
}

type Arrival = { at: number; tick: number; gap: number; jitter: number; latency?: number };
async function play(map: string, base: string) {
  const server = base === trial ? "trial" : "live";
  const setup = side.coopSetup(
      map as Parameters<typeof side.coopSetup>[0],
      side.battleSetup(map as Parameters<typeof side.battleSetup>[0]).tanks,
      false,
    ),
    { map: built } = await side.loadCoopBattle(setup.map, setup.mode),
    // The room's name lets anybody in: it is never printed.
    url = new URL(`/coop/${newSquadRoom()}`, base.replace(/^http/, "ws"));
  // This process's own late moments, so that they are not blamed on the line.
  let ownLate = 0,
    last = performance.now();
  const own = setInterval(() => {
    const now = performance.now();
    ownLate = Math.max(ownLate, now - last - 5);
    last = now;
  }, 5);
  // As a page does as it opens (src/boot.ts), and the time it then takes to load the battlefield.
  await fetch(new URL(`${url.pathname}/soon`, base), { method: "POST", headers: headersFor(base) }).catch(() => undefined);
  await delay(loading * 1000);
  const began = performance.now();
  const crew = Array.from({ length: players }, () => ({
    arrivals: [] as Arrival[],
    errors: [] as string[],
    marks: [] as string[],
    last: 0,
  }));
  const clients: InstanceType<typeof side.CoopClient>[] = [];
  for (const one of crew) {
    const asked = performance.now(),
      mark = (label: string) => void one.marks.push(`${label} after ${((performance.now() - asked) / 1000).toFixed(1)} s`);
    const client = new side.CoopClient(
      url,
      "rifleman",
      {
        waiting: () => mark("seated"),
        state: () => {},
        rematch: () => {},
        reconnecting: () => one.errors.push("connection lost"),
        error: (message) => one.errors.push(message),
      },
      built,
      setup,
    );
    client.probe = {
      arrival: (at, tick, _bytes, _parse, _queued, _delay, jitter, latency) => {
        if (one.last) one.arrivals.push({ at, tick, gap: at - one.last, jitter, latency });
        one.last = at;
      },
      shown: () => {},
      input: () => {},
      mark,
    };
    clients.push(client);
    await delay(1500);
  }
  // Asked until it begins: a server still starting hears nothing yet.
  const start = setInterval(() => {
    if (clients.some((c) => c.round > 0)) clearInterval(start);
    else for (const client of clients) client.startNow();
  }, 500);
  let stepped = Math.floor(((performance.now() - began) * 60) / 1000);
  const input = setInterval(() => {
    // As a page does it: 60 a second by the clock, whatever the interval keeps to.
    // The room reads the time from them (worker/player-clock.ts).
    const steps = Math.floor(((performance.now() - began) * 60) / 1000) - stepped;
    stepped += steps;
    for (const client of clients) {
      client.alpha(performance.now());
      for (let i = 0; i < steps; i++) if (client.round > 0) client.input({ ...side.idle(), x: Math.sin(performance.now() / 1500) });
    }
  }, 8);
  await delay(3000);
  ownLate = 0;
  for (const one of crew) one.arrivals.length = 0;
  // The room's own account of the same seconds: its clock is not this one's.
  await delay(seconds * 1000);
  const stats = await fetch(new URL(`${url.pathname}/stats`, base), { headers: headersFor(base) })
    .then(
      (r) =>
        r.json() as Promise<{ windows?: import("../src/coop/protocol").RoomStats[]; now: string; server?: Record<string, string | null> }>,
    )
    .catch(() => undefined);
  const way = await hops(url, base);
  clearInterval(start);
  clearInterval(input);
  clearInterval(own);
  for (const client of clients) client.leave();
  for (const [i, { arrivals, errors, marks }] of crew.entries()) {
    const uneven = arrivals.filter((a) => a.jitter > 80).length;
    console.log(
      `| ${server} | ${map} | ${i + 1} | ${(arrivals.length / seconds).toFixed(1)} | ${spread(arrivals.map((a) => a.gap))} | ${arrivals.filter((a) => a.gap > 100).length} | ${spread(arrivals.map((a) => a.jitter))} | ${((100 * uneven) / Math.max(1, arrivals.length)).toFixed(1)}% | ${spread(arrivals.flatMap((a) => (a.latency === undefined ? [] : [a.latency])))} | ${Math.round(ownLate)} | ${errors.join("; ")} |`,
    );
    if (errors.length || marks.length) console.error(`${map}, player ${i + 1}: ${marks.slice(0, 12).join(", ")}`);
    const start = arrivals[0]?.at ?? 0;
    // Second by second: the ticks the room got through by this clock, and the snapshots they came in.
    const by: string[] = [];
    for (let s = 0; s < seconds; s += 5) {
      const some = arrivals.filter((a) => a.at - start >= s * 1000 && a.at - start < (s + 5) * 1000);
      if (some.length < 2) continue;
      const span = (some.at(-1)!.at - some[0].at) / 1000;
      by.push(
        `${((some.at(-1)!.tick - some[0].tick) / span).toFixed(1)}t ${(some.length / span).toFixed(0)}s ${Math.round(Math.max(...some.map((a) => a.jitter)))}ms`,
      );
    }
    console.error(`${map}, player ${i + 1}, each 5 s, clock ticks (30 due), snapshots and worst jitter: ${by.join(" | ")}`);
    const stalls = arrivals.filter((a) => a.gap > 100).slice(0, 20);
    if (stalls.length)
      console.error(
        `${map}, player ${i + 1}, gaps: ${stalls.map((a) => `${Math.round(a.gap)} ms at ${((a.at - start) / 1000).toFixed(1)} s`).join(", ")}`,
      );
  }
  // How a late room catches up: the snapshots just after its worst stall. Even
  // gaps are a clock's doing; gaps that follow whole and half ticks are work.
  const seen = crew[0].arrivals,
    worst = seen.reduce((w, a, i) => (i > 0 && a.gap > seen[w].gap ? i : w), 0);
  console.error(
    `${map}, after the worst stall (ms since the last snapshot, h for a half tick): ${seen
      .slice(worst, worst + 90)
      .map((a) => `${a.gap.toFixed(1)}${Number.isInteger(a.tick) ? "" : "h"}`)
      .join(" ")}`,
  );
  const by = (half: boolean) => spread(seen.filter((a) => Number.isInteger(a.tick) !== half).map((a) => a.gap));
  console.error(`${map}, gap before a whole tick's snapshot ${by(false)}, before a half tick's ${by(true)}`);
  if (refusals.length) {
    const status = await fetch(url.href.replace(/^ws/, "http"), { headers: headersFor(base) }).then((r) => r.status);
    console.error(`${map}, refused: ${refusals.splice(0).slice(0, 6).join(" | ")}; the room's door says ${status} (426 is healthy)`);
  }
  // How late each snapshot is against the soonest of them all, for ten seconds.
  const { arrivals: fullest } = crew.reduce((a, b) => (b.arrivals.length > a.arrivals.length ? b : a)),
    first = fullest.filter((a) => a.at - fullest[0].at < 10_000),
    lateness = first.map((a) => a.at - (a.tick * 1000) / 30),
    soonest = Math.min(...lateness);
  console.error(
    `${map}, ms late, every tenth snapshot: ${lateness
      .filter((_, i) => i % 10 === 0)
      .map((l) => Math.round(l - soonest))
      .join(" ")}`,
  );
  console.error(`${map}, ran ${stats?.server ? `on a server in ${Object.values(stats.server).join(", ")}` : "in the live Worker"}`);
  if (way) console.error(`${map}, round trips, soonest/median ms: ${way}`);
  if (stats?.windows)
    console.error(
      `${map}, the room's own seconds (ms:steps/most at once/longest gap/looks past the timer/most it hid/most put forward): ${stats.windows
        .slice(-40)
        .map((w) => `${w.windowMs}:${w.ticks}/${w.burstMax}/${w.timerGapMaxMs}/${w.looks}/${w.hiddenMaxMs}/${w.correctedMaxMs}`)
        .join(" ")}`,
    );
}

console.log(`# The line to ${new URL(live).host}${trial ? ", in turn with the trial server" : ""}, with no page\n`);
console.log(
  "| Server | Map | Player | Snapshots/s | Gap ms p50/p95/p99/max | Gaps > 100 ms | Jitter ms p50/p95/p99/max | Time over 80 ms | Input round trip ms | This process late, max ms | Errors |",
);
console.log("|---|---|---|---|---|---|---|---|---|---|---|");
// One room says little: the same code is steady in one and seconds late in the next, by
// which machine it lands on. Each time round is a new room.
for (let time = 0; time < Number(flag("times", "1")); time++)
  for (const map of flag("maps", "gallipoli").split(",")) for (const base of trial ? [live, trial] : [live]) await play(map, base);
process.exit(0);
