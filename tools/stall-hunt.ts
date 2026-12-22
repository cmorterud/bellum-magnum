// Stall hunt: plays one seeded all-bot round headless, times every tick, and
// for each tick over the stall line (66 ms: a skipped co-op snapshot, a
// visible hitch in solo) records the battle stages that filled it and, from a
// CPU profile sampled during the round, the functions that did. Run many with
// tools/stall-hunt-batch.mjs; one round is luck, hundreds find the stalls.
//   node <bundle> --map spring-offensive --seed 3 [--coop] [--tanks off] [--rain on] [--mode ctf] [--out dir]
// --coop plays the co-op room's rules: its team-size cap and navigation budget.
import { Session } from "node:inspector/promises";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { battlePerformance } from "../src/engine/battle-performance";
import { battlefields } from "../src/battlefields";
import { battleModes } from "../src/battle-modes";
import { coopTeamSize } from "../src/coop/protocol";
import { coopNavigationChecks, coopNavigationSteps } from "../src/coop/room";
import { HitHistory } from "../src/lag-compensation";
import { Game } from "../src/simulation";
import { botCommand } from "../src/bot-brain";
import { WorldCollision } from "../src/collision-world";
import { prepareNavigation } from "../src/navigation";
import { idle } from "../src/command";
import { supportsRain } from "../src/weather";
import { supportsTanks, warmTankRoutes } from "../src/tanks";

const args = process.argv.slice(2);
const flag = (name: string, fallback?: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const mapId = flag("map", "spring-offensive")!,
  seed = Number(flag("seed", "1")),
  coop = args.includes("--coop");
const modeId = flag("mode", "default")!,
  out = flag("out", "playtest-artifacts/stall-hunt")!;
const stallMs = Number(flag("stall", "66"));
const field = battlefields.find((m) => m.id === mapId);
if (!field) throw Error(`Unknown map ${mapId}`);
const mode = battleModes(field).find((m) => m.id === modeId);
if (!mode) throw Error(`Unknown mode ${modeId} for ${mapId}`);
const map = mode.map;
const tanks = flag("tanks", "on") !== "off" && supportsTanks(map);
const rain = flag("rain", "off") === "on" && supportsRain(map);
const seconds = Number(flag("seconds", "480"));

const g = new Game(
  new WorldCollision(map),
  true,
  seconds * 30,
  seed,
  { difficulty: "regular" },
  {
    map,
    humanPlayerIds: [],
    tanks,
    rain,
    ...(coop ? { teamSize: coopTeamSize(map) } : {}),
  },
);
if (coop) {
  g.navigationChecks = coopNavigationChecks;
  g.navigationSteps = coopNavigationSteps;
  g.navigationRestart = false;
  g.hitHistory = new HitHistory();
}
prepareNavigation(g.map);
// As the co-op room and the solo page do while the map loads.
warmTankRoutes(g);

const session = new Session();
session.connect();
await session.post("Profiler.enable");
await session.post("Profiler.setSamplingInterval", { interval: 250 });
await session.post("Profiler.start");

const hr = () => Number(process.hrtime.bigint()) / 1e3; // µs, the profiler's clock
battlePerformance.enabled = true;
battlePerformance.reset();
let cpu = 0;
const ticks: number[] = [];
const slow: { tick: number; ms: number; at: number; end: number }[] = [];
const heap: number[] = [];
while (g.phase === "playing") {
  const command = g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle();
  const start = hr();
  g.step(command);
  const end = hr(),
    ms = (end - start) / 1000;
  cpu += ms;
  battlePerformance.frame(cpu, g.tick, false);
  ticks.push(ms);
  if (ms > stallMs) slow.push({ tick: g.tick, ms, at: start, end });
  if (g.tick % 1800 === 0) heap.push(Math.round(process.memoryUsage().heapUsed / 2 ** 20));
}
const { profile } = await session.post("Profiler.stop");
session.disconnect();

// Samples inside each slow tick: the leaf functions (self) and every function
// on the stack (inclusive), bundle-relative so they read as source names.
type Node = { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; children?: number[] };
const nodes = new Map<number, Node>((profile.nodes as Node[]).map((n) => [n.id, n]));
const parent = new Map<number, number>();
for (const n of nodes.values()) for (const c of n.children ?? []) parent.set(c, n.id);
const name = (n: Node) => n.callFrame.functionName || "(anonymous)";
const times: number[] = [];
let t = profile.startTime;
for (const d of profile.timeDeltas!) times.push((t += d));
const perf = battlePerformance.summary();
const phases = new Map((perf.slowFrames as { tick: number; phases: Record<string, number> }[]).map((f) => [f.tick, f.phases]));
const stalls = slow
  .sort((a, b) => b.ms - a.ms)
  .slice(0, 40)
  .map((s) => {
    const self = new Map<string, number>(),
      inclusive = new Map<string, number>();
    let samples = 0;
    for (let i = 0; i < times.length; i++) {
      if (times[i] < s.at || times[i] > s.end) continue;
      samples++;
      let id: number | undefined = profile.samples![i];
      const seen = new Set<string>();
      self.set(name(nodes.get(id)!), (self.get(name(nodes.get(id)!)) ?? 0) + 1);
      for (; id !== undefined; id = parent.get(id)) {
        const f = name(nodes.get(id)!);
        if (!seen.has(f)) {
          seen.add(f);
          inclusive.set(f, (inclusive.get(f) ?? 0) + 1);
        }
      }
    }
    const top = (m: Map<string, number>, n: number) =>
      [...m]
        .sort((a, b) => b[1] - a[1])
        .slice(0, n)
        .map(([f, c]) => `${f} ${Math.round((100 * c) / Math.max(1, samples))}%`);
    const stage = phases.get(s.tick - 1) ?? phases.get(s.tick) ?? {};
    return {
      tick: s.tick,
      ms: Number(s.ms.toFixed(1)),
      stages: Object.fromEntries(
        Object.entries(stage)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4)
          .map(([k, v]) => [k, Number(v.toFixed(1))]),
      ),
      self: top(self, 6),
      inclusive: top(inclusive, 18).filter((f) => !/^\((root|program)\)|^(step|advance|stepPlayers) /.test(f)),
    };
  });
const sorted = [...ticks].sort((a, b) => a - b),
  at = (p: number) => Number(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))].toFixed(2));
const result = {
  map: mapId,
  mode: modeId,
  seed,
  coop,
  tanks,
  rain,
  teamSize: g.teamSize,
  ticks: ticks.length,
  winner: g.winner,
  tickMs: {
    mean: Number((cpu / ticks.length).toFixed(2)),
    p50: at(0.5),
    p95: at(0.95),
    p99: at(0.99),
    max: Number(sorted[sorted.length - 1].toFixed(1)),
  },
  over33: ticks.filter((ms) => ms > 33).length,
  stallCount: slow.length,
  heapMB: heap,
  stages: Object.entries(perf.stages as Record<string, { totalMs: number; maxMs: number }>)
    .sort((a, b) => b[1].totalMs - a[1].totalMs)
    .slice(0, 10)
    .map(([k, v]) => ({ name: k, totalMs: Math.round(v.totalMs), maxMs: Number(v.maxMs.toFixed(1)) })),
  stalls,
};
mkdirSync(out, { recursive: true });
const file = join(out, `${mapId}.${modeId}.${seed}${coop ? ".coop" : ""}${tanks ? "" : ".notanks"}${rain ? ".rain" : ""}.json`);
writeFileSync(file, JSON.stringify(result, null, 1));
console.log(
  `${mapId} ${modeId} seed ${seed}${coop ? " coop" : ""}: ${ticks.length} ticks, mean ${result.tickMs.mean} p99 ${result.tickMs.p99} max ${result.tickMs.max} ms, ` +
    `${slow.length} stalls${stalls[0] ? `; worst ${stalls[0].ms} ms at ${stalls[0].tick}: ${stalls[0].inclusive.slice(0, 4).join(", ")}` : ""}`,
);
