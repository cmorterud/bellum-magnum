// Offline all-bot attack and defend matches. Bundle with esbuild for Node:
//   npx esbuild tools/offensive-audit.ts --bundle --platform=node --format=esm --outfile=<out>.mjs
//   node <out>.mjs <map> <seed> [teamSize] [rings|everylane]
// Spring Offensive has its machine-gun cars (src/gun-cars.ts), and what they did is said too.
// The flags that have a job fall to it (src/flag-jobs.ts), and how each one went is said too;
// with `rings`, every flag is taken by standing in its ring instead, and with `everylane` the jobs on trial are there too.
// Prints the winner, how many phases fell and when, what each side lost, the seconds from coming
// back to a man's first shot, and the enemies within 40 m of him.
import { Game } from "../src/simulation";
import { botCommand } from "../src/bot-brain";
import { WorldCollision } from "../src/collision-world";
import { prepareNavigation } from "../src/navigation";
import { idle } from "../src/command";
import { springOffensiveMap } from "../src/spring-offensive-map";
import { gallipoliMap } from "../src/gallipoli-map";
import { supportsTanks } from "../src/tanks";
import { verdunOffensiveMap } from "../src/verdun-map";
import { souvilleOffensiveMap } from "../src/souville-map";
import { ypresMap } from "../src/ypres-map";
import { villageOffensiveMap } from "../src/village-map";
import { withGunCars } from "../src/gun-cars";
import { withFlagJobs } from "../src/flag-jobs";
const maps = {
  "spring-offensive": springOffensiveMap,
  gallipoli: gallipoliMap,
  verdun: verdunOffensiveMap,
  souville: souvilleOffensiveMap,
  trenches: ypresMap,
  village: villageOffensiveMap,
};
const [id = "spring-offensive", seedText = "12345", sizeText, ...tries] = process.argv.slice(2);
const laidOut = maps[id as keyof typeof maps];
if (!laidOut) throw Error(`Unknown map ${id}; one of ${Object.keys(maps).join(", ")}`);
const map = tries.includes("rings") ? withGunCars(laidOut) : withFlagJobs(withGunCars(laidOut), tries.includes("everylane"));
const seed = Number(seedText);
const g = new Game(
  new WorldCollision(map),
  true,
  480 * 30,
  seed,
  { difficulty: "regular" },
  {
    map,
    humanPlayerIds: [],
    tanks: supportsTanks(map),
    ...(sizeText ? { teamSize: Number(sizeText) } : {}),
  },
);
prepareNavigation(g.map);
const started = Date.now();
const deaths = { blue: 0, red: 0 },
  phases: number[] = [];
let captures = 0,
  most = 0;
const log: string[] = [],
  jobs: string[] = [];
const side = () => ({ wrecks: 0, ranDown: 0, carKills: 0, crewDeaths: 0, boarded: 0, metres: 0, driving: 0, covering: 0, stuck: 0 });
const cars = { blue: side(), red: side() };
let slowest = 0;
// How long a man who comes back walks before he fires or is hit, and how many he meets:
// whether the field is empty or crowded.
const walking = new Map<number, number>();
const walks: number[] = [];
const alive = g.players.map((p) => p.hp > 0);
let near = 0,
  looks = 0;
const riding = new Set<number>();
while (g.phase === "playing") {
  riding.clear();
  for (const p of g.players) if (p.sidecar !== undefined) riding.add(p.id);
  const began = performance.now();
  g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
  if (g.tick > 300) slowest = Math.max(slowest, performance.now() - began);
  for (const b of g.sidecars.list) {
    const s = cars[b.team];
    s.metres += Math.abs(b.speed) / 30;
    const mode = b.seats.driver === undefined ? "" : g.players[b.seats.driver].mode;
    if (mode.startsWith("Driving")) s.driving += 1 / 30;
    if (mode.startsWith("Covering")) s.covering += 1 / 30;
    if (mode.startsWith("Driving") && Math.abs(b.speed) < 0.5) s.stuck += 1 / 30;
  }
  for (const p of g.players) {
    if (p.hp > 0 && !alive[p.id]) walking.set(p.id, g.tick);
    alive[p.id] = p.hp > 0;
  }
  if (g.tick % 150 === 0)
    for (const p of g.players)
      if (p.hp > 0) {
        looks++;
        for (const q of g.players) if (q.team !== p.team && q.hp > 0 && Math.hypot(q.x - p.x, q.z - p.z) < 40) near++;
      }
  for (const e of g.events) {
    const fights = e.type === "fire" || e.type === "death" ? e.actor : undefined,
      since = fights === undefined ? undefined : walking.get(fights);
    if (since !== undefined) {
      walks.push((g.tick - since) / 30);
      walking.delete(fights!);
    }
    if (e.type === "death") {
      deaths[g.players[e.actor].team]++;
      if (riding.has(e.actor)) cars[g.players[e.actor].team].crewDeaths++;
      const killer = g.players.find((q) => q.id === e.killer);
      if (killer && riding.has(killer.id)) cars[killer.team].carKills++;
    }
    if (e.type === "sidecar") {
      if (e.phase === "wreck") cars[e.team].wrecks++;
      if (e.phase === "runDown") cars[e.team].ranDown++;
      if (e.phase === "board") cars[e.team].boarded++;
    }
    if (e.type === "offensive" && e.phase === "taken") phases.push(Math.round(g.tick / 30));
    if (e.type === "flagJob") jobs.push(`${Math.round(g.tick / 30)}s ${e.flag} ${e.phase}`);
    if (e.type === "capture") {
      captures++;
      log.push(`${Math.round(g.tick / 30)}s ${e.sector}:${e.team}`);
    }
  }
  const open = g.offensive!.phases[g.offensive!.phase] ?? [];
  most = Math.max(most, open.filter((i) => g.sectors[i].owner === g.offensive!.attacker).length);
}
const o = g.offensive!;
console.log(
  JSON.stringify({
    map: id,
    seed,
    teamSize: g.teamSize,
    seconds: Math.round(g.tick / 30),
    wall: (Date.now() - started) / 1000,
    winner: g.winner,
    attacker: o.attacker,
    result: o.result,
    taken: o.phase,
    phases,
    captures,
    most,
    deaths,
    remaining: g.reinforcements.remaining,
    left: Math.round((o.deadline - g.tick) / 30),
    owners: g.sectors.map((s) => s.id + ":" + (s.owner ?? "-")).join(" "),
    log: log.join(", "),
    ...(jobs.length ? { jobs: jobs.join(", ") } : {}),
    walkSeconds: Math.round((walks.reduce((n, s) => n + s, 0) / Math.max(1, walks.length)) * 10) / 10,
    enemiesNear: Math.round((near / Math.max(1, looks)) * 10) / 10,
    slowestTickMs: Math.round(slowest),
    ...(g.sidecars.sequence
      ? {
          cars: Object.fromEntries(
            Object.entries(cars).map(([t, s]) => [t, Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Math.round(v)]))]),
          ),
        }
      : {}),
  }),
);
