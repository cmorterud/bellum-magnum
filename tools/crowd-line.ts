// Full public battles as their players' lines deliver them, on the private copy
// of the battle servers (.github/workflows/room-trial.yml, "players") or a local
// one: up to 32 players each, several battles at once. Every player is a bare
// socket that walks, turns and shoots, and times every snapshot without reading
// it, so one machine carries a crowd and what it measures is the server.
// tools/coop-line.ts joins with the game's own client, two or a few to a battle.
//   COOP_URL=http://127.0.0.1:9000 node <bundle> --maps verdun --players 32 --battles 1 --seconds 60
// Never the live game: its matchmaker would send real players into these battles.
import { newBattleRoom } from "../src/coop/squads";
import * as side from "./coop-sim-side";

const argv = process.argv.slice(2);
const flag = (name: string, fallback: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const base = process.env.COOP_TRIAL_URL ?? process.env.COOP_URL ?? "",
  key = process.env.COOP_TRIAL_KEY;
if (!key && !/^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(base)) throw Error("Only for the private copy or a local server");
const seconds = Number(flag("seconds", "60")),
  players = Number(flag("players", "32")),
  battles = Number(flag("battles", "1")),
  // How long the players take to come in.
  filling = Number(flag("filling", "10"));
const headers: Record<string, string> = { Origin: new URL(base).origin, ...(key ? { "X-Trial-Key": key } : {}) };
const delay = (ms: number) => new Promise((done) => setTimeout(done, ms));
const at = (values: number[], q: number) => {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? NaN;
};
const spread = (values: number[]) => [0.5, 0.95, 0.99, 1].map((q) => Math.round(at(values, q))).join(" / ");

class Walker {
  seated?: number;
  fighting?: number;
  readonly arrivals: { at: number; tick: number }[] = [];
  characters = 0;
  worst = "";
  private socket!: WebSocket;
  private left = false;
  private readonly began = performance.now();
  private readonly turn = Math.random() * 6;
  private round = 0;
  private sequence = 0;
  constructor(
    private readonly url: URL,
    private readonly join: object,
    private readonly headers: Record<string, string>,
  ) {
    this.connect();
  }
  private connect(tries = 1) {
    const socket = (this.socket = new WebSocket(this.url, { headers: this.headers } as never));
    let open = false;
    socket.addEventListener("open", () => {
      open = true;
      socket.send(JSON.stringify(this.join));
    });
    socket.addEventListener("close", ({ code, reason }) => {
      if (this.left) return;
      if (open) this.worst = `cut off after ${Math.round((performance.now() - this.began) / 1000)} s: ${code} ${reason}`;
      else void this.refused(tries);
    });
    // Its close says the same.
    socket.addEventListener("error", () => {});
    socket.addEventListener("message", ({ data }) => this.heard(String(data)));
  }
  /** Not let in: what the door says to a plain request, and another try, as the game's page makes. */
  private async refused(tries: number) {
    const answer = await fetch(this.url.href.replace(/^ws/, "http"), { headers: this.headers })
      .then(async (r) => `${r.status} ${(await r.text()).slice(0, 80).replaceAll(/\s+/g, " ")}`)
      .catch((error) => String(error));
    this.worst = `not let in ${tries} time${tries > 1 ? "s" : ""}, then: ${answer}`;
    await delay(1_000);
    if (!this.left && tries < 10) this.connect(tries + 1);
  }
  private heard(text: string) {
    const now = performance.now();
    this.characters += text.length;
    if (text.startsWith('{"type":"state"')) {
      this.fighting ??= (now - this.began) / 1000;
      this.round ||= Number(/"round":(\d+)/.exec(text)?.[1]);
      const tick = Number(/"tick":([\d.]+)/.exec(text)?.[1]);
      this.arrivals.push({ at: now, tick });
    } else if (text.startsWith('{"type":"waiting"')) this.seated ??= (now - this.began) / 1000;
    else if (/^{"type":"(error|notice)"/.test(text)) this.worst ||= JSON.parse(text).message;
  }
  step(now: number) {
    if (!this.round || this.socket.readyState !== WebSocket.OPEN) return;
    const t = now / 1000 + this.turn,
      command = {
        ...side.idle(),
        z: 1,
        x: Math.sin(t) * 0.3,
        yaw: Math.sin(t / 5) * 3,
        sprint: t % 7 < 4,
        fire: t % 7 > 5 && t % 1.5 < 0.2,
        firstPerson: true,
      };
    this.socket.send(JSON.stringify({ type: "input", round: this.round, sequence: ++this.sequence, command }));
  }
  forget() {
    this.arrivals.length = this.characters = 0;
  }
  /** Gaps between snapshots, and how late each came against the soonest of the second or so before it. */
  measure() {
    const gaps: number[] = [],
      late: number[] = [];
    let soonest = Infinity;
    for (const [i, a] of this.arrivals.entries()) {
      if (i) gaps.push(a.at - this.arrivals[i - 1].at);
      const offset = a.at - (a.tick * 1000) / side.coopTickRate;
      // A clock that has slipped for good counts as on time again within some seconds, as on a page.
      soonest = Math.min(offset, soonest + (gaps.at(-1) ?? 0) * 0.02);
      late.push(offset - soonest);
    }
    return { gaps, late };
  }
  leave() {
    this.left = true;
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send('{"type":"leave"}');
    this.socket.close();
  }
}

async function battle(map: string, n: number, headers: Record<string, string>) {
  const setup = side.battleSetup(map as Parameters<typeof side.battleSetup>[0]),
    { map: built } = await side.loadCoopBattle(setup.map, setup.mode),
    join = { type: "join", version: side.coopProtocol, mapRevision: side.coopMapRevision(built), kit: "rifleman", setup },
    // The room's name lets anybody in: it is never printed.
    path = `/coop/${newBattleRoom()}`,
    url = new URL(path, base.replace(/^http/, "ws"));
  const crowd: Walker[] = [];
  let ownLate = 0,
    last = performance.now(),
    stepped = Math.floor((last * 60) / 1000);
  const walking = setInterval(() => {
    const now = performance.now();
    ownLate = Math.max(ownLate, now - last - 8);
    last = now;
    for (const steps = Math.floor((now * 60) / 1000); stepped < steps; stepped++) for (const walker of crowd) walker.step(now);
  }, 8);
  for (let i = 0; i < players; i++) {
    crowd.push(new Walker(url, join, headers));
    await delay((filling * 1000) / players);
  }
  await delay(5_000);
  ownLate = 0;
  for (const walker of crowd) walker.forget();
  await delay(seconds * 1000);
  const stats = (await fetch(new URL(`${path}/stats`, base), { headers, signal: AbortSignal.timeout(10_000) })
    .then((r) => r.json())
    .catch(() => undefined)) as
    | { windows?: import("../src/coop/protocol").RoomStats[]; server?: Record<string, string | null>; players?: number }
    | undefined;
  clearInterval(walking);
  for (const walker of crowd) walker.leave();
  const inside = crowd.filter((w) => w.arrivals.length > seconds),
    each = inside.map((w) => w.measure()),
    share = each.map(({ late }) => (100 * late.filter((ms) => ms > 80).length) / late.length),
    mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  console.log(
    `| ${n + 1} | ${map} | ${inside.length} of ${players} | ${(crowd[0].fighting ?? NaN).toFixed(1)} | ${at(
      crowd.slice(1).map((w) => w.fighting ?? 999),
      0.95,
    ).toFixed(
      1,
    )} | ${mean(inside.map((w) => w.arrivals.length / seconds)).toFixed(1)} | ${spread(each.flatMap(({ gaps }) => gaps))} | ${spread(each.flatMap(({ late }) => late))} | ${mean(share).toFixed(1)}%, ${Math.max(...share).toFixed(1)}% | ${Math.round(mean(inside.map((w) => w.characters / seconds / 1024)))} | ${Math.round(ownLate)} | ${stats?.server ? [stats.server.location, stats.server.country].join(" ") : "a plain Worker"} | ${[...new Set(crowd.map((w) => w.worst).filter(Boolean))].join("; ")} |`,
  );
  if (stats?.windows)
    console.error(
      `${n + 1} ${map}, the server's own seconds (ms:steps/most at once/longest gap ms): ${stats.windows
        .slice(-seconds)
        .map((w) => `${w.windowMs}:${w.ticks}/${w.burstMax}/${w.timerGapMaxMs}`)
        .join(" ")}`,
    );
}

console.log(`# ${battles} at once, ${players} players each, ${seconds} s\n`);
console.log(
  "| Battle | Map | Players in | First in the fight after, s | 95% of the rest | Snapshots/s | Gap ms p50/p95/p99/max | Late ms p50/p95/p99/max | Time over 80 ms late, mean and worst player | KB/s a player, before compression | This process late, max ms | Ran in | Trouble |",
);
console.log("|---|---|---|---|---|---|---|---|---|---|---|---|---|");
for (let time = 0; time < Number(flag("times", "1")); time++)
  // The same again in a plain Worker (worker/battles/timing-door.ts), as when no server is to be had.
  for (const map of flag("maps", "spring-offensive").split(","))
    for (const place of argv.includes("--fallback") ? ["server", "worker"] : ["server"])
      await Promise.all(Array.from({ length: battles }, (_, n) => battle(map, n, { ...headers, "X-Trial-Place": place })));
process.exit(0);
