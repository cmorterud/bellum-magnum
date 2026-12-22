// Explosive audit: plays one seeded all-bot match headless and counts the
// grenades, rifle grenades, mortar bombs and shells each side sends, per
// minute, with how close each hand grenade bursts to the nearest enemy.
//   npx esbuild tools/explosive-audit.ts --bundle --platform=node --format=esm --outfile=/tmp/explosive-audit.mjs
//   node /tmp/explosive-audit.mjs <map> <mode> <seed> [teamSize] [seconds]
import { Game } from "../src/simulation";
import { botCommand } from "../src/bot-brain";
import { WorldCollision } from "../src/collision-world";
import { prepareNavigation } from "../src/navigation";
import { battlefields } from "../src/battlefields";
import { battleModes } from "../src/battle-modes";
import { supportsTanks } from "../src/tanks";

const [mapId = "verdun", modeId = "default", seedText = "1", sizeText = "", secondsText = "480"] = process.argv.slice(2);
const field = battlefields.find((m) => m.id === mapId);
if (!field) throw Error(`Unknown map ${mapId}`);
const mode = battleModes(field).find((m) => m.id === modeId);
if (!mode) throw Error(`Unknown mode ${modeId}`);
const map = mode.map;
const seconds = Number(secondsText);
const g = new Game(
  new WorldCollision(map),
  true,
  seconds * 30,
  Number(seedText),
  { difficulty: "regular" },
  {
    map,
    humanPlayerIds: [],
    tanks: supportsTanks(map),
    ...(sizeText ? { teamSize: Number(sizeText) } : {}),
  },
);
prepareNavigation(g.map);

const counts: Record<string, number> = {};
const bump = (k: string, n = 1) => (counts[k] = (counts[k] ?? 0) + n);
const near: number[] = [];
const launchedIds = new Set<number>();
let kills = 0,
  grenadeKills = 0,
  shellKills = 0,
  mortarKills = 0;
let seen = 0;
const called = new Set<number>();
const rifleNear: number[] = [];
const start = g.tick;
while (g.phase === "playing" && g.tick - start < seconds * 30) {
  g.step(botCommand(g, g.players[0]));
  for (const e of g.events) {
    if (e.id <= seen) continue;
    seen = e.id;
    if (e.type === "grenadeThrow") {
      if (e.launched) launchedIds.add(e.grenade);
      bump(e.launched ? "rifle grenades fired" : "hand grenades thrown");
    } else if (e.type === "smokeThrow") bump("smoke thrown");
    else if (e.type === "grenadeExplosion") {
      const dead = e.hits.filter((h) => g.players[h.target]?.hp <= 0).length;
      if (e.mortar) {
        mortarKills += dead;
        continue;
      }
      grenadeKills += dead;
      const thrower = g.players[e.actor];
      let best = Infinity;
      for (const q of g.players)
        if (q.hp > 0 || e.hits.some((h) => h.target === q.id))
          if (thrower && q.team !== thrower.team) best = Math.min(best, Math.hypot(q.x - e.at.x, q.z - e.at.z));
      if (launchedIds.has(e.grenade)) {
        rifleNear.push(best);
        bump("rifle grenade kills", dead);
        continue;
      }
      near.push(best);
      bump("hand grenade hits", e.hits.length);
      bump("hand grenade kills", dead);
    } else if (e.type === "mortar" && e.phase === "launch") bump("mortar bombs");
    else if (e.type === "artilleryCall")
      called.add(e.mission), bump(e.ranging ? "artillery ranging calls" : `artillery missions (${e.shell ?? "he"})`);
    else if (e.type === "artilleryLaunch") {
      const shell = g.artillery.shells.find((s) => s.id === e.shell);
      const kind = shell?.barrage
        ? `barrage ${shell.barrage}`
        : shell?.ambient
          ? "ambient"
          : shell?.boundary
            ? "boundary"
            : called.has(e.mission)
              ? "called"
              : "other";
      bump(`shells: ${kind}`);
    } else if (e.type === "shrapnelBurst") {
      shellKills += e.hits.filter((h) => g.players[h.target]?.hp <= 0).length;
    } else if (e.type === "artilleryImpact") {
      const dead = (e as { hits?: { target: number }[] }).hits?.filter((h) => g.players[h.target]?.hp <= 0).length ?? 0;
      shellKills += dead;
    } else if (e.type === "firePlan" && e.phase === "call") bump(`fire plan ${e.kind}`);
    else if (e.type === "death") kills++;
  }
  g.events.length = 0;
  seen = 0;
}
const minutes = (g.tick - start) / 1800;
const spread = (a: number[]) => {
  a.sort((x, y) => x - y);
  const q = (f: number) => (a.length ? a[Math.floor(f * (a.length - 1))].toFixed(1) : "-");
  return `p25 ${q(0.25)} m, median ${q(0.5)} m, p75 ${q(0.75)} m; within 3 m ${a.filter((d) => d < 3).length}/${a.length}`;
};
const side = g.players.filter((p) => p.team === "blue").length;
console.log(`${mapId} ${modeId} seed ${seedText}, ${side} a side, ${minutes.toFixed(1)} min${g.phase !== "playing" ? " (ended)" : ""}`);
for (const [k, v] of Object.entries(counts).sort())
  console.log(`  ${k.padEnd(32)} ${String(v).padStart(5)}  ${(v / minutes).toFixed(1)}/min`);
console.log(`  hand grenade burst to nearest enemy: ${spread(near)}`);
console.log(`  rifle grenade burst to nearest enemy: ${spread(rifleNear)}`);
console.log(`  deaths ${kills}: grenades ${grenadeKills}, mortar ${mortarKills}, shells ${shellKills}`);
