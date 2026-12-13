// Bot scorecard: one seeded, headless bot match measured per side
// (src/bot-scorecard.ts), with an optional difficulty per side and an
// optional scripted stand-in player (src/stand-in-players.ts).
//   npx esbuild tools/bot-scorecard.ts --bundle --platform=node --format=esm --outfile=/tmp/bot-scorecard.mjs
//   node /tmp/bot-scorecard.mjs <map> <mode> <seconds> [seed] [--size N] [--blue recruit|regular|veteran]
//     [--red ...] [--blue-brain legacy|hive] [--red-brain ...] [--standin rusher|camper|flanker|marksman] [--standin-team blue|red] [--out file.json]
// mode: default|domination|ctf. The match runs to its end or to <seconds>,
// counted from zero hour where the map opens with a bombardment.
// tools/difficulty-ladder.mjs runs many of these and sums them up.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createScorecard } from "../src/bot-scorecard";
import { battlefields, battleModes } from "../src/battlefields";
import { battlePerformance } from "../src/battle-performance";
import { Game, TestCollision, botCommand, difficulties, idle, prepareNavigation, type Difficulty, type Team } from "../src/simulation";
import { standInKinds, standInPlayers, type StandInKind } from "../src/stand-in-players";
import { supportsTanks } from "../src/tanks";

const flag = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const valued = new Set(["size", "blue", "red", "blue-brain", "red-brain", "standin", "standin-team", "out"]);
const args = process.argv.slice(2).filter((a, i, all) => !a.startsWith("--") && !(all[i - 1]?.startsWith("--") && valued.has(all[i - 1].slice(2))));
const [name = "spring-offensive", modeId = "default", seconds = "480", seed = "1"] = args;
const field = battlefields.find((m) => m.id === name);
if (!field) throw Error(`Unknown map ${name}; one of ${battlefields.map((m) => m.id).join(", ")}`);
const mode = battleModes(field).find((m) => m.id === modeId);
if (!mode) throw Error(`Unknown mode ${modeId} on ${name}`);
const level = (text: string | undefined): Difficulty | undefined => {
  if (text === undefined) return undefined;
  if (!(difficulties as string[]).includes(text)) throw Error(`Unknown difficulty ${text}`);
  return text as Difficulty;
};
const blue = level(flag("blue")), red = level(flag("red"));
const brain = (text: string | undefined) => {
  if (text !== undefined && text !== "legacy" && text !== "hive") throw Error(`Unknown brain ${text}`);
  return text as "legacy" | "hive" | undefined;
};
const blueBrain = brain(flag("blue-brain")), redBrain = brain(flag("red-brain"));
const standIn = flag("standin") as StandInKind | undefined;
if (standIn && !(standInKinds as readonly string[]).includes(standIn)) throw Error(`Unknown stand-in ${standIn}`);
const standInTeam = (flag("standin-team") ?? "blue") as Team;
const size = flag("size");

const map = mode.map;
// A stand-in takes the player's own seat, soldier zero, on the side asked
// for: the match then treats him as a person. Without one every seat is a bot.
// Domination and capture the flag last as long as a match in the game does
// (main.ts plays 480 s unless ?duration= says otherwise), so a scorecard
// result there is the one a player would see; an attack's own clock ends it.
const matchSeconds = 480;
const g = new Game(new TestCollision(map), true, (map.offensive ? 3600 : matchSeconds) * 30, Number(seed), { difficulty: "regular" }, {
  map, humanPlayerIds: standIn ? [0] : [], ...(standIn ? { humanTeam: standInTeam } : {}),
  tanks: supportsTanks(map), ...(size ? { teamSize: Number(size) } : {}),
  ...(blue || red ? { sideDifficulty: { ...(blue ? { blue } : {}), ...(red ? { red } : {}) } } : {}),
  ...(blueBrain || redBrain ? { sideBrain: { ...(blueBrain ? { blue: blueBrain } : {}), ...(redBrain ? { red: redBrain } : {}) } } : {}),
});
prepareNavigation(g.map);
const card = createScorecard(g);
const drive = standIn ? standInPlayers(new Map([[0, standIn]])) : undefined;
if (standIn) card.track(0, standIn);
battlePerformance.enabled = true;
battlePerformance.reset();
const hash = createHash("sha256");
// Attack and defend opens with a bombardment the attackers wait out: the
// card and the clock start at zero hour, as in tools/scrum-audit.ts.
const start = g.offensive?.zeroHour?.at ?? 0;
const end = start + Number(seconds) * 30;
let ticks = 0;
while (g.phase === "playing" && g.tick < end) {
  const measured = g.tick >= start;
  if (measured) card.before();
  const first = g.players[0];
  g.step(drive ? drive(g, first) ?? idle() : first.hp > 0 ? botCommand(g, first) : idle());
  if (measured) card.after();
  hash.update(JSON.stringify(g.events));
  ticks++;
}
const stages = battlePerformance.summary().stages as Record<string, { totalMs: number; maxMs: number }>;
const result = {
  map: field.id, mode: modeId, seed: Number(seed), soldiers: g.players.length,
  levels: { blue: g.settingsOf("blue").difficulty, red: g.settingsOf("red").difficulty },
  brains: { blue: g.settingsOf("blue").brain, red: g.settingsOf("red").brain },
  botWork: g.scheduler.summary(),
  standIn: standIn ? { kind: standIn, team: g.players[0].team, weapon: g.players[0].weapon } : null,
  hash: hash.digest("hex").slice(0, 16),
  offensive: g.offensive ? { attacker: g.offensive.attacker, phase: g.offensive.phase, result: g.offensive.result ?? null } : null,
  botsMsPerTick: +((stages.bots?.totalMs ?? 0) / Math.max(1, ticks)).toFixed(3),
  ...card.result(),
};
const out = flag("out");
if (out) writeFileSync(out, JSON.stringify(result, null, 1));
const s = result.sides;
console.log(out
  ? `${field.id} ${modeId} seed ${seed} ${result.levels.blue} v ${result.levels.red}${standIn ? ` +${standIn}` : ""}: ${result.winner ?? "unfinished"} ${result.scores.blue}-${result.scores.red} in ${result.seconds}s, aimed hits/aimed shot ${s.blue.hitsPerAimedShot}/${s.red.hitsPerAimedShot}`
  : JSON.stringify(result, null, 1));
