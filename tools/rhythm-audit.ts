// Offline all-bot attack and defend matches, read for their rhythm: whether a
// fallen flag is followed by quiet (src/lull.ts), and whether men come back out
// of the enemy's sight (src/safe-spawn.ts). Bundle with esbuild for Node:
//   npx esbuild tools/rhythm-audit.ts --bundle --platform=node --format=esm --outfile=<out>.mjs
//   node <out>.mjs <map> <seeds, e.g. 1-16 or 3,5> [lulls]
// (the last to play without them)
// Prints one line of JSON a match.
import { everyField } from "../src/battlefields";
import { battleModes } from "../src/battle-modes";
import { botCommand } from "../src/bot-brain";
import { WorldCollision } from "../src/collision-world";
import { idle } from "../src/command";
import { dist } from "../src/map";
import { prepareNavigation } from "../src/navigation";
import { offensiveDuration } from "../src/offensive";
import { Game } from "../src/simulation";
import { supportsTanks } from "../src/tanks";

const [id = "trenches", list = "1", without = ""] = process.argv.slice(2);
const field = everyField.find((m) => m.id === id);
if (!field) throw Error(`Unknown map ${id}`);
const [from, to] = list.split("-").map(Number);
const seeds = list.includes("-") ? Array.from({ length: to - from + 1 }, (_, i) => from + i) : list.split(",").map(Number);

// Seconds after a flag falls: the first shots still in the air, the quiet, and the attack after it.
const windows = { quiet: [3, 16], after: [18, 38] } as const;
// A man just back is watched for this long.
const fresh = 3 * 30;

for (const seed of seeds) {
  const { map } = battleModes(field)[0];
  const g = new Game(
    new WorldCollision(map),
    true,
    offensiveDuration(map.offensive!),
    seed,
    { difficulty: "regular" },
    { map, humanPlayerIds: [], tanks: supportsTanks(map), lulls: without !== "lulls" },
  );
  prepareNavigation(g.map);
  const started = performance.now();
  const shots: number[] = [],
    deaths: number[] = [],
    falls: number[] = [];
  const count = (list: number[]) => (list[Math.floor(g.tick / 30)] = (list[Math.floor(g.tick / 30)] ?? 0) + 1);
  const back = new Map<number, { at: number; seen: boolean; hit: boolean; aimed: boolean }>();
  const spawns = { n: 0, seen: 0, aimed: 0, hit: 0 };
  let slowest = 0,
    quiets = 0,
    quietEnd = -1;
  // Men who go over in one line within ten seconds of a quiet ending.
  const over: number[] = [];
  const settle = (p: number) => {
    const b = back.get(p);
    if (!b) return;
    back.delete(p);
    spawns.n++;
    for (const k of ["seen", "aimed", "hit"] as const) if (b[k]) spawns[k]++;
  };
  while (g.phase === "playing") {
    const t = performance.now();
    g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
    slowest = Math.max(slowest, performance.now() - t);
    const lull = g.offensive!.lull;
    if (lull && lull.until !== quietEnd) {
      if (lull.at === g.tick) quiets++;
      quietEnd = lull.until;
    }
    for (const e of g.events) {
      if (e.type === "wave" && g.tick - quietEnd < 300 && quietEnd > 0) over.push(e.men.length);
      if (e.type === "fire") count(shots);
      if (e.type === "death") {
        count(deaths);
        settle(e.actor);
      }
      if (e.type === "offensive" && e.phase === "taken" && e.next !== null) falls.push(g.tick / 30);
      if (e.type === "damage") {
        const b = back.get(e.actor);
        if (b) b.hit = true;
      }
      if (e.type === "respawn" && g.tick > 60) {
        const p = g.players[e.actor],
          eye = { x: p.x, y: p.y + 1.5, z: p.z };
        const seen = g.players.some(
          (q) => q.team !== p.team && q.hp > 0 && dist(p, q) < 110 && g.collision.ray({ x: q.x, y: q.y + 1.6, z: q.z }, eye) > 0.99,
        );
        back.set(p.id, { at: g.tick, seen, hit: false, aimed: false });
      }
    }
    for (const q of g.players) {
      const b = q.hp > 0 && q.target >= 0 ? back.get(q.target) : undefined;
      if (b) b.aimed = true;
    }
    for (const [p, b] of back) if (g.tick - b.at >= fresh) settle(p);
  }
  const seconds = g.tick / 30;
  const rate = (list: number[], [a, b]: readonly [number, number]) => {
    let n = 0,
      s = 0;
    falls.forEach((f, i) => {
      // Not into the next fall.
      const end = Math.min(f + b, falls[i + 1] ?? seconds, seconds);
      for (let t = Math.ceil(f + a); t < end; t++, s++) n += list[t] ?? 0;
    });
    return s ? +(n / s).toFixed(2) : null;
  };
  const whole = (list: number[]) => +(list.reduce((a, b) => a + (b ?? 0), 0) / seconds).toFixed(2);
  console.log(
    JSON.stringify({
      map: id,
      seed,
      won: g.winner === g.offensive!.attacker,
      seconds: Math.round(seconds),
      // The attack's reinforcements and seconds still in hand.
      men: g.reinforcements.remaining[g.offensive!.attacker],
      time: Math.round((g.offensive!.deadline - g.tick) / 30),
      falls: falls.map(Math.round),
      shots: { all: whole(shots), quiet: rate(shots, windows.quiet), after: rate(shots, windows.after) },
      deaths: { all: whole(deaths), quiet: rate(deaths, windows.quiet), after: rate(deaths, windows.after) },
      spawns,
      quiets,
      over,
      slowest: Math.round(slowest),
      wall: Math.round((performance.now() - started) / 1000),
    }),
  );
}
