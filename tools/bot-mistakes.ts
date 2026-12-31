// Bot mistakes: one seeded, headless bot match, and how often its soldiers do
// what a player watching them would call foolish. The scorecard says who wins;
// this says how they look doing it.
//   npx esbuild tools/bot-mistakes.ts --bundle --platform=node --format=esm --outfile=/tmp/bot-mistakes.mjs
//   node /tmp/bot-mistakes.mjs <map> <mode> <seconds> [seed] [--level regular] [--size N] [--trace stares]
// Rates are for each hour a soldier is alive and on foot (a battle of 80 men
// lives through one in about a minute), except the shares, which say of what.
// --trace <mistake> prints when and where each one happened, and what the bot
// thought it was doing.
import { battlefields } from "../src/battlefields";
import { battleModes } from "../src/battle-modes";
import { botCommand } from "../src/bot-brain";
import { WorldCollision } from "../src/collision-world";
import { eyeHeightOf, hitCentres } from "../src/crouch";
import { grenadeBlastRadius } from "../src/combat-rules";
import { idle } from "../src/command";
import { targetable } from "../src/downed";
import { dist } from "../src/map";
import { prepareNavigation } from "../src/navigation";
import { justBack } from "../src/safe-spawn";
import type { Difficulty, Soldier } from "../src/sim-types";
import { Game } from "../src/simulation";
import { smokeBlocks } from "../src/smoke";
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
const size = flag("size"),
  trace = flag("trace");
const g = new Game(
  new WorldCollision(map),
  true,
  3600 * 30,
  Number(seed),
  { difficulty: (flag("level") ?? "regular") as Difficulty },
  { map, humanPlayerIds: [], tanks: supportsTanks(map), ...(size ? { teamSize: Number(size) } : {}) },
);
prepareNavigation(g.map);

const rules = {
  // An enemy this near, in plain sight.
  near: 15,
  // Seen this long without a shot, a blow, a throw or a reload is a stare.
  stare: 60,
  // Time to answer a hit.
  answer: 45,
  // A round that ends short of this share of the way to the man it was meant for struck something in between.
  short: 0.7,
  // Time to start away from a grenade.
  notice: 20,
};
const mistakes = {
  // An enemy within 15 m in plain sight for 2 s, and he does nothing about it.
  stares: 0,
  // The same, with his back or side to him.
  oblivious: 0,
  // Hit by a man he could see, and 1.5 s later neither faced him, moved, got low nor fired.
  ignoredHits: 0,
  // A grenade lay within its blast of him for its last 0.7 s with nothing between, and he neither ran nor lay down.
  grenadeStays: 0,
  // Loaded his rifle standing up and still, with an enemy within 60 m looking at him.
  openReloads: 0,
  // Pressed to move for 1.5 s and went nowhere.
  wedged: 0,
  // Walked 10 m or more in 4 s to end within 2 m of where he began.
  dithers: 0,
  // Changed stance four times or more in 4 s.
  bobbing: 0,
  // Stood upright and still for 3 s with an enemy's clear line on him within 60 m, not firing.
  gawps: 0,
};
type Mistake = keyof typeof mistakes;
const by: Partial<Record<Mistake, Record<string, number>>> = {};
const shares = { hits: 0, grenades: 0, reloads: 0, shots: 0, aimed: 0, struckCover: 0, struckFriend: 0 };
let lifeTicks = 0,
  grenadeDeaths = 0,
  deaths = 0;
const start = g.offensive?.zeroHour?.at ?? 0,
  end = start + Number(seconds) * 30;
const note = (kind: Mistake, p: Soldier, more = "") => {
  mistakes[kind]++;
  const what = (by[kind] ??= {});
  what[p.mode] = (what[p.mode] ?? 0) + 1;
  if (trace === kind)
    console.log(
      `${((g.tick - start) / 30).toFixed(1)} s #${p.id} ${p.team} ${p.weapon} at ${p.x.toFixed(0)},${p.z.toFixed(0)} "${p.mode}" target ${p.target} ammo ${p.ammo} supp ${p.suppression.toFixed(2)} ${p.crouched ? "low" : p.prone ? "flat" : "up"} v ${Math.hypot(p.vx, p.vz).toFixed(1)} distracted ${p.distractedUntil > g.tick} ${more}`,
    );
};
const onFoot = (p: Soldier) =>
  p.hp > 0 && !p.downed && p.tank === undefined && p.sidecar === undefined && p.mountedGun === undefined && !p.coat && !p.aloft;
const clear = (p: Soldier, q: Soldier) => {
  const from = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z },
    to = { x: q.x, y: q.y + (q.prone ? 0.25 : q.crouched ? 0.8 : 1.2), z: q.z };
  return !smokeBlocks(g, from, to) && g.collision.ray(from, to) > 0.99;
};
const off = (p: Soldier, q: { x: number; z: number }) => {
  const a = Math.atan2(q.x - p.x, p.z - q.z) - p.yaw;
  return Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
};
interface Watch {
  life: number;
  near: number;
  since: number;
  struck: { at: number; by: number; x: number; z: number; from: { x: number; z: number } } | null;
  bomb: { id: number; since: number; x: number; z: number } | null;
  still: number;
  pressed: number;
  from: { x: number; z: number };
  trail: { x: number; z: number; tick: number }[];
  stance: number;
  changes: number[];
  quietUntil: number;
  loading: number;
}
const watches = new Map<number, Watch>();
const fresh = (p: Soldier): Watch => ({
  life: p.deaths,
  near: -1,
  since: 0,
  struck: null,
  bomb: null,
  still: 0,
  pressed: 0,
  from: { x: p.x, z: p.z },
  trail: [],
  stance: 0,
  changes: [],
  quietUntil: 0,
  loading: 0,
});
const inFlight = new Map<number, { actor: number; target: number; want: number; from: { x: number; z: number } }>();
const busy = (p: Soldier) =>
  g.tick - p.lastShotAt < 45 ||
  !!p.melee ||
  !!p.reloadAt ||
  g.tick < p.throwUntil ||
  !!p.mantle ||
  !!p.tending ||
  !!p.dressing ||
  !!p.charge ||
  !!p.carrying;

while (g.phase === "playing" && g.tick < end) {
  g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
  if (g.tick < start) continue;
  for (const e of g.events) {
    if (e.type === "fire" && e.emplacement === undefined) {
      const p = g.players[e.actor];
      shares.shots++;
      const q = p.target >= 0 ? g.players[p.target] : undefined;
      if (q && onFoot(p)) {
        shares.aimed++;
        inFlight.set(e.projectile, { actor: p.id, target: q.id, want: dist(p, q), from: { x: e.from.x, z: e.from.z } });
      }
    } else if (e.type === "impact") {
      const shot = inFlight.get(e.projectile);
      inFlight.delete(e.projectile);
      if (!shot) continue;
      const struck = e.target === null ? undefined : g.players[e.target];
      if (struck && struck.team === g.players[shot.actor].team) shares.struckFriend++;
      else if (!struck && dist(shot.from, e.at) < shot.want * rules.short) shares.struckCover++;
    } else if (e.type === "reload") {
      const p = g.players[e.actor];
      if (!onFoot(p)) continue;
      shares.reloads++;
      const w = watches.get(p.id);
      if (w) w.loading = g.tick;
    } else if (e.type === "damage" && e.kind === "bullet") {
      const p = g.players[e.actor],
        q = g.players[e.source],
        w = watches.get(e.actor);
      if (w && q && q.team !== p.team && onFoot(p) && dist(p, q) < 40 && clear(p, q)) {
        shares.hits++;
        w.struck ??= { at: g.tick, by: q.id, x: p.x, z: p.z, from: { x: q.x, z: q.z } };
      }
    } else if (e.type === "death") {
      deaths++;
      if (e.report?.kind === "grenade") grenadeDeaths++;
    }
  }
  for (const p of g.players) {
    let w = watches.get(p.id);
    if (!w || w.life !== p.deaths || !onFoot(p)) {
      watches.set(p.id, (w = fresh(p)));
      if (!onFoot(p)) continue;
    }
    lifeTicks++;
    const speed = Math.hypot(p.vx, p.vz),
      settled = g.tick >= w.quietUntil;
    // A hit he did not answer.
    if (w.struck && g.tick - w.struck.at >= rules.answer) {
      const s = w.struck;
      w.struck = null;
      const low = p.crouched || p.prone;
      if (off(p, s.from) > 0.8 && dist(p, s) < 1.5 && !low && p.lastShotAt < s.at) note("ignoredHits", p, `by #${s.by}`);
    }
    // Loading, half a second in.
    if (w.loading && g.tick - w.loading >= 15) {
      w.loading = 0;
      const open = !!p.reloadAt && !p.crouched && !p.prone && speed < 1;
      if (open && g.players.some((q) => q.team !== p.team && onFoot(q) && dist(p, q) < 60 && off(q, p) < 0.8 && clear(q, p)))
        note("openReloads", p);
    }
    // A live grenade beside him.
    let bomb: { id: number; gap: number; left: number } | undefined;
    for (const b of g.grenades) {
      if (b.kind === "smoke" || b.kind === "rifle" || b.kind === "tin" || b.gun !== undefined || b.actor === p.id || b.team === p.team)
        continue;
      const gap = dist(b, p);
      if (gap < grenadeBlastRadius && Math.abs(b.y - p.y) < 2 && (!bomb || gap < bomb.gap))
        bomb = { id: b.id, gap, left: b.explodeAt - g.tick };
    }
    if (!bomb) w.bomb = null;
    else if (w.bomb?.id !== bomb.id) w.bomb = { id: bomb.id, since: g.tick, x: p.x, z: p.z };
    else if (bomb.left <= 1 && g.tick - w.bomb.since >= rules.notice) {
      const b = g.grenades.find((x) => x.id === bomb.id)!;
      const open = hitCentres(p).some((at) => g.collision.ray({ x: b.x, y: b.y, z: b.z }, at) > 0.99);
      if (open) shares.grenades++;
      if (open && dist(p, w.bomb) < 1.5 && !p.prone) note("grenadeStays", p, `for ${g.tick - w.bomb.since} ticks`);
      w.bomb = null;
    }
    // Stance.
    const stance = p.prone ? 2 : p.crouched ? 1 : 0;
    if (stance !== w.stance) w.changes.push(g.tick);
    w.stance = stance;
    while (w.changes.length && g.tick - w.changes[0] > 120) w.changes.shift();
    if (w.changes.length >= 4) {
      note("bobbing", p);
      w.changes = [];
    }
    // Going nowhere.
    if (Math.hypot(p.command.x, p.command.z) > 0.3 && !p.mantle && !p.hop && !p.fall && !p.melee) {
      if (!w.pressed++) w.from = { x: p.x, z: p.z };
      if (w.pressed >= 45) {
        if (dist(p, w.from) < 0.3) note("wedged", p);
        w.pressed = 0;
      }
    } else w.pressed = 0;
    // Back and forth.
    if (g.tick % 6 === p.id % 6) {
      w.trail.push({ x: p.x, z: p.z, tick: g.tick });
      if (w.trail.length > 20) {
        w.trail.shift();
        let walked = 0;
        for (let i = 1; i < w.trail.length; i++) walked += dist(w.trail[i], w.trail[i - 1]);
        if (walked > 10 && dist(w.trail[0], p) < 2) {
          note("dithers", p);
          w.trail = [];
        }
      }
    }
    if (!settled || g.tick % 3 !== p.id % 3) continue;
    // An enemy in plain sight close by.
    if (busy(p)) w.near = -1;
    else {
      const old = w.near >= 0 ? g.players[w.near] : undefined;
      const good = (q: Soldier) =>
        q.team !== p.team &&
        targetable(g, q) &&
        onFoot(q) &&
        !justBack(g, q) &&
        !justBack(g, p) &&
        dist(p, q) < rules.near &&
        Math.abs(q.y - p.y) < 3 &&
        clear(p, q);
      const q = old && good(old) ? old : g.players.find(good);
      if (!q) w.near = -1;
      else if (w.near !== q.id) {
        w.near = q.id;
        w.since = g.tick;
      } else if (g.tick - w.since >= rules.stare) {
        note(
          "stares",
          p,
          `at #${q.id} ${dist(p, q).toFixed(0)} m, ${off(p, q).toFixed(1)} rad off, known ${p.awareness.confidence.toFixed(2)}`,
        );
        if (off(p, q) > 0.8) mistakes.oblivious++;
        w.near = -1;
        w.quietUntil = g.tick + 60;
      }
    }
    // Upright and still in an enemy's sights.
    if (speed > 0.4 || p.crouched || p.prone || busy(p)) w.still = g.tick;
    else if (g.tick - w.still >= 90 && g.tick % 15 === p.id % 15) {
      const seen = g.players.find((q) => q.team !== p.team && onFoot(q) && dist(p, q) < 60 && off(q, p) < 1.1 && clear(q, p));
      if (seen) {
        note("gawps", p, `seen by #${seen.id} at ${dist(p, seen).toFixed(0)} m`);
        w.still = g.tick;
      }
    }
  }
}
const hours = lifeTicks / 30 / 3600;
const share = (n: number, of: number) => +(n / Math.max(1, of)).toFixed(3);
console.log(
  JSON.stringify({
    map: name,
    mode: modeId,
    seed: Number(seed),
    level: g.settingsOf("blue").difficulty,
    seconds: Math.round((g.tick - start) / 30),
    hours: +hours.toFixed(3),
    deaths,
    grenadeDeaths,
    perHour: Object.fromEntries(Object.entries(mistakes).map(([k, n]) => [k, +(n / hours).toFixed(1)])),
    counts: { ...mistakes, ...shares },
    shares: {
      ignoredHits: share(mistakes.ignoredHits, shares.hits),
      grenadeStays: share(mistakes.grenadeStays, shares.grenades),
      openReloads: share(mistakes.openReloads, shares.reloads),
      struckCover: share(shares.struckCover, shares.aimed),
      struckFriend: share(shares.struckFriend, shares.aimed),
    },
    doing: Object.fromEntries(
      Object.entries(by).map(([k, modes]) => [
        k,
        Object.fromEntries(
          Object.entries(modes)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6),
        ),
      ]),
    ),
  }),
);
