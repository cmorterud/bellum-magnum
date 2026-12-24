// Waves: an attack's men go over together.
//
// Without this an attacker who comes back walks to the flag by himself, and the
// attack is a stream of single men: on Verdun a man running at a flag had two
// others running within 25 m of him, and fifteen ran together about once in
// three minutes (four bot matches, 2026-12-24). From the other trench that is
// never the thing this war is remembered for, a line of men coming on at once.
//
// So the commander gathers the men who are not yet in the fight:
//
//  1. Form up. They walk to a line abreast short of the main effort's flag, on
//     the last ground its defenders can't see into, and wait there, low.
//  2. Go. Once enough of them stand on the line, or the first has waited long
//     enough, the whistles blow and the whole line runs for the flag,
//     without stopping to trade shots until it is close.
//
// Men already near the flag fight on as they were, and machine guns stay out of
// the line to fire over it. While a storm gathers (src/ai/storm.ts) the wave
// stands aside: the storm is the same idea with three lines, and the men who
// come back after it has gone in form the next wave behind it.
//
// Nothing here names a map: the line comes from where the men and the flag are,
// and the ground between. A plan opts in (AiWorld.map.offensive.waves).
import type { AiCommand, AiSoldier, AiSquad, AiWorld, Side } from "./world";
import { dist, type Vec } from "../engine/vec";
import type { IntentBoard } from "./commander";
import { squadDrill } from "./section";

export const waveRules = {
  // The line forms this far from the flag: the first of these the flag can't see.
  lineAt: [38, 43, 48, 53, 58],
  // and at this one when it sees them all.
  openLineAt: 48,
  // Men this much farther out than the line, or more, are gathered; nearer
  // ones are already in the fight.
  behind: -3,
  // Places along the line: between men, between ranks, and men to a rank.
  gap: 2.4,
  rankGap: 3,
  ranks: 3,
  perRank: 13,
  // On his place.
  arrive: 2.2,
  // The whistle blows when this share of the side's living men are on the line,
  share: 0.4,
  // or the first of them has waited this long and at least `few` are with him.
  waitTicks: 22 * 30,
  few: 6,
  // The run lasts until he is this near the flag, or this long.
  close: 15,
  goTicks: 22 * 30,
  // An enemy this near is fought, run or no run.
  fightWithin: 9,
  // Lines stay on the map by this much.
  margin: 6,
};

export interface Wave {
  flag: number;
  // Waves sent so far this match.
  sent: number;
  // The line's middle, and the way it faces.
  line: Vec;
  facing: Vec;
  // Every place on the line, and who has each.
  places: Vec[];
  held: Map<number, number>;
  // When the first man reached his place, -1 while nobody has.
  waiting: number;
}
// A man who has gone over: with which wave's flag, when, and how far to the
// side of the flag he runs, so the line stays a line.
export interface Gone {
  flag: number;
  at: number;
  aside: Vec;
}
export interface Waves {
  forming?: Wave;
  gone: Map<number, Gone>;
  sent: number;
}

const fit = (p: AiSoldier | undefined): p is AiSoldier => !!p && p.hp > 0 && !p.downed;

function formLine(g: AiWorld, flag: number, men: AiSoldier[], sent: number): Wave | undefined {
  const at = g.sectors[flag];
  const mid = men.reduce((a, p) => ({ x: a.x + p.x / men.length, z: a.z + p.z / men.length }), { x: 0, z: 0 });
  const d = Math.max(1, dist(mid, at)),
    facing = { x: (at.x - mid.x) / d, z: (at.z - mid.z) / d },
    side = { x: -facing.z, z: facing.x };
  const halfW = (g.map.playArea?.width ?? g.map.width) / 2 - waveRules.margin,
    halfD = (g.map.playArea?.depth ?? g.map.depth) / 2 - waveRules.margin;
  const point = (back: number, aside: number): Vec => ({
    x: Math.max(-halfW, Math.min(halfW, at.x - facing.x * back + side.x * aside)),
    z: Math.max(-halfD, Math.min(halfD, at.z - facing.z * back + side.z * aside)),
  });
  // Never behind the men it is for.
  const reach = waveRules.lineAt.filter((r) => r <= d + 6);
  const hidden = reach.find((r) => [-12, 0, 12].filter((aside) => g.ai.inSight(at, point(r, aside))).length <= 1);
  const back = hidden ?? Math.min(waveRules.openLineAt, Math.max(waveRules.lineAt[0], d));
  const places: Vec[] = [];
  for (let rank = 0; rank < waveRules.ranks; rank++)
    for (let i = 0; i < waveRules.perRank; i++) {
      // From the middle outward, each rank in the gaps of the one before.
      const aside = (Math.ceil(i / 2) * (i % 2 ? 1 : -1) + (rank % 2 ? 0.5 : 0)) * waveRules.gap;
      const place = point(back + rank * waveRules.rankGap, aside);
      if (!g.ai.blocked(place.x, place.z, 0.6) && g.ai.reaches(men[0], [place]) !== false) places.push(place);
    }
  if (places.length < waveRules.few) return undefined;
  return { flag, sent, line: point(back, 0), facing, places, held: new Map(), waiting: -1 };
}

/** Called at the end of each plan of an attack that goes in waves; `main` is the main effort's flag, or -1. */
export function planWave(g: AiWorld, team: Side, board: IntentBoard, main: number, squads: AiSquad[]) {
  if (!g.map.offensive?.waves) return;
  const waves: Waves = (board.waves ??= { gone: new Map(), sent: 0 });
  for (const [id, gone] of waves.gone) {
    // A fallen man's next life is a new one; a flag taken or shut ends the run on it.
    if (!fit(g.players[id]) || !g.ai.objectiveOpen(gone.flag) || g.sectors[gone.flag].owner === team) waves.gone.delete(id);
  }
  const storm = board.storm;
  if (main < 0 || (storm && storm.stage !== "go")) {
    waves.forming = undefined;
    return;
  }
  const flag = g.sectors[main];
  if (waves.forming && waves.forming.flag !== main) waves.forming = undefined;
  const line = waves.forming ? dist(waves.forming.line, flag) : waveRules.lineAt[0];
  const men = squads
    .filter((s) => squadDrill(s)?.kind !== "coveredWay")
    .flatMap((s) => s.members.map((id) => g.players[id]))
    .filter(
      (p) => fit(p) && !waves.gone.has(p.id) && !g.ai.heavyWeapon(p) && !g.ai.spokenFor(p) && dist(p, flag) > line + waveRules.behind,
    );
  if (!men.length) return;
  const wave = (waves.forming ??= formLine(g, main, men, waves.sent));
  if (!wave) return;
  const wanted = new Set(men.map((p) => p.id));
  for (const id of wave.held.keys()) if (!wanted.has(id)) wave.held.delete(id);
  // Each man without a place takes the free one nearest him, front rank first.
  const taken = new Set(wave.held.values());
  for (const p of men) {
    if (wave.held.has(p.id)) continue;
    let best = -1,
      cost = Infinity;
    for (let k = 0; k < wave.places.length; k++) {
      if (taken.has(k)) continue;
      const c = dist(p, wave.places[k]) + dist(wave.places[k], wave.line);
      if (c < cost) [best, cost] = [k, c];
    }
    if (best < 0) break;
    wave.held.set(p.id, best);
    taken.add(best);
    g.ai.rethinkSoon(p);
  }
  const ready = men.filter((p) => onPlace(wave, p));
  if (ready.length && wave.waiting < 0) wave.waiting = g.tick;
  if (!ready.length) wave.waiting = -1;
  const living = squads.reduce((n, s) => n + s.members.filter((id) => fit(g.players[id])).length, 0);
  const long = wave.waiting >= 0 && g.tick - wave.waiting >= waveRules.waitTicks;
  if (ready.length < living * waveRules.share && !(long && ready.length >= waveRules.few)) return;
  sendWave(g, team, waves, wave, ready);
}

function sendWave(g: AiWorld, team: Side, waves: Waves, wave: Wave, ready: AiSoldier[]) {
  // The stragglers still walking up go with it.
  const near = [...wave.held.keys()].map((id) => g.players[id]).filter((p) => ready.includes(p) || dist(p, wave.line) < 18);
  for (const p of near) {
    const aside = { x: p.x - wave.line.x, z: p.z - wave.line.z };
    const along = aside.x * wave.facing.x + aside.z * wave.facing.z;
    waves.gone.set(p.id, {
      flag: wave.flag,
      at: g.tick,
      aside: { x: aside.x - wave.facing.x * along, z: aside.z - wave.facing.z * along },
    });
    g.ai.rethinkSoon(p);
  }
  waves.sent++;
  waves.forming = undefined;
  const line = [...ready].sort((a, b) => a.x * -wave.facing.z + a.z * wave.facing.x - (b.x * -wave.facing.z + b.z * wave.facing.x));
  const blowers = [...new Set([0, line.length >> 1, line.length - 1])].map((i) => line[i]);
  g.emit({
    type: "wave",
    team,
    flag: wave.flag,
    men: near.map((p) => p.id),
    at: blowers.map((p) => ({ x: p.x, y: p.y + 1.6, z: p.z })),
  });
}

const onPlace = (wave: Wave, p: AiSoldier) => {
  const k = wave.held.get(p.id);
  return k !== undefined && dist(p, wave.places[k]) <= waveRules.arrive;
};
const wavesOf = (g: AiWorld, p: AiSoldier) => g.picture?.sides[p.team]?.board?.waves;

/** The flag a man of a wave, forming or gone, is bound for, whatever his squad's; undefined for everyone else. */
export function waveFlag(g: AiWorld, p: AiSoldier): number | undefined {
  const waves = wavesOf(g, p);
  if (!waves) return undefined;
  const flag = waves.gone.get(p.id)?.flag ?? (waves.forming?.held.has(p.id) ? waves.forming.flag : undefined);
  return flag !== undefined && g.ai.objectiveOpen(flag) ? flag : undefined;
}

/** Where a man of a wave still forming is to stand, and whether he is there; null for everyone else. */
export function wavePlace(g: AiWorld, p: AiSoldier): { at: Vec; there: boolean } | null {
  const wave = wavesOf(g, p)?.forming,
    k = wave?.held.get(p.id);
  return wave && k !== undefined ? { at: wave.places[k], there: onPlace(wave, p) } : null;
}

/** On his place in a forming line he keeps still and low, facing the flag, and shoots only from there. */
export function waitInLine(g: AiWorld, p: AiSoldier, c: AiCommand) {
  if (!wavePlace(g, p)?.there) return;
  c.x = c.z = 0;
  c.sprint = false;
  c.crouch = true;
  if (p.target >= 0) return;
  const flag = g.sectors[p.objective];
  c.yaw = Math.atan2(flag.x - p.x, p.z - flag.z);
  p.mode = "Waiting for the whistle";
}

/** Whether he is on the run with a wave that has gone over. */
export function goingOver(g: AiWorld, p: AiSoldier): boolean {
  const gone = wavesOf(g, p)?.gone.get(p.id);
  return !!gone && g.tick - gone.at < waveRules.goTicks && dist(p, g.sectors[gone.flag]) > waveRules.close;
}

/** Where he runs to: the flag, as far to its side as he stood in the line, drawing in as he nears it. */
export function wavePoint(g: AiWorld, p: AiSoldier): Vec | null {
  if (!goingOver(g, p)) return null;
  const gone = wavesOf(g, p)!.gone.get(p.id)!,
    flag = g.sectors[gone.flag],
    to = { x: flag.x + gone.aside.x * 0.6, z: flag.z + gone.aside.z * 0.6 };
  return g.ai.blocked(to.x, to.z, 0.6) ? { x: flag.x, z: flag.z } : to;
}
