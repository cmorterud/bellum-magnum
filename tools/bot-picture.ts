// Draws each side's shared picture (src/hive-picture.ts) part way through a
// seeded all-bot battle, and says how well it matches the truth.
// Usage: bot-picture <map> [seconds] [seed] [teamSize]
import { battlefields } from "../src/battlefields";
import { beliefWeight, drawPicture, pictureRules } from "../src/hive-picture";
import { Game } from "../src/simulation";
import { botCommand } from "../src/bot-brain";
import { WorldCollision } from "../src/collision-world";
import type { Team } from "../src/sim-types";
import { idle } from "../src/command";

const [id = "trenches", secondsArg = "120", seedArg = "1", sizeArg] = process.argv.slice(2);
const map = battlefields.find((m) => m.id === id);
if (!map) throw Error(`No battlefield "${id}": ${battlefields.map((m) => m.id).join(", ")}`);
const seconds = Number(secondsArg);
const g = new Game(new WorldCollision(map), true, (seconds + 60) * 30, Number(seedArg), undefined, {
  map,
  humanPlayerIds: [],
  ...(sizeArg ? { teamSize: Number(sizeArg) } : {}),
});
const start = g.offensive?.zeroHour?.at ?? 0;
while (g.phase === "playing" && g.tick < start + seconds * 30) g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());

export function accuracy(game: Game, team: Team) {
  const side = game.picture!.sides[team]!;
  const foes = game.players.filter((p) => p.team !== team && p.hp > 0);
  const errors: number[] = [];
  let known = 0;
  for (const q of foes) {
    const b = side.beliefs.get(q.id);
    if (!b || beliefWeight(b, game.tick) <= 0) continue;
    known++;
    errors.push(Math.hypot(b.x - q.x, b.z - q.z));
  }
  errors.sort((a, b) => a - b);
  return {
    livingEnemies: foes.length,
    known,
    beliefs: side.beliefs.size,
    medianError: errors.length ? +errors[Math.floor(errors.length / 2)].toFixed(1) : null,
    p90Error: errors.length ? +errors[Math.floor(errors.length * 0.9)].toFixed(1) : null,
  };
}
for (const team of ["blue", "red"] as const) {
  const side = g.picture!.sides[team]!;
  console.log(`\n${team} at ${Math.round((g.tick - start) / 30)} s (cell ${pictureRules.cell} m; letters own, digits believed enemy)`);
  console.log(drawPicture(g, team));
  console.log(JSON.stringify(accuracy(g, team)));
  console.log(
    "lanes (across: front own/foe): " +
      side.lanes
        .map((l) => `${l.across.toFixed(0)}: ${l.front === null ? "-" : l.front.toFixed(0)} ${l.own.toFixed(0)}/${l.foe.toFixed(0)}`)
        .join(" | "),
  );
  const board = side.board;
  if (board && board.plannedAt >= 0) {
    const flag = (i: number) => g.sectors[i]?.id ?? "-";
    const squads = g.tactics?.squads ?? [];
    console.log(
      `plan: main effort ${flag(board.main)} for ${Math.round((g.tick - board.mainSince) / 30)} s | ` +
        Object.values(board.missions)
          .map((m) => `squad ${m.squad} (${squads.find((s) => s.id === m.squad)?.members.length ?? "?"}) ${m.kind} ${flag(m.flag)}`)
          .join(", "),
    );
  } else console.log("plan: none (the commander does not run on this field)");
}
console.log("\nbot work: " + JSON.stringify(g.scheduler.summary()));
