// The bot debug view's decision log, headless (src/bot-debug.ts): plays a
// seeded bot match and prints, every <every> seconds, the card of each
// chosen bot: mode, target, post, squad mission and his last decisions.
//   npx esbuild tools/bot-decisions.ts --bundle --platform=node --format=esm --outfile=/tmp/bot-decisions.mjs
//   node /tmp/bot-decisions.mjs <map> <mode> <seconds> [seed] [--bots 3,40] [--every 30] [--level regular]
import { battlefields } from "../src/battlefields";
import { battleModes } from "../src/battle-modes";
import { BotDecisionLog, botCard, flagMissions } from "../src/bot-debug";
import { Game } from "../src/simulation";
import { botCommand } from "../src/bot-brain";
import { WorldCollision } from "../src/collision-world";
import { prepareNavigation } from "../src/navigation";
import type { Difficulty } from "../src/sim-types";
import { idle } from "../src/command";
import { supportsTanks } from "../src/tanks";

const flag = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const args = process.argv.slice(2).filter((a, i, all) => !a.startsWith("--") && !all[i - 1]?.startsWith("--"));
const [name = "verdun", modeId = "default", seconds = "120", seed = "1"] = args;
const field = battlefields.find((m) => m.id === name);
if (!field) throw Error(`Unknown map ${name}; one of ${battlefields.map((m) => m.id).join(", ")}`);
const map = battleModes(field).find((m) => m.id === modeId)?.map;
if (!map) throw Error(`Unknown mode ${modeId} on ${name}`);
const g = new Game(
  new WorldCollision(map),
  true,
  3600 * 30,
  Number(seed),
  { difficulty: (flag("level") ?? "regular") as Difficulty },
  { map, humanPlayerIds: [], tanks: supportsTanks(map) },
);
prepareNavigation(g.map);
const bots = (flag("bots") ?? "3,40").split(",").map(Number);
const every = Number(flag("every") ?? 30) * 30;
const start = g.offensive?.zeroHour?.at ?? 0,
  end = start + Number(seconds) * 30;
const log = new BotDecisionLog();
while (g.phase === "playing" && g.tick < end) {
  g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
  log.observe(g, g.events);
  if (g.tick <= start || (g.tick - start) % every) continue;
  console.log(`\n== ${((g.tick - start) / 30).toFixed(0)} s ==`);
  for (const team of ["blue", "red"] as const) {
    const m = flagMissions(g, team);
    if (m.size) console.log(`${team} missions: ${[...m].map(([f, l]) => `${g.sectors[f].id} ${l}`).join(", ")}`);
  }
  for (const id of bots) {
    const p = g.players.find((q) => q.id === id);
    if (p) console.log(`-- ${p.hp > 0 ? botCard(g, p, log) : `#${id} down`}`);
  }
}
