// What a full public battle costs its room: a CoopRoom with every seat taken by
// a player (played by the bot brain, whose thinking is left off the clock),
// publishing to each seat as the Worker does (worker/coop.ts publish).
//   npm run bench:room -- --map spring-offensive --seconds 60 --players 32 [--think 2] [--pace 0.3] [--seed 2] [--30hz]
// Prints the share of one core it takes, how ticks sit against their budget,
// and what each player downloads. Run one at a time: parallel runs skew it.
import { deflateRawSync } from "node:zlib";
import { BotScheduler } from "../src/ai/scheduler";
import { botCommand } from "../src/bot-brain";
import { idle } from "../src/command";
import { loadCoopMap } from "../src/coop/maps";
import {
  battleSetup,
  coopSetup,
  coopStepTicks,
  coopTickRate,
  encodeState,
  wireEvents,
  withSoldiers,
  type CoopMapId,
  type Input,
} from "../src/coop/protocol";
import { CoopRoom } from "../src/coop/room";
import type { RelayView } from "../src/coop/soldier-relay";
import { battlePerformance } from "../src/engine/battle-performance";

const args = process.argv.slice(2);
const flag = (name: string, fallback: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const mapId = flag("map", "spring-offensive") as CoopMapId,
  seconds = Number(flag("seconds", "60")),
  players = Number(flag("players", "32")),
  // Seconds played before the clock starts: compiling, and both lines still walking up.
  warmup = Number(flag("warmup", "15"));

const map = await loadCoopMap(mapId);
const setup = players > 4 ? battleSetup(mapId) : coopSetup(mapId, true, true);
const room = new CoopRoom(
  Array.from({ length: players }, () => "rifleman" as const),
  undefined,
  setup,
  map,
  0,
  args.includes("--30hz") ? 1 : coopStepTicks,
  0,
  // Another battle on the same ground: one alone says little (its course moves the cost by a tenth).
  Number(flag("seed", "12345")),
);
// How many ticks apart each bot decides, to try another than the battle's own.
if (args.includes("--think")) room.game.botThinkStride = Number(flag("think", "1"));
if (args.includes("--pace")) room.game.scheduler.pace = Number(flag("pace", "1"));
const seats = room.seats.filter((seat) => room.seated(seat));
const views = new Map<number, RelayView>(seats.map((seat) => [seat, { sent: new Map() }]));
const sequence = new Map<number, number>(seats.map((seat) => [seat, 0]));
const hz = coopTickRate / room.stepTicks,
  budget = 1000 / hz;
const g = room.game;
const scheduler = g.scheduler,
  aside = new BotScheduler();
// Which of the simulation's timed stages a step spent its time in, over a millisecond each.
const stageTotals = () =>
  new Map(Object.entries(battlePerformance.summary().stages as Record<string, { totalMs: number; count: number }>).map(([k, v]) => [k, v]));
const stageChange = (before: ReturnType<typeof stageTotals>) =>
  [...stageTotals()]
    .map(([k, v]) => [k, v.totalMs - (before.get(k)?.totalMs ?? 0), v.count - (before.get(k)?.count ?? 0)] as const)
    .filter(([, ms]) => ms > 1)
    .sort((a, b) => b[1] - a[1])
    .map(([k, ms, times]) => `${k} ${ms.toFixed(1)} in ${times}`)
    .join(", ");

type Sample = { step: number; publish: number; send: number; deflate: number; total: number; whole: boolean; stages: string };
const samples: Sample[] = [];
let bytes = 0,
  packed = 0,
  inputs = 0;
const steps = Math.round((warmup + seconds) * hz);
battlePerformance.enabled = true;
for (let i = 0; i < steps && g.phase === "playing"; i++) {
  const measured = i >= warmup * hz,
    now = (i * 1000) / hz;
  if (i === warmup * hz) battlePerformance.reset();
  // What the bench's own players think is not the room's work.
  g.scheduler = aside;
  for (const seat of seats) {
    const p = g.players[seat];
    const command = p.hp > 0 && !p.downed ? { ...botCommand(g, p) } : { ...idle(), yaw: p.yaw };
    delete command.throwSpeed;
    command.yaw = Math.atan2(Math.sin(command.yaw), Math.cos(command.yaw));
    const next = sequence.get(seat)! + 1;
    sequence.set(seat, next);
    const input: Input = { type: "input", sequence: next, command, view: g.tick - 3 };
    room.input(seat, input, now);
    inputs++;
  }
  g.scheduler = scheduler;
  const before = stageTotals();
  const start = performance.now();
  room.step(now);
  const stepped = performance.now();
  const { wire } = room.publish();
  const events = room.takeEvents();
  const state = encodeState(wire),
    tail = ',"events":' + JSON.stringify(wireEvents(events));
  const published = performance.now();
  const messages: string[] = [];
  for (const seat of seats)
    messages.push(
      withSoldiers(state, room.soldiersFor(seat, views.get(seat)!)) +
        tail +
        ',"local":' +
        room.localFor(seat, views.get(seat)!) +
        ',"ack":' +
        room.ack(seat) +
        "}",
    );
  const sent = performance.now();
  let small = 0;
  for (const text of messages) small += deflateRawSync(text).length;
  const end = performance.now();
  if (!measured) continue;
  packed += small;
  for (const text of messages) bytes += text.length;
  samples.push({
    step: stepped - start,
    publish: published - stepped,
    send: sent - published,
    deflate: end - sent,
    total: end - start,
    whole: Number.isInteger(g.tick),
    stages: stageChange(before),
  });
}
const ran = samples.length / hz;
const mean = (of: (s: Sample) => number, list = samples) => list.reduce((a, s) => a + of(s), 0) / Math.max(1, list.length);
const sorted = samples.map((s) => s.total).sort((a, b) => a - b);
const at = (q: number) => +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))].toFixed(1);
const parts = (list: Sample[]) => ({
  steps: list.length,
  step: +mean((s) => s.step, list).toFixed(2),
  publish: +mean((s) => s.publish, list).toFixed(2),
  send: +mean((s) => s.send, list).toFixed(2),
  deflate: +mean((s) => s.deflate, list).toFixed(2),
  total: +mean((s) => s.total, list).toFixed(2),
});
const { stages, counters } = battlePerformance.summary() as {
  stages: Record<string, { totalMs: number }>;
  counters: Record<string, number>;
};
console.log(
  JSON.stringify(
    {
      map: mapId,
      hz,
      players: seats.length,
      soldiers: g.players.length,
      seconds: ran,
      corePercent: +((samples.reduce((a, s) => a + s.total, 0) / (ran * 1000)) * 100).toFixed(1),
      budgetMs: +budget.toFixed(1),
      tickMs: { p50: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1) },
      overBudgetPercent: +((samples.filter((s) => s.total > budget).length / samples.length) * 100).toFixed(2),
      whole: parts(samples.filter((s) => s.whole)),
      half: parts(samples.filter((s) => !s.whole)),
      kbPerSecondEach: { raw: +(bytes / ran / seats.length / 1024).toFixed(0), deflated: +(packed / ran / seats.length / 1024).toFixed(0) },
      stagesMsPerSecond: Object.fromEntries(
        Object.entries(stages)
          .sort((a, b) => b[1].totalMs - a[1].totalMs)
          .slice(0, 14)
          .map(([k, v]) => [k, +(v.totalMs / ran).toFixed(1)]),
      ),
      slowest: [...samples]
        .sort((a, b) => b.total - a.total)
        .slice(0, 20)
        .map(
          (s) =>
            `${s.whole ? "whole" : "half "} ${[s.total, s.step, s.publish, s.send, s.deflate].map((n) => n.toFixed(1)).join(" ")} ${s.stages}`,
        ),
      // How much work was done, whatever the machine (tools/speed-compare.mjs).
      counters,
      kills: g.players.reduce((a, p) => a + p.kills, 0),
    },
    null,
    1,
  ),
);
