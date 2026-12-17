// Simulation-only route/battle evidence for Railhead; not a browser or GPU benchmark.
// Every spawn-to-flag route walks to the end, both modes finish with steady
// contact, and neither side wins every seeded match.
import { writeFileSync, mkdirSync } from "node:fs";
import { railheadMap } from "../src/railhead-map";
import { ctfMap } from "../src/ctf";
import { Game } from "../src/simulation";
import { botCommand } from "../src/bot-brain";
import { WorldCollision } from "../src/collision-world";
import { pathfind } from "../src/navigation";
import { idle } from "../src/command";
import { groundHeight, type MapDefinition } from "../src/map";
const label = process.argv[2] ?? "current",
  seconds = Number(process.argv[3] ?? 480);
const routes = [];
for (const team of ["blue", "red"] as const)
  for (const flag of railheadMap.sectors) {
    const g = new Game(new WorldCollision(railheadMap), false, 6000, 12345, undefined, { map: railheadMap, ambientArtillery: false });
    const start = railheadMap.spawn[team],
      p = g.players[0],
      target = { ...flag, y: groundHeight(flag.x, flag.z, g.map) };
    Object.assign(p, { ...start, y: groundHeight(start.x, start.z, g.map), protectedUntil: Infinity });
    const path = pathfind(p, target, g.map);
    let i = 0;
    for (let tick = 0; tick < 1800 && i < path.length; tick++) {
      const next = path[i],
        dx = next.x - p.x,
        dz = next.z - p.z,
        d = Math.hypot(dx, dz);
      if (d < 0.45 && Math.abs(p.y - (next.y ?? groundHeight(next.x, next.z, g.map))) < 0.24) {
        i++;
        continue;
      }
      g.step({ ...idle(), x: dx / Math.max(1, d), z: dz / Math.max(1, d), sprint: true });
    }
    routes.push({ team, flag: flag.id, seconds: g.tick / 30, reached: i === path.length });
  }
const battles: {
  mode: string;
  seed: number;
  seconds: number;
  cpuSeconds: number;
  firstDeath: number;
  shots: number;
  deaths: number;
  scores: Record<string, number>;
  winner: string | null | undefined;
}[] = [];
for (const [mode, map] of [
  ["domination", railheadMap],
  ["ctf", ctfMap(railheadMap)],
] as [string, MapDefinition][])
  for (const seed of [12345, 27183, 54321]) {
    const g = new Game(new WorldCollision(map), true, seconds * 30, seed, undefined, { map, humanPlayerIds: [], ambientArtillery: false });
    let shots = 0,
      deaths = 0,
      firstDeath = -1;
    const began = performance.now();
    while (g.phase === "playing") {
      g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
      for (const e of g.events) {
        if (e.type === "fire") shots++;
        if (e.type === "death") {
          deaths++;
          if (firstDeath < 0) firstDeath = g.tick / 30;
        }
      }
    }
    battles.push({
      mode,
      seed,
      seconds: g.tick / 30,
      cpuSeconds: +((performance.now() - began) / 1000).toFixed(1),
      firstDeath,
      shots,
      deaths,
      scores: g.scores,
      winner: g.winner,
    });
  }
const report = { label, routes, battles };
mkdirSync("playtest-artifacts", { recursive: true });
writeFileSync(`playtest-artifacts/railhead-${label}-audit.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
// Contact within half a minute and at least a death every eight seconds:
// the map exists for constant fighting.
const flat = battles.filter((b) => b.firstDeath < 0 || b.firstDeath > 30 || b.deaths < b.seconds / 8);
const lopsided = ["domination", "ctf"].filter(
  (mode) =>
    new Set(battles.filter((b) => b.mode === mode).map((b) => b.winner)).size === 1 &&
    battles.filter(
      (b) => b.mode === mode && b.scores[b.winner as "blue" | "red"] > 0 && b.scores[b.winner === "blue" ? "red" : "blue"] === 0,
    ).length === 3,
);
if (routes.some((r) => !r.reached) || flat.length || lopsided.length)
  throw Error(`Railhead routes or battles failed: ${JSON.stringify({ routes: routes.filter((r) => !r.reached), flat, lopsided })}`);
