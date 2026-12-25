// The stand: a flag's defenders take a line and fight from it together.
//
// Without this each defender picks a post round the flag for himself, so an
// attack that comes over as one line (src/ai/wave.ts) is met by single men
// firing as each happens to see it. So, for every flag a side is defending:
//
//  1. Man the line. The flag's own men get places abreast between the flag and
//     where the enemy comes from, each in the nearest cover that sees the
//     ground ahead. Machine guns take the ends, to fire across the front. A few
//     men are held back by the flag to win it again if it falls.
//  2. Stand to. At the enemy's whistle every man gets up to his cover and holds
//     his fire until the line is close, or he is shot at himself.
//  3. Fire. The first enemy near enough lets the whole line loose at once.
//
// Squads stay on the flags they have: moving them between threatened flags
// lost far more often (docs/BOT_BRAIN.md). Once the enemy is on the flag the
// men held back and those nearest go in to clear it, and once it is lost the
// stand is over and everyone fights for it as before.
//
// Nothing here names a map: the line comes from the flag, the enemy's side of
// it and the cover between. A plan opts in (AiWorld.map.offensive.stand).
import type { AiEvent, AiSoldier, AiSquad, AiWorld, Side } from "./world";
import { dist, type Vec } from "../engine/vec";
import type { IntentBoard } from "./commander";
import { believedNear } from "./picture";

export const standRules = {
  // The line lies this far in front of the flag, wherever the cover is best;
  // `depth` is where it would lie with cover the same everywhere.
  depths: [5, 7, 9, 11, 13, 15],
  depth: 9,
  // Places along it, from the middle outward: metres between, and the most.
  gap: 2.6,
  most: 17,
  // What cover and a view of the ground ahead are worth, against metres off `depth`.
  cover: 8,
  view: 6,
  // The ground ahead is looked at this far out.
  ahead: 26,
  // One man in `backOf` is held back, never fewer than two with six or more men there.
  backOf: 5,
  // A stand is made for this few men, or more.
  few: 4,
  // Men farther from the flag than this are still on their way; they take a place when nearer.
  near: 60,
  // The enemy's side of the flag is read from this many seen within `watch`,
  // and the line turns only for a side this far round from the last (cosine).
  seen: 4,
  watch: 75,
  turn: 0.6,
  // A line is laid out again no sooner than this.
  relayTicks: 20 * 30,
  // How far from a flag its defenders hear a whistle, and for how long they stand to.
  hears: 85,
  standToTicks: 11 * 30,
  // Fire is held until an enemy is this near a man of the line,
  loose: 27,
  // or a man is under fire this hot; he shoots back at once.
  stung: 0.2,
  // With the enemy on the flag, this many of the line go in with the men held back.
  clear: 3,
  // Standing on his place.
  there: 1.5,
};

export interface Stand {
  flag: number;
  // Toward the enemy.
  facing: Vec;
  // From the middle outward, and who has each.
  places: Vec[];
  held: Map<number, number>;
  // Men kept by the flag.
  back: Set<number>;
  laidAt: number;
  // Standing to until this tick, and whether the line has opened fire since the whistle.
  standTo: number;
  loose: boolean;
}

const fit = (p: AiSoldier | undefined): p is AiSoldier => !!p && p.hp > 0 && !p.downed;

// The way the enemy comes at a flag: from the men seen near it, or from his spawn.
function enemySide(g: AiWorld, team: Side, flag: Vec): Vec {
  const seen = believedNear(g, team, flag, standRules.watch).filter((b) => dist(b, flag) > standRules.depth);
  const from =
    seen.length >= standRules.seen
      ? { x: seen.reduce((n, b) => n + b.x, 0) / seen.length, z: seen.reduce((n, b) => n + b.z, 0) / seen.length }
      : g.map.spawn[team === "blue" ? "red" : "blue"];
  const d = Math.max(1, dist(from, flag));
  return { x: (from.x - flag.x) / d, z: (from.z - flag.z) / d };
}

function layLine(g: AiWorld, flag: Vec, facing: Vec, from: Vec, most: number): Vec[] {
  const side = { x: -facing.z, z: facing.x },
    places: Vec[] = [];
  for (let i = 0; i < most; i++) {
    const aside = Math.ceil(i / 2) * (i % 2 ? 1 : -1) * standRules.gap;
    let best: Vec | undefined,
      worth = -Infinity;
    for (const depth of standRules.depths) {
      const at = { x: flag.x + facing.x * depth + side.x * aside, z: flag.z + facing.z * depth + side.z * aside };
      if (g.ai.blocked(at.x, at.z, 0.65)) continue;
      const ahead = { x: at.x + facing.x * standRules.ahead, z: at.z + facing.z * standRules.ahead };
      const w =
        g.ai.cover(at, ahead) * standRules.cover +
        (g.ai.inSight(at, ahead) ? standRules.view : 0) -
        Math.abs(depth - standRules.depth) * 0.5;
      if (w > worth) [best, worth] = [at, w];
    }
    if (best && g.ai.reaches(from, [best]) !== false) places.push(best);
  }
  return places;
}

/** Called at the end of each plan of the side that defends; lays out and mans one line for each flag it holds. */
export function planStand(g: AiWorld, team: Side, board: IntentBoard, squads: readonly AiSquad[]) {
  if (!g.map.offensive?.stand) return;
  const stands = (board.stands ??= new Map<number, Stand>());
  let laid = false;
  for (let i = 0; i < g.sectors.length; i++) {
    const flag = g.sectors[i];
    if (!g.ai.objectiveOpen(i) || flag.owner !== team) {
      stands.delete(i);
      continue;
    }
    const men = squads
      .filter((s) => s.objective === i)
      .flatMap((s) => s.members.map((id) => g.players[id]))
      .filter((p) => fit(p) && !g.ai.spokenFor(p) && dist(p, flag) < standRules.near);
    let stand = stands.get(i);
    if (men.length < standRules.few) {
      stands.delete(i);
      continue;
    }
    // One line a plan is laid: each looks at a hundred spots.
    if (!laid && (!stand || (g.tick - stand.laidAt >= standRules.relayTicks && g.tick >= stand.standTo))) {
      const facing = enemySide(g, team, flag);
      const turned = !stand || facing.x * stand.facing.x + facing.z * stand.facing.z < standRules.turn;
      if (turned) {
        laid = true;
        const places = layLine(g, flag, facing, men[0], g.map.offensive.stand === true ? standRules.most : g.map.offensive.stand);
        if (places.length < standRules.few) continue;
        stand = { flag: i, facing, places, held: new Map(), back: new Set(), laidAt: g.tick, standTo: -1, loose: false };
        stands.set(i, stand);
      } else stand!.laidAt = g.tick;
    }
    if (stand) man(g, stand, men);
  }
}

// Gives every man of the flag his place: machine guns the ends, the rest from the middle out.
function man(g: AiWorld, stand: Stand, men: AiSoldier[]) {
  const here = new Set(men.map((p) => p.id));
  for (const id of stand.held.keys()) if (!here.has(id)) stand.held.delete(id);
  for (const id of stand.back) if (!here.has(id)) stand.back.delete(id);
  const back = men.length >= 6 ? Math.max(2, Math.floor(men.length / standRules.backOf)) : 0;
  const flag = g.sectors[stand.flag];
  // Those nearest the flag without a place are the ones held back.
  const free = men.filter((p) => !stand.held.has(p.id) && !stand.back.has(p.id));
  for (const p of [...free].sort((a, b) => dist(a, flag) - dist(b, flag) || a.id - b.id)) {
    if (stand.back.size >= back) break;
    if (!g.ai.heavyWeapon(p)) stand.back.add(p.id);
  }
  const line = Math.min(stand.places.length, men.length - stand.back.size);
  const taken = new Set(stand.held.values());
  const guns = (p: AiSoldier) => Number(g.ai.heavyWeapon(p));
  for (const p of free.filter((p) => !stand.back.has(p.id)).sort((a, b) => guns(b) - guns(a) || a.id - b.id)) {
    let best = -1,
      cost = Infinity;
    for (let k = 0; k < line; k++) {
      if (taken.has(k)) continue;
      // Higher places lie farther out along the line.
      const c = dist(p, stand.places[k]) * 0.5 + (guns(p) ? line - k : k) * 1.5;
      if (c < cost) [best, cost] = [k, c];
    }
    if (best < 0) break;
    stand.held.set(p.id, best);
    taken.add(best);
    g.ai.rethinkSoon(p);
  }
}

/** Last tick's public events: a whistle on the other side of no man's land has the line standing to. */
export function observeStands(g: AiWorld, events: readonly AiEvent[]) {
  if (!g.map.offensive?.stand) return;
  for (const e of events) {
    if ((e.type !== "wave" && e.type !== "whistle") || !e.team) continue;
    const from = Array.isArray(e.at) ? e.at : e.at ? [e.at] : [];
    for (const stand of g.picture?.sides[e.team === "blue" ? "red" : "blue"]?.board?.stands?.values() ?? []) {
      if (!from.some((v) => dist(v, g.sectors[stand.flag]) < standRules.hears)) continue;
      // A second whistle with the first line still coming holds nobody's fire.
      if (g.tick >= stand.standTo) stand.loose = false;
      stand.standTo = g.tick + standRules.standToTicks;
    }
  }
}

function standOf(g: AiWorld, p: AiSoldier): Stand | undefined {
  const stand = g.picture?.sides[p.team]?.board?.stands?.get(p.objective);
  return stand?.held.has(p.id) && g.sectors[stand.flag].owner === p.team ? stand : undefined;
}

/** A man's place in his flag's line; null for everyone else, and for those who go in to clear the flag. */
export function standPlace(g: AiWorld, p: AiSoldier): { at: Vec; facing: Vec } | null {
  const stand = standOf(g, p);
  if (!stand) return null;
  const at = stand.places[stand.held.get(p.id)!],
    flag = g.sectors[stand.flag];
  if (flag.contested && !g.ai.heavyWeapon(p)) {
    let nearer = 0;
    for (const id of stand.held.keys()) if (id !== p.id && fit(g.players[id]) && dist(g.players[id], flag) < dist(p, flag)) nearer++;
    if (nearer < standRules.clear) return null;
  }
  return { at, facing: stand.facing };
}

/** Whether his line is standing to: up at its cover, watching for the enemy it has heard. */
export function standingTo(g: AiWorld, p: AiSoldier): boolean {
  const stand = standOf(g, p);
  return !!stand && g.tick < stand.standTo && dist(p, stand.places[stand.held.get(p.id)!]) < standRules.there;
}

/** Whether he holds his fire at an enemy this far off. The first one near enough lets the whole line loose. */
export function heldFire(g: AiWorld, p: AiSoldier, distance: number): boolean {
  if (!standingTo(g, p)) return false;
  const stand = standOf(g, p)!;
  if (stand.loose || p.suppression > standRules.stung) return false;
  if (distance > standRules.loose) return true;
  stand.loose = true;
  return false;
}
