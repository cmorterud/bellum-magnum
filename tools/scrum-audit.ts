// Mixed-mob audit: how often soldiers of both sides crowd one flag and shoot
// it out point-blank, how far apart killers and their victims stand, how
// deadly the battle is, and what the bots cost per tick. Seeded and headless.
//   npx esbuild tools/scrum-audit.ts --bundle --platform=node --format=esm --outfile=/tmp/scrum-audit.mjs
//   node /tmp/scrum-audit.mjs <map> <mode> <seconds> <teamSize> [seed] [--coop]
// map: spring-offensive|verdun|trenches|gallipoli|village|...;
// mode: default|domination|ctf. --coop runs the battle in a co-op room
// (src/coop/room.ts) with no players seated, as the Worker does.
import { createHash } from "node:crypto";
import { Game } from "../src/simulation";
import { botCommand } from "../src/bot-brain";
import { WorldCollision } from "../src/collision-world";
import { prepareNavigation } from "../src/navigation";
import { idle } from "../src/command";
import { battlefields } from "../src/battlefields";
import { battleModes } from "../src/battle-modes";
import { battlePerformance } from "../src/engine/battle-performance";
import { dominationRules } from "../src/domination";
import { dist } from "../src/map";
import { supportsTanks } from "../src/tanks";
import { CoopRoom } from "../src/coop/room";
import { coopSetup } from "../src/coop/protocol";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const [name = "spring-offensive", modeId = "default", seconds = "120", size = "64", seed = "12345"] = args;
const coop = process.argv.includes("--coop");
const field = battlefields.find((m) => m.id === name);
if (!field) throw Error("Unknown map " + name);
const mode = battleModes(field).find((m) => m.id === modeId);
if (!mode) throw Error("Unknown mode " + modeId);
const map = mode.map;

let g: Game, room: CoopRoom | undefined;
if (coop) {
  room = new CoopRoom([], Number(seconds) + 60, coopSetup(field.id as never, true, true), map);
  g = room.game;
} else {
  g = new Game(
    new WorldCollision(map),
    true,
    480 * 30,
    Number(seed),
    { difficulty: "regular" },
    { map, humanPlayerIds: [], teamSize: Number(size), tanks: supportsTanks(map), rain: true },
  );
}
prepareNavigation(g.map);
battlePerformance.enabled = true;
battlePerformance.reset();
const start = g.offensive?.zeroHour?.at ?? 0;
const end = start + Number(seconds) * 30;
const times: number[] = [];
const hash = createHash("sha256");
let firstCapture: number | undefined,
  bigMobs = 0;
let deaths = 0,
  shots = 0,
  captures = 0,
  samples = 0,
  mixedFlags = 0,
  mixedSoldiers = 0,
  crowd = 0;
const killRanges: number[] = [];
let killsOnFlag = 0;
const modes: Record<string, number> = {};
const kinds: Record<string, number> = {};
const mobModes: Record<string, number> = {};
const deathKinds: Record<string, number> = {};
const onFlag = (p: { x: number; z: number }) => g.sectors.some((s) => dist(p, s) <= dominationRules.radius);
let now = 0;
while (g.phase === "playing" && g.tick < end) {
  const before = new Map(g.players.map((p) => [p.id, { x: p.x, z: p.z }]));
  const t0 = performance.now();
  if (room) room.step((now += 33));
  else g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
  if (g.tick > start) times.push(performance.now() - t0);
  hash.update(JSON.stringify(g.events));
  if (g.tick <= start) continue;
  const blow = new Map<number, string>();
  for (const e of g.events) if (e.type === "damage") blow.set(e.actor, e.kind ?? e.weapon ?? "?");
  for (const e of g.events) {
    if (e.type === "fire") shots++;
    else if (e.type === "capture" || e.type === "neutralized") {
      captures++;
      firstCapture ??= +((g.tick - start) / 30).toFixed(1);
    } else if (e.type === "death") {
      deaths++;
      const dk = (blow.get(e.actor) ?? "none") + (e.killer === undefined ? " nokiller" : "");
      deathKinds[dk] = (deathKinds[dk] ?? 0) + 1;
      const victim = before.get(e.actor),
        killer = e.killer !== undefined ? before.get(e.killer) : undefined;
      const k = e.killer !== undefined ? g.players.find((q) => q.id === e.killer) : undefined;
      if (victim && killer && k && k.team !== g.players.find((q) => q.id === e.actor)?.team) {
        const d = dist(victim, killer);
        killRanges.push(d);
        const kind = blow.get(e.actor) ?? "?";
        const k8 = kind + (d < 8 ? " <8m" : " >=8m");
        kinds[k8] = (kinds[k8] ?? 0) + 1;
        if (onFlag(victim) && onFlag(killer)) killsOnFlag++;
      }
    }
  }
  if (g.tick % 15 === 0) {
    samples++;
    for (const s of g.sectors) {
      let blue = 0,
        red = 0;
      for (const p of g.players) {
        if (p.hp <= 0 || dist(p, s) > dominationRules.radius) continue;
        if (p.team === "blue") blue++;
        else red++;
      }
      if (blue >= 3 && red >= 3) bigMobs++;
      if (blue >= 2 && red >= 2) {
        mixedFlags++;
        mixedSoldiers += blue + red;
        for (const p of g.players)
          if (p.hp > 0 && dist(p, s) <= dominationRules.radius) {
            const k = `${p.team === s.owner ? "own" : "foe"} ${p.mode}${p.villagePlan?.capture ? " cap" : ""}${p.target >= 0 ? " T" : ""}`;
            mobModes[k] = (mobModes[k] ?? 0) + 1;
          }
      }
    }
    // Enemies standing within 6 m of each other, anywhere.
    for (const p of g.players) {
      if (p.hp <= 0) continue;
      modes[p.mode] = (modes[p.mode] ?? 0) + 1;
      if (p.team !== "blue") continue;
      for (const q of g.players) if (q.team !== p.team && q.hp > 0 && dist(p, q) < 6) crowd++;
    }
  }
}
hash.update(JSON.stringify(g.snapshot()));
times.sort((a, b) => a - b);
const minutes = times.length / 30 / 60;
killRanges.sort((a, b) => a - b);
const pct = (q: number) =>
  killRanges.length ? +killRanges[Math.min(killRanges.length - 1, Math.floor(killRanges.length * q))].toFixed(1) : null;
const stages = battlePerformance.summary().stages as Record<string, { totalMs: number }>;
const topModes = Object.entries(modes)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 14)
  .map(([k, v]) => [k, +(v / samples).toFixed(1)]);
console.log(
  JSON.stringify(
    {
      map: map.id,
      mode: modeId,
      coop,
      soldiers: g.players.length,
      seconds: +(times.length / 30).toFixed(0),
      hash: hash.digest("hex").slice(0, 16),
      tickMs: {
        avg: +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(2),
        p95: +times[Math.floor(times.length * 0.95)].toFixed(2),
        max: +times.at(-1)!.toFixed(1),
      },
      botsMsPerTick: +((stages.bots?.totalMs ?? 0) / times.length).toFixed(3),
      stagesMsPerTick: Object.fromEntries(Object.entries(stages).map(([k, v]) => [k, +(v.totalMs / times.length).toFixed(2)])),
      deathsPerMin: +(deaths / minutes).toFixed(1),
      shotsPerMin: +(shots / minutes).toFixed(0),
      captures,
      firstCapture,
      scores: g.scores,
      phase: g.offensive?.phase,
      killRange: {
        p10: pct(0.1),
        p25: pct(0.25),
        median: pct(0.5),
        p75: pct(0.75),
        under8m: +(killRanges.filter((d) => d < 8).length / Math.max(1, killRanges.length)).toFixed(2),
      },
      killsBothOnFlag: +(killsOnFlag / Math.max(1, killRanges.length)).toFixed(2),
      mixedFlagShare: +(mixedFlags / samples).toFixed(3),
      bigMobShare: +(bigMobs / samples).toFixed(3),
      soldiersInMixedMobs: +(mixedSoldiers / samples).toFixed(2),
      enemyPairsWithin6m: +(crowd / samples).toFixed(2),
      killKinds: kinds,
      deathKinds,
      mobModes: Object.fromEntries(
        Object.entries(mobModes)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 16),
      ),
      modes: Object.fromEntries(topModes),
    },
    null,
    1,
  ),
);
