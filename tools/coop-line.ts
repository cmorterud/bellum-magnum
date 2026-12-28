// A live room as a player's line delivers it, with no page in the way: the real
// CoopClient joins the published site's Worker from a bare process, stands still
// for a few minutes and times every snapshot. What is uneven here is the room or
// the road from it; what is uneven only on a page is the page
// (.github/workflows/coop-profile.yml, "line").
//   COOP_URL=https://bellummagnum.com node <bundle> --maps gallipoli,ypres --seconds 90 [--players 2]
import * as side from "./coop-sim-side";
import { newSquadRoom } from "../src/coop/squads";

const argv = process.argv.slice(2);
const flag = (name: string, fallback: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const base = process.env.COOP_URL ?? "https://bellummagnum.com",
  seconds = Number(flag("seconds", "90")),
  players = Number(flag("players", "2"));

/** Every connection says where it comes from, as a browser would. */
const Plain = globalThis.WebSocket;
globalThis.WebSocket = class extends Plain {
  constructor(url: string | URL) {
    super(url, { headers: { Origin: new URL(base).origin } } as never);
  }
} as typeof WebSocket;

const spread = (values: number[]) => {
  const s = values.toSorted((a, b) => a - b),
    at = (q: number) => Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? NaN);
  return `${at(0.5)} / ${at(0.95)} / ${at(0.99)} / ${at(1)}`;
};
const delay = (ms: number) => new Promise((done) => setTimeout(done, ms));

type Arrival = { at: number; gap: number; jitter: number; latency?: number };
async function play(map: string) {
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
  const crew = Array.from({ length: players }, () => ({ arrivals: [] as Arrival[], errors: [] as string[], last: 0 }));
  const clients = [];
  for (const one of crew) {
    const client = new side.CoopClient(
      url,
      "rifleman",
      {
        waiting: () => {},
        state: () => {},
        rematch: () => {},
        reconnecting: () => one.errors.push("connection lost"),
        error: (message) => one.errors.push(message),
      },
      built,
      setup,
    );
    client.probe = {
      arrival: (at, _tick, _bytes, _parse, _queued, _delay, jitter, latency) => {
        if (one.last) one.arrivals.push({ at, gap: at - one.last, jitter, latency });
        one.last = at;
      },
      shown: () => {},
      input: () => {},
      mark: () => {},
    };
    clients.push(client);
    await delay(1500);
  }
  clients[0].startNow();
  const input = setInterval(() => {
    for (const client of clients) {
      client.alpha(performance.now());
      if (client.round > 0) client.input(side.idle());
    }
  }, 1000 / 60);
  await delay(3000);
  ownLate = 0;
  for (const one of crew) one.arrivals.length = 0;
  await delay(seconds * 1000);
  clearInterval(input);
  clearInterval(own);
  for (const client of clients) client.leave();
  for (const [i, { arrivals, errors }] of crew.entries()) {
    const uneven = arrivals.filter((a) => a.jitter > 80).length;
    console.log(
      `| ${map} | ${i + 1} | ${(arrivals.length / seconds).toFixed(1)} | ${spread(arrivals.map((a) => a.gap))} | ${arrivals.filter((a) => a.gap > 100).length} | ${spread(arrivals.map((a) => a.jitter))} | ${((100 * uneven) / Math.max(1, arrivals.length)).toFixed(1)}% | ${spread(arrivals.flatMap((a) => (a.latency === undefined ? [] : [a.latency])))} | ${Math.round(ownLate)} | ${errors.join("; ")} |`,
    );
    const start = arrivals[0]?.at ?? 0;
    const stalls = arrivals.filter((a) => a.gap > 100).slice(0, 20);
    if (stalls.length)
      console.error(
        `${map}, player ${i + 1}, gaps: ${stalls.map((a) => `${Math.round(a.gap)} ms at ${((a.at - start) / 1000).toFixed(1)} s`).join(", ")}`,
      );
  }
}

console.log(`# The line to ${new URL(base).host}, with no page\n`);
console.log(
  "| Map | Player | Snapshots/s | Gap ms p50/p95/p99/max | Gaps > 100 ms | Jitter ms p50/p95/p99/max | Time over 80 ms | Input round trip ms | This process late, max ms | Errors |",
);
console.log("|---|---|---|---|---|---|---|---|---|---|");
for (const map of flag("maps", "gallipoli").split(",")) await play(map);
process.exit(0);
