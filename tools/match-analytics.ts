// Match analytics: plays one seeded all-bot match headless and records where
// soldiers stand, fight and die, how long each flag is held, when phases fall
// and who wins. The report (tools/match-report.mjs) turns a folder of these
// files into heatmaps and balance tables. Bots are a proxy for flow and
// balance (where the layout funnels people), not for what feels fun.
//   npx esbuild tools/match-analytics.ts --bundle --platform=node --format=esm --outfile=/tmp/match-analytics.mjs
//   node /tmp/match-analytics.mjs <map> <mode> <seed> [teamSize] [--out dir] [--think 1|2]
// map: a battlefield id (spring-offensive, trenches, gallipoli, ...);
// mode: default|domination|ctf (src/battle-modes.ts).
// --think: ticks between a bot's decisions. Large sides think half as often
// (largeBattleTeamSize), so a comparison across that size may want to hold it.
// tools/match-analytics-batch.mjs runs many of these in parallel.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Game } from "../src/simulation";
import { botCommand } from "../src/bot-brain";
import { WorldCollision } from "../src/collision-world";
import { prepareNavigation } from "../src/navigation";
import { idle } from "../src/command";
import { battlefields } from "../src/battlefields";
import { battleModes } from "../src/battle-modes";
import { dominationRules } from "../src/domination";
import { dist, groundHeight } from "../src/map";
import { supportsTanks } from "../src/tanks";
import { crowdMeter } from "./match-crowding";

const args = process.argv.slice(2);
const outAt = args.indexOf("--out");
const outDir = outAt >= 0 ? args[outAt + 1] : "playtest-artifacts/match-analytics";
const thinkAt = args.indexOf("--think");
const positional = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--out" && args[i - 1] !== "--think");
const [mapId = "trenches", modeId = "default", seedText = "1", sizeText] = positional;
const field = battlefields.find((m) => m.id === mapId);
if (!field) throw Error(`Unknown map ${mapId}; one of ${battlefields.map((m) => m.id).join(", ")}`);
const mode = battleModes(field).find((m) => m.id === modeId);
if (!mode)
  throw Error(
    `Unknown mode ${modeId}; one of ${battleModes(field)
      .map((m) => m.id)
      .join(", ")}`,
  );
const map = mode.map;
const seed = Number(seedText);

const g = new Game(
  new WorldCollision(map),
  true,
  480 * 30,
  seed,
  { difficulty: "regular" },
  {
    map,
    humanPlayerIds: [],
    tanks: supportsTanks(map),
    ...(sizeText ? { teamSize: Number(sizeText) } : {}),
  },
);
if (thinkAt >= 0) g.botThinkStride = Number(args[thinkAt + 1]);
prepareNavigation(g.map);

// The grid covers the fought-over rectangle (the map is centred on 0, 0).
const CELL = 4;
const width = map.playArea?.width ?? map.width,
  depth = map.playArea?.depth ?? map.depth;
const x0 = -width / 2,
  z0 = -depth / 2;
const cols = Math.ceil(width / CELL),
  rows = Math.ceil(depth / CELL);
const grid = () => new Array<number>(cols * rows).fill(0);
const cell = (x: number, z: number) => {
  const c = Math.floor((x - x0) / CELL),
    r = Math.floor((z - z0) / CELL);
  return c < 0 || r < 0 || c >= cols || r >= rows ? -1 : r * cols + c;
};
const bump = (a: number[], x: number, z: number) => {
  const i = cell(x, z);
  if (i >= 0) a[i]++;
};
const heat = {
  presence: { blue: grid(), red: grid() },
  deaths: { blue: grid(), red: grid() }, // by the victim's side, where the victim fell
  kills: { blue: grid(), red: grid() }, // by the killer's side, where the killer stood
};

// The axis the two sides face each other along, and which way blue faces.
const sx = map.spawn.red.x - map.spawn.blue.x,
  sz = map.spawn.red.z - map.spawn.blue.z;
const axis: "x" | "z" = Math.abs(sx) >= Math.abs(sz) ? "x" : "z";
const blueSign = Math.sign(axis === "x" ? sx : sz) || 1; // + when blue advances toward +axis
const along = (p: { x: number; z: number }) => (axis === "x" ? p.x : p.z);

const start = g.offensive?.zeroHour?.at ?? 0;
const sectorStats = g.sectors.map((s) => ({
  id: s.id,
  name: s.name ?? s.id,
  x: +s.x.toFixed(1),
  z: +s.z.toFixed(1),
  home: s.home ?? null,
  owned: { blue: 0, red: 0, none: 0 },
  contested: 0,
  changes: [] as { t: number; team: string; kind: string }[],
}));
const deaths: { t: number; team: string; x: number; z: number; kx?: number; kz?: number; kind: string; weapon?: string }[] = [];
const timeline: {
  t: number;
  alive: Record<string, number>;
  front: Record<string, number | null>;
  reach: Record<string, number | null>;
  owners: string;
  scores: Record<string, number>;
}[] = [];
const ctfEvents: { t: number; action: string; team: string; flag: string; x?: number; z?: number }[] = [];
// Canal swing spans swung shut (src/swing-bridge.ts), with the time.
const swings: { t: number; id: string }[] = [];
const phases: number[] = [];
const ctfReach = { blue: 0, red: 0 }; // farthest a carrier got toward the home drop, 0..1
const crowd = crowdMeter(g);
let samples = 0;
const started = Date.now();
const t = () => +((g.tick - start) / 30).toFixed(1);
const quant = (xs: number[], q: number) => (xs.length ? xs[Math.min(xs.length - 1, Math.floor(xs.length * q))] : null);

while (g.phase === "playing") {
  const before = new Map(g.players.map((p) => [p.id, { x: p.x, z: p.z, yaw: p.yaw }]));
  g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
  const blow = new Map<number, { kind: string; weapon?: string }>();
  for (const e of g.events) if (e.type === "damage") blow.set(e.actor, { kind: e.kind ?? "?", weapon: e.weapon });
  for (const e of g.events) {
    if (e.type === "death") {
      const victim = g.players[e.actor],
        at = before.get(e.actor) ?? victim;
      const killer = e.killer !== undefined ? g.players[e.killer] : undefined;
      const kAt = e.killer !== undefined ? before.get(e.killer) : undefined;
      const b = blow.get(e.actor);
      bump(heat.deaths[victim.team], at.x, at.z);
      if (killer && kAt && killer.team !== victim.team) bump(heat.kills[killer.team], kAt.x, kAt.z);
      deaths.push({
        t: t(),
        team: victim.team,
        x: +at.x.toFixed(1),
        z: +at.z.toFixed(1),
        ...(kAt && killer && killer.team !== victim.team ? { kx: +kAt.x.toFixed(1), kz: +kAt.z.toFixed(1) } : {}),
        kind: b?.kind ?? "none",
        ...(b?.weapon ? { weapon: b.weapon } : {}),
      });
    } else if (e.type === "capture" || e.type === "neutralized") {
      const s = sectorStats.find((q) => q.id === e.sector);
      s?.changes.push({ t: t(), team: e.team, kind: e.type });
    } else if (e.type === "offensive" && e.phase === "taken") phases.push(t());
    else if (e.type === "destruction" && e.change.swings?.length) swings.push(...e.change.swings.map((id) => ({ t: t(), id })));
    else if (e.type === "flag")
      ctfEvents.push({
        t: t(),
        action: e.action,
        team: e.team,
        flag: e.flag,
        ...(e.at ? { x: +e.at.x.toFixed(1), z: +e.at.z.toFixed(1) } : {}),
      });
  }
  if (g.tick > start) crowd.events(before);
  if (g.tick <= start || g.tick % 30 !== 0) continue;
  // Once a second: where everyone stands, who holds what.
  samples++;
  crowd.sample();
  const alive = { blue: 0, red: 0 };
  const fronts: Record<string, number[]> = { blue: [], red: [] };
  for (const p of g.players) {
    if (p.hp <= 0) continue;
    alive[p.team]++;
    bump(heat.presence[p.team], p.x, p.z);
    fronts[p.team].push(along(p));
  }
  g.sectors.forEach((s, i) => {
    const st = sectorStats[i];
    st.owned[s.owner ?? "none"]++;
    if (s.contested) st.contested++;
  });
  if (g.ctf)
    for (const f of g.ctf.flags)
      if (f.carrier !== null) {
        const carrierTeam = f.team === "blue" ? "red" : "blue";
        const drop = g.ctf.drops[carrierTeam];
        const total = dist(f.home, drop),
          left = dist(g.players[f.carrier], drop);
        if (total > 0) ctfReach[carrierTeam] = Math.max(ctfReach[carrierTeam], +(1 - left / total).toFixed(2));
      }
  if (samples % 10 === 0) {
    // Front line: the most advanced quarter of each side, in axis metres.
    const front: Record<string, number | null> = {},
      reach: Record<string, number | null> = {};
    for (const team of ["blue", "red"] as const) {
      const sign = team === "blue" ? blueSign : -blueSign;
      const xs = fronts[team].map((v) => v * sign).sort((a, b) => a - b);
      const q = quant(xs, 0.75),
        m = quant(xs, 0.95);
      front[team] = q === null ? null : +(q * sign).toFixed(1);
      reach[team] = m === null ? null : +(m * sign).toFixed(1);
    }
    timeline.push({
      t: t(),
      alive,
      front,
      reach,
      owners: g.sectors.map((s) => (s.owner ? s.owner[0] : "-")).join(""),
      scores: { ...g.scores },
    });
  }
}

// The plan view: ground height at 2 m and solid boxes, drawn under the heatmaps.
const PLAN = 2;
const pc = Math.ceil(width / PLAN),
  pr = Math.ceil(depth / PLAN);
const heights: number[] = [];
for (let r = 0; r < pr; r++)
  for (let c = 0; c < pc; c++) heights.push(+groundHeight(x0 + (c + 0.5) * PLAN, z0 + (r + 0.5) * PLAN, map).toFixed(2));
const boxes = map.boxes
  .filter((b) => b.h >= 1 && b.w * b.d >= 2 && b.w < width / 2 && b.d < depth / 2)
  .map((b) => [+b.x.toFixed(1), +b.z.toFixed(1), +b.w.toFixed(1), +b.d.toFixed(1)]);

// Where each side spawns while each phase is open (a phase's own spawn, else
// the one before it, else the map's).
function phaseSpawns() {
  let at = { blue: { ...map.spawn.blue }, red: { ...map.spawn.red } };
  return (map.offensive?.phases ?? []).map((p) => (at = { blue: p.spawn?.blue ?? at.blue, red: p.spawn?.red ?? at.red }));
}
const o = g.offensive;
const result = {
  version: 1,
  map: mapId,
  mapName: field.name,
  mode: modeId,
  seed,
  teamSize: g.teamSize,
  think: g.botThinkStride,
  scoring: g.scoring,
  seconds: t(),
  wallSeconds: +((Date.now() - started) / 1000).toFixed(1),
  winner: g.winner,
  scores: g.scores,
  offensive: o
    ? {
        attacker: o.attacker,
        result: o.result ?? null,
        phasesTotal: o.phases.length,
        phasesTaken: o.phase,
        phaseTimes: phases,
        phaseFlags: o.phases.map((ids) => ids.map((i) => g.sectors[i].id)),
        phaseSpawns: phaseSpawns(),
      }
    : null,
  ...(swings.length ? { swings } : {}),
  ctf: g.ctf
    ? {
        takes: g.ctf.takes,
        reach: ctfReach,
        events: ctfEvents,
        pickups: g.ctf.flags.map((f) => ({ id: f.id, team: f.team, x: +f.home.x.toFixed(1), z: +f.home.z.toFixed(1) })),
        drops: Object.fromEntries(
          Object.entries(g.ctf.drops).map(([k, d]) => [k, { x: +d.x.toFixed(1), z: +d.z.toFixed(1), name: d.name }]),
        ),
      }
    : null,
  axis,
  blueSign,
  samples,
  spawn: map.spawn,
  captureRadius: dominationRules.radius,
  grid: { cell: CELL, x0, z0, cols, rows },
  heat,
  sectors: sectorStats,
  deaths,
  crowd: crowd.result(),
  poolLeft: o ? g.reinforcements.remaining[o.attacker] : null,
  timeline,
  plan: { cell: PLAN, cols: pc, rows: pr, heights, boxes },
};
mkdirSync(outDir, { recursive: true });
const file = join(outDir, `${mapId}.${modeId}.${seed}.json`);
writeFileSync(file, JSON.stringify(result));
console.log(
  JSON.stringify({
    file,
    map: mapId,
    mode: modeId,
    seed,
    seconds: result.seconds,
    wall: result.wallSeconds,
    winner: g.winner,
    scores: g.scores,
    phases: o ? `${o.phase}/${o.phases.length}` : undefined,
    deaths: deaths.length,
  }),
);
