// Kit balance: plays seeded all-bot matches headless and tallies, by loadout,
// lives, kills, kills per life, damage dealt and the range of each kill. A
// quick check that one kit is not far deadlier than the rest (the light
// machine gun against the bolt-action rifle, for one).
//   npx esbuild tools/kit-balance.ts --bundle --platform=node --format=esm --outfile=/tmp/kit-balance.mjs
//   node /tmp/kit-balance.mjs <map> <mode> <seed> [minutes] [teamSize] [pick]
// Picks ("boltAction:sling+lightGun:sling", "lightScope") go to every other bot it fits, and those with it are counted apart.
// Prints one JSON line; tools/kit-balance-batch.mjs adds many up.
import { Game } from "../src/simulation";
import { botCommand } from "../src/bot-brain";
import { WorldCollision } from "../src/collision-world";
import { prepareNavigation } from "../src/navigation";
import { idle } from "../src/command";
import { battlefields } from "../src/battlefields";
import { battleModes } from "../src/battle-modes";
import { supportsTanks } from "../src/tanks";
import { readPicks } from "../src/class-mastery";
import { gunTypeOf } from "../src/gun-fittings";
import { gunKill } from "../src/gun-kill";
import type { Event, Soldier } from "../src/sim-types";
import { pistolOnly } from "../src/loadouts";
import { equippedStats } from "../src/weapons";

const [mapId = "spring-offensive", modeId = "default", seedText = "1", minutesText = "6", sizeText, pick] = process.argv.slice(2);
const field = battlefields.find((m) => m.id === mapId);
if (!field) throw Error(`Unknown map ${mapId}`);
const mode = battleModes(field).find((m) => m.id === modeId);
if (!mode) throw Error(`Unknown mode ${modeId}`);
const map = mode.map;
const g = new Game(
  new WorldCollision(map),
  true,
  480 * 30,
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

const picks = pick ? readPicks(pick.split("+")) : [];
if (pick && !picks?.length) throw Error(`Unknown pick ${pick}`);
if (picks?.length)
  for (const p of g.players) if ((p.teamIndex + Number(seedText) + (p.team === "blue" ? 0 : 1)) % 2) g.selectMasteries(p, picks);

// No bot carries a semi-automatic rifle: some riflemen do for a trial of what fits it.
if (pick?.includes("selfLoader"))
  for (const p of g.players) if (p.loadout === "rifleman" && p.teamIndex % 5 < 2) g.selectLoadout(p, "assault");

interface Tally {
  soldiers: number;
  deaths: number;
  kills: number;
  damage: number;
  hits: number;
  ranges: number[];
}
const kits = new Map<string, Tally>();
const kit = (name: string) => {
  let t = kits.get(name);
  if (!t) kits.set(name, (t = { soldiers: 0, deaths: 0, kills: 0, damage: 0, hits: 0, ranges: [] }));
  return t;
};
/** His kit, and with a pick on trial the type of his gun and whether he has it. */
const named = (p: Soldier | undefined) => {
  if (!p) return "?";
  if (!pick || p.scavenged || pistolOnly(p)) return p.loadout ?? "?";
  const on = p.mastery ?? p.fitting,
    main = p.inventory?.primary,
    type = main && gunTypeOf(equippedStats({ weapon: main.kind, weaponId: main.id }));
  return `${pick.includes(":") ? type : p.loadout}${on ? " WITH" : ""}`;
};
const counted = (e: Event, killer: number) =>
  pick?.includes(":") ? gunKill(g.players, e, killer) !== undefined : e.type === "death" && e.report?.kind !== "artillery";
const kitOf = (id: number) => named(g.players[id]);
const end = g.tick + Number(minutesText) * 60 * 30;
while (g.phase === "playing" && g.tick < end) {
  g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
  for (const e of g.events) {
    if (e.type === "damage" && e.kind === "bullet" && e.source !== e.actor && g.players[e.source]) {
      const t = kit(kitOf(e.source));
      t.damage += e.amount ?? 0;
      t.hits++;
    } else if (e.type === "death") {
      kit(kitOf(e.actor)).deaths++;
      const killer = e.killer === undefined ? undefined : g.players[e.killer];
      const victim = g.players[e.actor];
      // With something for a gun on trial only that gun's own kills count: a shell's or a mounted gun's would swamp them.
      if (killer && killer.team !== victim.team && !(pick && !counted(e, killer.id))) {
        const t = kit(named(killer));
        t.kills++;
        t.ranges.push(Math.hypot(killer.x - victim.x, killer.z - victim.z));
      }
    }
  }
}
for (const p of g.players) kit(named(p)).soldiers++;
const median = (xs: number[]) => (xs.length ? +[...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)].toFixed(1) : null);
const out = Object.fromEntries(
  [...kits].map(([k, t]) => [
    k,
    {
      soldiers: t.soldiers,
      deaths: t.deaths,
      kills: t.kills,
      hits: t.hits,
      damage: Math.round(t.damage),
      medianKillRange: median(t.ranges),
      killsPast40m: t.ranges.filter((r) => r > 40).length,
    },
  ]),
);
console.log(JSON.stringify({ map: mapId, mode: modeId, seed: Number(seedText), minutes: +(g.tick / 1800).toFixed(1), kits: out }));
