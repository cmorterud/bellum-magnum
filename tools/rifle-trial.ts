// What a rifle that kills with one chest hit does to a battle: plays seeded
// matches under today's rule and each trial rule (src/rifle-trial.ts) and
// prints how long men last, how quickly a fight is over, who wins and what
// each kit does. A scripted stand-in (src/stand-in-players.ts) takes the
// player's seat, since a person dies more than a bot does.
//   npx esbuild tools/rifle-trial.ts --bundle --platform=node --format=esm --outfile=/tmp/rifle-trial.mjs
//   node /tmp/rifle-trial.mjs <map> <mode> <seed> <today|one|near|mine> [rusher|camper|flanker|marksman|none] [minutes]
// Prints one JSON line a match. Read them as comparisons between rules, never
// as what a person would score.
import { battleModes } from "../src/battle-modes";
import { battlefields } from "../src/battlefields";
import { botCommand } from "../src/bot-brain";
import { WorldCollision } from "../src/collision-world";
import { idle } from "../src/command";
import { prepareNavigation } from "../src/navigation";
import { parseRifleRule, tryRifles } from "../src/rifle-trial";
import { Game } from "../src/simulation";
import { standInPlayers, type StandInKind } from "../src/stand-in-players";
import { supportsTanks } from "../src/tanks";

const [mapId = "verdun", modeId = "default", seed = "1", rule = "today", kind = "rusher", minutes = "60"] = process.argv.slice(2);
const field = battlefields.find((m) => m.id === mapId);
const map = field && battleModes(field).find((m) => m.id === modeId)?.map;
if (!map) throw Error(`Unknown battlefield or mode: ${mapId} ${modeId}`);
if (rule !== "today" && !parseRifleRule(rule)) throw Error(`Unknown rule ${rule}`);
const g = new Game(
  new WorldCollision(map),
  true,
  480 * 30,
  Number(seed),
  { difficulty: "regular" },
  { map, humanPlayerIds: kind === "none" ? [] : [0], tanks: supportsTanks(map) },
);
tryRifles(g, parseRifleRule(rule));
prepareNavigation(g.map);
const drive = kind === "none" ? undefined : standInPlayers(new Map([[0, kind as StandInKind]]));

// A man is out when he goes down or dies, whichever is first; bandaged, he starts a new life.
interface Life {
  from: number;
  firstHit?: number;
  hits: number;
}
const start = g.offensive?.zeroHour?.at ?? 0;
const lives = new Map<number, Life>(g.players.map((p) => [p.id, { from: start, hits: 0 }]));
const outs: { player: boolean; life: number; fight?: number; hits: number; kit: string; by?: string; range?: number; player2?: boolean }[] =
  [];
const last = new Map<number, { source: number; kind?: string; zone?: string; weapon?: string }>();
const end = start + Number(minutes) * 1800;
let headOuts = 0;
while (g.phase === "playing" && g.tick < end) {
  const first = g.players[0];
  g.step(drive ? (drive(g, first) ?? idle()) : first.hp > 0 ? botCommand(g, first) : idle());
  for (const e of g.events) {
    if (e.type === "damage" && e.source !== e.actor) {
      const life = lives.get(e.actor);
      last.set(e.actor, e);
      if (!life) continue;
      life.firstHit ??= g.tick;
      life.hits++;
    }
    if (e.type === "revived") lives.set(e.actor, { from: g.tick, hits: 0 });
    if (e.type !== "downed" && e.type !== "death") continue;
    const life = lives.get(e.actor);
    if (!life) continue;
    lives.delete(e.actor);
    const blow = last.get(e.actor),
      victim = g.players[e.actor],
      by = blow && blow.source >= 0 && g.players[blow.source]?.team !== victim.team ? g.players[blow.source] : undefined;
    if (blow?.zone === "head") headOuts++;
    outs.push({
      player: e.actor === 0,
      life: (g.tick - life.from) / 30,
      ...(life.firstHit === undefined || !by ? {} : { fight: (g.tick - life.firstHit) / 30 }),
      hits: life.hits,
      kit: victim.loadout ?? "?",
      ...(by && blow?.kind === "bullet"
        ? { by: by.loadout ?? "?", range: Math.hypot(by.x - victim.x, by.z - victim.z), player2: by.id === 0 }
        : {}),
    });
  }
  for (const p of g.players) if (p.hp > 0 && !p.downed && !lives.has(p.id)) lives.set(p.id, { from: g.tick, hits: 0 });
}
console.log(
  JSON.stringify({
    map: mapId,
    mode: modeId,
    seed: Number(seed),
    rule,
    kind,
    minutes: +((g.tick - start) / 1800).toFixed(2),
    winner: g.phase === "playing" ? null : g.winner,
    attacker: g.offensive?.attacker,
    phases: g.offensive?.phase,
    of: g.offensive?.phases.length,
    headOuts,
    kits: g.players.reduce<Record<string, number>>((all, p) => ({ ...all, [p.loadout ?? "?"]: (all[p.loadout ?? "?"] ?? 0) + 1 }), {}),
    playerKills: g.players[0].kills,
    outs: outs.map((o) => ({
      ...o,
      life: +o.life.toFixed(1),
      ...(o.fight === undefined ? {} : { fight: +o.fight.toFixed(2) }),
      ...(o.range === undefined ? {} : { range: Math.round(o.range) }),
    })),
  }),
);
