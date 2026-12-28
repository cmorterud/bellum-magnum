// Plays missions with scripted players and says how each run went: who won, how
// long it took, how hard it was and how much of it was quiet.
//   npm run missions -- charge --levels regular,veteran --players 1,2,4 --seeds 16
// One line of JSON a run, then a table: wins for each level and party. A
// scripted player is no person: use it to compare one version with another, and
// 16 seeds or more before you believe a difference.
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { everyField } from "../src/battlefields";
import { WorldCollision } from "../src/collision-world";
import type { Difficulty } from "../src/sim-types";
import { Game } from "../src/simulation";
import "../src/missions/all";
import { players } from "../src/missions/crew";
import { playsItself } from "../src/missions/director";
import { missionMap, missionOf, supportsMission } from "../src/missions/scripts";
import { missionObserver, missionPlayers } from "../src/missions/stand-in";
import { raidParty } from "../src/missions/stand-in-raider";

/** Where the raiders of Lights Out go through the wire: another place each run (tools/raid-audit.ts says more of one raid). */
const lanes = [-31, -15, -3, 5, 13, 25, 41];

const args: string[] = isMainThread ? process.argv.slice(2) : workerData,
  id = args[0],
  option = (name: string, otherwise: string) => {
    const at = args.indexOf(`--${name}`);
    return at < 0 ? otherwise : args[at + 1];
  };
const field = everyField.find((m) => supportsMission(m) && missionOf(m) === id);
if (!field) throw Error(`No mission "${id}"`);
const map = missionMap(field),
  levels = option("levels", "recruit,regular,veteran").split(",") as Difficulty[],
  parties = option("players", "1,2,4").split(",").map(Number),
  seeds = Number(option("seeds", "16")),
  first = Number(option("from", "1")),
  quietly = args.includes("--table");

function trial(level: Difficulty, party: number, seed: number) {
  const ids = Array.from({ length: party }, (_, i) => i),
    g = new Game(
      new WorldCollision(map),
      true,
      30 * 900,
      seed,
      { difficulty: level },
      { map, humanPlayerIds: ids, humanTeam: map.mission!.team },
    ),
    walks = id === "lights-out" ? raidParty({ lane: lanes[seed % lanes.length] }) : missionPlayers(playsItself),
    flies = missionObserver();
  const course: string[] = [];
  let last = "",
    quiet = 0,
    longest = 0,
    kills = 0,
    downs = 0,
    deaths = 0,
    peak = 0;
  while (g.phase === "playing") {
    g.stepPlayers(
      new Map(
        ids.map((i) => {
          const p = g.players[i];
          return [i, p.aloft && id === "eye-in-the-sky" ? flies(g, p) : walks(g, p)];
        }),
      ),
    );
    const m = g.mission!,
      now = `${m.stage} ${m.goals.filter((q) => q.done).map((q) => q.id)}`;
    if (now !== last) course.push(`${Math.round(g.tick / 30)}s ${now}`);
    last = now;
    let loud = false;
    for (const e of g.events) {
      if (e.type === "mission" && e.phase === "beat") course.push(`${Math.round(g.tick / 30)}s *${e.beat}*`);
      if (e.type === "fire" || e.type === "death" || e.type === "mission") loud = true;
      if (e.type === "death") ids.includes(e.actor) ? deaths++ : g.players[e.actor].team !== map.mission!.team && kills++;
    }
    for (const p of players(g)) if (p.downed?.since === g.tick) downs++;
    quiet = loud ? 0 : quiet + 1;
    longest = Math.max(longest, quiet);
    peak = Math.max(peak, g.players.filter((p) => p.team !== map.mission!.team && p.hp > 0).length);
  }
  const m = g.mission!;
  return {
    level,
    party,
    seed,
    won: m.result === "won",
    seconds: Math.round((m.took ?? g.tick) / 30),
    reason: m.reason,
    kills,
    downs,
    deaths,
    peak,
    longestQuiet: Math.round(longest / 30),
    course,
  };
}

type Job = { level: Difficulty; party: number; seed: number };
// Every core takes the next run as soon as it is done with one.
async function all() {
  const jobs: Job[] = levels.flatMap((level) =>
      parties.flatMap((party) => Array.from({ length: seeds }, (_, i) => ({ level, party, seed: first + i }))),
    ),
    runs: ReturnType<typeof trial>[] = [];
  let next = 0;
  await Promise.all(
    Array.from(
      { length: Math.min(jobs.length, Number(option("jobs", `${availableParallelism()}`))) },
      () =>
        new Promise<void>((resolve, reject) => {
          const worker = new Worker(new URL(import.meta.url), { workerData: args });
          const give = () => (next < jobs.length ? worker.postMessage(jobs[next++]) : void worker.terminate().then(() => resolve()));
          worker.on("error", reject);
          worker.on("message", (run) => {
            runs.push(run);
            if (!quietly) console.log(JSON.stringify(run));
            give();
          });
          give();
        }),
    ),
  );
  const table: Record<string, Record<string, string>> = {};
  for (const level of levels)
    for (const party of parties) {
      const own = runs.filter((r) => r.level === level && r.party === party),
        times = own.map((r) => r.seconds).sort((a, b) => a - b);
      (table[level] ??= {})[`${party} playing`] =
        `${own.filter((r) => r.won).length}/${seeds} won, ${times[0]}-${times[times.length >> 1]}-${times.at(-1)} s`;
    }
  console.table(table);
}
if (isMainThread) await all();
else parentPort!.on("message", (job: Job) => parentPort!.postMessage(trial(job.level, job.party, job.seed)));
