// Lights Out audit: seeded raids by scripted parties (src/missions/stand-in-raider.ts),
// reporting how often they win, how long it takes and what gives them away.
//   npx esbuild tools/raid-audit.ts --bundle --platform=node --format=esm --outfile=raid-audit.mjs
//   node raid-audit.mjs [recruit|regular|veteran] [players] [seed,seed,...] [job,job,...]
import { everyField } from "../src/battlefields";
import { WorldCollision } from "../src/collision-world";
import "../src/missions/all";
import { enemies, players, standing } from "../src/missions/crew";
import { missionMap, missionOf, supportsMission } from "../src/missions/scripts";
import { sightOf } from "../src/missions/watch";
import { raidParty } from "../src/missions/stand-in-raider";
import { flareLight } from "../src/flares";
import { dist } from "../src/map";
import { lightAt, searchlightOn } from "../src/night";
import { Game } from "../src/simulation";
import type { Difficulty } from "../src/sim-types";

const [level = "regular", n = "1", seeds = "1,2,3,4", jobs = "line"] = process.argv.slice(2);
const map = missionMap(everyField.find((m) => supportsMission(m) && missionOf(m) === "lights-out")!);
const lanes = [-31, -15, -3, 5, 13, 25, 41];

for (const seed of seeds.split(",").map(Number)) {
  const ids = Array.from({ length: +n }, (_, i) => i),
    lane = lanes[seed % lanes.length];
  const g = new Game(
    new WorldCollision(map),
    true,
    30 * 960,
    seed,
    { difficulty: level as Difficulty },
    { map, humanPlayerIds: ids, humanTeam: "blue" },
  );
  const raider = raidParty({ lane, jobs: jobs.split(",").filter(Boolean) });
  const log: string[] = [];
  const say = (what: string) => log.push(`${(g.tick / 30).toFixed(0)}s ${what}`);
  // What gave them away: how far off he was, how he went and what lit him.
  const how = (id: number) => {
    const q = g.players[id],
      p = players(g)
        .filter(standing)
        .sort((a, b) => dist(a, q) - dist(b, q))[0];
    if (!p) return "nobody up";
    const stance = p.prone ? "prone" : p.crouched ? "low" : "standing",
      light = [searchlightOn(g, p) > 0.05 && "beam", flareLight(g, p) > 0.05 && "flare", lightAt(g, p) > 0.05 && "lit"].filter(Boolean);
    return `${dist(p, q).toFixed(0)}m ${stance} at ${p.x.toFixed(0)},${p.z.toFixed(0)} ${light.join("+") || "dark"}${sightOf(g, q, p) ? "" : " unseen"}`;
  };
  let downs = 0;
  const m = g.mission!;
  while (g.phase === "playing" && !m.result) {
    g.stepPlayers(new Map(ids.map((i) => [i, raider(g, g.players[i])])));
    for (const e of g.events) {
      const where = (id: number) => `${g.players[id].x.toFixed(0)},${g.players[id].z.toFixed(0)}`;
      if (e.type === "downed" && ids.includes(e.actor)) downs++;
      if (e.type === "mission" && e.phase === "goal") say(e.goal);
      if (e.type === "mission" && e.phase === "fuse") say("fuse went out");
      if (e.type === "mine") say(`store ${e.phase}, ${enemies(g).filter((p) => p.hp > 0).length} guards left`);
      if (
        e.type === "mission" &&
        (e.phase === "spotted" || e.phase === "stir" || e.phase === "alarm" || e.phase === "calm" || e.phase === "heard")
      )
        say(`${e.phase} by ${where(e.actor)}, ${e.phase === "spotted" ? how(e.actor) : `raider at ${where(0)}`}`);
    }
    if (g.tick % 1800 === 0) say(`at ${g.players[0].x.toFixed(0)},${g.players[0].z.toFixed(0)}`);
  }
  console.log(
    JSON.stringify({
      level,
      n: +n,
      seed,
      lane,
      won: m.result === "won",
      reason: m.reason,
      seconds: Math.round(g.tick / 30),
      seen: m.tally.seen ?? 0,
      kills: m.tally.kills ?? 0,
      downs,
      left: enemies(g).filter((p) => p.hp > 0).length,
      home: players(g).filter((p) => m.out[p.id] !== undefined).length,
      log,
    }),
  );
}
