// How a map's ways are used: plays one seeded all-bot battle headless and says,
// for every flag, from which side it is entered, how wide the attack comes on,
// where it dies, how long the flag stands, and how soon a man meets the enemy
// after coming back. tools/match-analytics.ts says who stands where; this says
// whether there is a way round.
//   npx esbuild tools/map-routes.ts --bundle --platform=node --format=esm --outfile=/tmp/map-routes.mjs
//   node /tmp/map-routes.mjs <map> <mode> <seed> <teamSize> [out.json]
import { writeFileSync } from "node:fs";
import { Game } from "../src/simulation";
import { WorldCollision } from "../src/collision-world";
import { prepareNavigation } from "../src/navigation";
import { battlefields } from "../src/battlefields";
import { battleModes } from "../src/battle-modes";
import { flagContains } from "../src/domination";
import { dist, groundHeight } from "../src/map";
import { objectiveOpen } from "../src/objective-open";
import { supportsTanks } from "../src/tanks";
import type { Team } from "../src/sim-types";

const [mapId, modeId, seed, size, out] = process.argv.slice(2);
const field = battlefields.find((m) => m.id === mapId);
const mode = field && battleModes(field).find((m) => m.id === modeId);
if (!mode) throw Error("map-routes <map> <mode> <seed> <teamSize> [out.json]");
const map = mode.map;
const g = new Game(
  new WorldCollision(map),
  true,
  480 * 30,
  Number(seed),
  { difficulty: "regular" },
  {
    map,
    humanPlayerIds: [],
    tanks: supportsTanks(map),
    teamSize: Number(size),
  },
);
prepareNavigation(g.map);

// Within `near` of a flag counts as coming at it; the way in is read where a man crossed that circle.
const near = map.width < 200 ? 14 : 25;
const start = g.offensive?.zeroHour?.at ?? 0;
const nobody = new Map();
const flags = g.sectors.map((s) => ({
  id: s.id,
  name: s.name,
  x: s.x,
  z: s.z,
  opened: -1,
  taken: [] as number[],
  owner: s.owner,
  open: 0,
  contested: 0,
  attackersNear: 0,
  defendersNear: 0,
  // Ways in for whoever doesn't hold it, in eighths of a circle from straight ahead (0) round (4 is from behind).
  ways: new Array<number>(8).fill(0),
  // The same for the men who got as far as the ring.
  inside: new Array<number>(8).fill(0),
  // Attackers killed within the circle, and those who fell on their way there.
  diedNear: 0,
  diedFar: 0,
  defendersDied: 0,
  from: { blue: { x: 0, z: 0, n: 0 }, red: { x: 0, z: 0, n: 0 } },
}));
type Life = { at: number; x: number; z: number; contact?: number; fired?: number; reached?: number; end?: number; team: Team };
const lives: Life[] = [],
  life = new Map<number, Life>();
const crossed = new Map<string, number>(),
  entered = new Set<string>();
const deaths: [number, number, string, string, number, number, number][] = [];
const cell = 4,
  cols = Math.ceil(map.width / cell),
  rows = Math.ceil(map.depth / cell);
const grid = () => new Array<number>(cols * rows).fill(0);
// One grid of each side's men for each phase (or the whole battle).
const phases = g.offensive && !g.offensive.lanes ? g.offensive.phases.length : 1;
const presence = Array.from({ length: phases }, () => ({ blue: grid(), red: grid() }));
const phaseNow = () => Math.min(phases - 1, g.offensive && !g.offensive.lanes ? g.offensive.phase : 0);

while (g.phase === "playing") {
  const was = g.players.map((p) => ({ x: p.x, z: p.z }));
  g.stepPlayers(nobody);
  if (g.tick <= start) continue;
  for (const e of g.events) {
    if (e.type === "respawn") {
      const p = g.players[e.actor],
        l: Life = { at: g.tick, x: p.x, z: p.z, team: p.team };
      life.set(p.id, l);
      lives.push(l);
      for (const f of flags) crossed.delete(`${p.id} ${f.id}`), entered.delete(`${p.id} ${f.id}`);
      if (!g.offensive || p.team === g.offensive.attacker)
        flags.forEach((f, i) => {
          if (!objectiveOpen(g, i) || g.sectors[i].owner === p.team) return;
          const from = f.from[p.team];
          from.x += p.x;
          from.z += p.z;
          from.n++;
        });
    } else if (e.type === "fire") {
      const l = life.get(e.actor);
      if (l) l.fired ??= g.tick;
    } else if (e.type === "damage") {
      for (const id of [e.actor, e.source]) {
        const l = life.get(id);
        if (l && g.players[e.actor]?.team !== g.players[e.source]?.team) l.contact ??= g.tick;
      }
    } else if (e.type === "death") {
      const p = g.players[e.actor],
        at = was[e.actor],
        l = life.get(e.actor),
        k = e.killer === undefined ? undefined : was[e.killer];
      if (l) l.end = g.tick;
      life.delete(e.actor);
      deaths.push([
        +at.x.toFixed(1),
        +at.z.toFixed(1),
        p.team,
        k ? "k" : "-",
        phaseNow(),
        +(k?.x ?? 0).toFixed(1),
        +(k?.z ?? 0).toFixed(1),
      ]);
      // Of the flags he could take, the nearest is the one he was going for.
      const going = flags
        .filter((_, i) => objectiveOpen(g, i) && g.sectors[i].owner !== p.team)
        .sort((a, b) => dist(a, at) - dist(b, at))[0];
      if (going && (!g.offensive || p.team === g.offensive.attacker)) {
        if (dist(going, at) <= near) going.diedNear++;
        else going.diedFar++;
      }
      const held = flags.find((f, i) => objectiveOpen(g, i) && g.sectors[i].owner === p.team && dist(f, at) <= near);
      if (held) held.defendersDied++;
    }
  }
  g.sectors.forEach((s, i) => {
    const f = flags[i];
    f.x = s.x;
    f.z = s.z;
    if (s.owner !== f.owner) {
      if (s.owner) f.taken.push(+((g.tick - start) / 30).toFixed(0));
      f.owner = s.owner;
    }
    if (!objectiveOpen(g, i)) return;
    if (f.opened < 0) f.opened = (g.tick - start) / 30;
    f.open++;
    if (s.contested) f.contested++;
  });
  if (g.tick % 5) continue;
  for (const p of g.players) {
    if (p.hp <= 0 || p.downed) continue;
    flags.forEach((f, i) => {
      if (!objectiveOpen(g, i)) return;
      const d = dist(p, f),
        key = `${p.id} ${f.id}`;
      const l = life.get(p.id);
      if (d <= near + 10 && l) l.reached ??= g.tick;
      if (d > near) return void (crossed.delete(key), entered.delete(key));
      const foe = g.sectors[i].owner !== p.team;
      if (foe) f.attackersNear++;
      else f.defendersNear++;
      if (!foe || (g.offensive && p.team !== g.offensive.attacker)) return;
      if (!crossed.has(key)) {
        const back = f.from[p.team],
          from = back.n ? { x: back.x / back.n, z: back.z / back.n } : map.spawn[p.team],
          turn = Math.atan2(p.z - f.z, p.x - f.x) - Math.atan2(from.z - f.z, from.x - f.x),
          eighth = ((Math.round((turn / Math.PI) * 4) % 8) + 8) % 8;
        crossed.set(key, eighth);
        f.ways[eighth]++;
      }
      if (!entered.has(key) && flagContains(g, p, g.sectors[i])) {
        entered.add(key);
        f.inside[crossed.get(key)!]++;
      }
    });
  }
  if (g.tick % 30) continue;
  for (const p of g.players)
    if (p.hp > 0) {
      const c = Math.floor((p.x + map.width / 2) / cell),
        r = Math.floor((p.z + map.depth / 2) / cell);
      if (c >= 0 && r >= 0 && c < cols && r < rows) presence[phaseNow()][p.team][r * cols + c]++;
    }
}
const median = (xs: number[]) => (xs.length ? +xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)].toFixed(1) : null);
const o = g.offensive;
const summary = {
  map: mapId,
  mode: modeId,
  seed: Number(seed),
  minutes: +((g.tick - start) / 1800).toFixed(1),
  winner: g.winner,
  attack: o ? (g.winner === o.attacker ? "won" : `lost (${o.result ?? "men"})`) : undefined,
  scores: o ? undefined : g.scores,
  caps: g.ctf ? g.ctf.takes : undefined,
  deathsAMinute: +(deaths.length / ((g.tick - start) / 1800)).toFixed(1),
  // Seconds from coming back: to being in reach of an open flag, to the first blow given or taken, to the end.
  toFlag: median(lives.filter((l) => l.reached).map((l) => (l.reached! - l.at) / 30)),
  toFight: median(lives.filter((l) => l.contact).map((l) => (l.contact! - l.at) / 30)),
  life: median(lives.filter((l) => l.end).map((l) => (l.end! - l.at) / 30)),
  neverReached: +(lives.filter((l) => l.end && !l.reached).length / Math.max(1, lives.filter((l) => l.end).length)).toFixed(2),
  flags: flags
    .filter((f) => f.open)
    .map((f) => {
      const share = (w: number[]) => {
        const n = w.reduce((a, b) => a + b, 0) || 1;
        return {
          n,
          front: +((w[0] + w[1] + w[7]) / n).toFixed(2),
          side: +((w[2] + w[6]) / n).toFixed(2),
          back: +((w[3] + w[4] + w[5]) / n).toFixed(2),
        };
      };
      return {
        id: f.id,
        name: f.name,
        opened: +f.opened.toFixed(0),
        taken: f.taken,
        openFor: +(f.open / 30).toFixed(0),
        contested: +(f.contested / f.open).toFixed(2),
        ways: share(f.ways),
        inside: share(f.inside),
        diedNear: f.diedNear,
        diedFar: f.diedFar,
        defendersDied: f.defendersDied,
        men: +((f.attackersNear * 5) / f.open).toFixed(1),
        foes: +((f.defendersNear * 5) / f.open).toFixed(1),
      };
    }),
};
if (out) {
  const heights: number[] = [];
  for (let r = 0; r < map.depth / 2; r++)
    for (let c = 0; c < map.width / 2; c++)
      heights.push(+groundHeight(c * 2 + 1 - map.width / 2, r * 2 + 1 - map.depth / 2, map).toFixed(1));
  writeFileSync(
    out,
    JSON.stringify({
      summary,
      flagsAt: flags.map(({ id, x, z }) => ({ id, x, z })),
      width: map.width,
      depth: map.depth,
      cell,
      cols,
      rows,
      presence,
      deaths,
      heights,
      spawns: map.offensive?.phases.map((p) => p.spawn) ?? map.spawn,
      boxes: map.boxes
        .filter((b) => b.h >= 1 && b.w * b.d >= 2 && b.w < map.width / 2)
        .map((b) => [b.x, b.z, b.w, b.d].map((v) => +v.toFixed(1))),
    }),
  );
}
console.log(JSON.stringify(summary));
