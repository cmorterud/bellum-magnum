// The hive section leader: how a squad carries out its mission.
//
// First drill, fix and flank (SS 143, 1917: the rifle sections and Lewis gun
// fix the enemy with fire while the bombers and the rest work round a
// flank). A squad sent against a flag the side believes is defended picks a
// flank from the shared picture, the side of the flag with less enemy
// believed on it. Two of every five of its soldiers are named the flank
// party: they walk to a point to that side of the flag first, by a route
// that keeps out of fire, and go in for the flag from there. The others go
// straight in as before, which is what holds the defenders' eyes.
//
// The order is the squad's for as long as it is sent against that flag and
// the flag stands. An earlier version re-read it every plan: an order lasted
// 14 s on average and one flanker in ten came within 10 m of the point
// (2026-12-12), so nothing was ever flanked.
//
// Second drill, the covered way. On a map with hidden ways across it, one
// squad in four of an attack (or as the plan says, OffensivePlan.goRound) goes
// round whole: into the hollow, along it past the flag, and out at the
// defenders' side or rear. They wait for each other where it ends and come out
// together: one man at a time surprised nobody.
import type { AiSoldier, AiSquad, AiWorld } from "./world";
import type { Vec } from "../engine/vec";
import type { Mission } from "./commander";
import { along, lineLength, stretch } from "../engine/polyline";
import { believedStrength } from "./picture";

export const sectionRules = {
  // A flag with fewer enemies believed within flagReach metres than this is
  // simply walked onto (flagReach is the commander's commandRules.near).
  flankAt: 2,
  flagReach: 30,
  // The flank is judged, and taken, this far to the side of the flag.
  offset: 22,
  // Enemy strength is counted within this of each side's point.
  reach: 20,
  // Two of every five soldiers of the squad go round.
  share: 0.4,
  // A flanker within this of the point has arrived and turns on the flag.
  arrive: 7,
  // Squads farther than this from the flag are not yet given a flank: the
  // approach comes first, and the picture of the flag is too old to choose by.
  from: 90,
  // The point stays this far inside the map's edge.
  margin: 6,
};

export const coveredRules = {
  // One squad in this many of the attack takes a covered way when there is one,
  // unless the plan says otherwise.
  every: 4,
  // A way serves a flag it passes, or comes out, within this of it, metres.
  reach: 48,
  // They leave it this far past the flag.
  past: 16,
  // The walk may be this many times the straight line, and this much more.
  detour: 1.8,
  extra: 30,
  // A soldier within this of a point goes on to the next.
  arrive: 6,
  // One who meets the way within this of it is on it, metres.
  join: 12,
  // At the end the first man waits until this share of the squad's living men
  // is up, or this long at most.
  gather: 0.6,
  gatherWithin: 12,
  gatherTicks: 12 * 30,
  // Until they come out they fight only what is this near, metres: men who
  // stopped for every enemy in sight stood still half the time, and one in
  // three ever arrived.
  fightWithin: 14,
  // Coming out they run for the flag the same way, until this near it, metres,
  // or for this long: its defenders look the other way, and the reserves
  // coming up from behind do not.
  rushTo: 16,
  rushTicks: 15 * 30,
};

export interface Drill {
  kind: "fixAndFlank" | "coveredWay";
  flag: number;
  // The points the flank party walks to in turn: one to the side of the flag,
  // or the bends of the covered way.
  way: Vec[];
  since: number;
  // The flank party, and those of it that have reached the point (or cannot).
  party: Set<number>;
  done: Set<number>;
  // How many of the points each of them has passed.
  passed: Map<number, number>;
  // When the first of them came to the end of a covered way, and once they go in.
  gathering?: number;
  gone?: number;
}
// The stretch of covered way that takes a squad from `centre` round `flag`.
export function coveredApproach(ways: readonly (readonly Vec[])[], centre: Vec, flag: Vec): Vec[] | undefined {
  const straight = Math.hypot(flag.x - centre.x, flag.z - centre.z);
  let best: { way: Vec[]; walk: number } | undefined;
  for (const line of ways) {
    // The flag lies further along it than the squad.
    const way = along(flag, line).at < along(centre, line).at ? [...line].reverse() : line;
    const target = along(flag, way),
      here = along(centre, way);
    if (target.off > coveredRules.reach || target.at - here.at < sectionRules.offset) continue;
    const points = stretch(way, here.at, Math.min(target.length, target.at + coveredRules.past));
    const last = points.at(-1)!;
    const walk = here.off + lineLength(points) + Math.hypot(flag.x - last.x, flag.z - last.z);
    if (walk > straight * coveredRules.detour + coveredRules.extra) continue;
    if (!best || walk < best.walk) best = { way: points, walk };
  }
  return best?.way;
}
// From when squads may go round in the phase that is open (OffensivePlan.phases, roundAfter).
const roundFrom = (g: AiWorld) => {
  const after = g.offensive && g.map.offensive?.phases?.[g.offensive.phase]?.roundAfter;
  return after ? g.offensive!.since + after * 30 : 0;
};
const drills = new WeakMap<AiSquad, Drill>();
export const squadDrill = (s: AiSquad) => drills.get(s);

// Called when the side plans: gives each attacking squad its drill.
export function leadSection(g: AiWorld, s: AiSquad, mission: Mission | undefined, centre: Vec) {
  const side = g.picture?.sides[s.team];
  const flag = mission ? g.ai.objectives(s.team)[mission.flag] : undefined;
  const attacking = !!mission && !!flag && (mission.kind === "assault" || mission.kind === "fix") && flag.owner !== s.team;
  if (!side || !attacking) {
    drills.delete(s);
    return;
  }
  const old = drills.get(s);
  const round = roundFrom(g);
  // Kept while the squad is sent against this flag: a flank changed every
  // plan is no flank. Only once the time to go round has come may it change.
  if (old && old.flag === mission!.flag && !(old.kind === "fixAndFlank" && old.since < round && g.tick >= round)) {
    // Who falls on the covered way sets out along it again when he is back.
    if (old.kind === "coveredWay")
      for (const id of old.party)
        if (g.players[id].hp <= 0) {
          old.passed.delete(id);
          old.done.delete(id);
        }
    return;
  }
  drills.delete(s);
  const alive = s.members.filter((id) => g.players[id].hp > 0);
  if (
    g.offensive?.attacker === s.team &&
    g.tick >= round &&
    s.id % (g.map.offensive?.goRound ?? coveredRules.every) === 0 &&
    g.map.coveredWays
  ) {
    const way = coveredApproach(g.map.coveredWays, centre, flag!);
    if (way) {
      drills.set(s, {
        kind: "coveredWay",
        flag: mission!.flag,
        way,
        since: g.tick,
        party: new Set(alive),
        done: new Set(),
        passed: new Map(),
      });
      return;
    }
  }
  const dx = flag!.x - centre.x,
    dz = flag!.z - centre.z,
    d = Math.hypot(dx, dz);
  if (d < sectionRules.offset || d > sectionRules.from) return;
  if (believedStrength(side, g.tick, flag!, sectionRules.flagReach) < sectionRules.flankAt) return;
  // Left and right of the squad's line of approach, kept inside the map.
  const halfW = g.map.width / 2 - sectionRules.margin,
    halfD = g.map.depth / 2 - sectionRules.margin;
  const point = (sign: number): Vec => ({
    x: Math.max(-halfW, Math.min(halfW, flag!.x - (dz / d) * sign * sectionRules.offset)),
    z: Math.max(-halfD, Math.min(halfD, flag!.z + (dx / d) * sign * sectionRules.offset)),
  });
  const left = point(1),
    right = point(-1);
  const foeLeft = believedStrength(side, g.tick, left, sectionRules.reach),
    foeRight = believedStrength(side, g.tick, right, sectionRules.reach);
  // The emptier side; on a tie, odd and even squads take different sides.
  const pick = foeLeft < foeRight || (foeLeft === foeRight && s.id % 2 === 0) ? left : right;
  // Every other soldier from the second on: never the squad's first.
  const count = Math.floor(alive.length * sectionRules.share);
  const party = new Set(alive.filter((_, k) => k % 2 === 1).slice(0, count));
  if (!party.size) return;
  drills.set(s, { kind: "fixAndFlank", flag: mission!.flag, way: [pick], since: g.tick, party, done: new Set(), passed: new Map() });
}

// A way with heights of its own goes up or down a stair: a man over or under a point of it is not there yet.
const sameFloor = (p: AiSoldier, at: Vec) => at.y === undefined || Math.abs(p.y - at.y) < 2;

// Where a soldier of the flank party is to walk before it turns on the flag;
// null for everyone else, and for a flanker that has arrived.
export function flankPoint(g: AiWorld, p: AiSoldier, s: AiSquad | undefined): Vec | null {
  if (!s) return null;
  const drill = drills.get(s);
  if (!drill || drill.flag !== p.objective || !drill.party.has(p.id) || drill.done.has(p.id)) return null;
  const arrive = drill.kind === "coveredWay" ? coveredRules.arrive : sectionRules.arrive;
  let next = drill.passed.get(p.id) ?? 0;
  // One who comes into the way farther along does not walk back to its mouth.
  if (drill.kind === "coveredWay" && next < drill.way.length - 1) {
    const { at, off } = along(p, drill.way);
    if (off < coveredRules.join && sameFloor(p, drill.way[next]))
      while (next < drill.way.length - 1 && at > along(drill.way[next], drill.way).at) next++;
  }
  while (next < drill.way.length && Math.hypot(p.x - drill.way[next].x, p.z - drill.way[next].z) <= arrive && sameFloor(p, drill.way[next]))
    next++;
  drill.passed.set(p.id, next);
  if (next < drill.way.length) return drill.way[next];
  if (drill.kind === "coveredWay" && !gathered(g, drill)) return drill.way[next - 1];
  drill.done.add(p.id);
  return null;
}
// Whether a squad at the end of its covered way goes in: enough of it is up, or
// the first there has waited long enough.
function gathered(g: AiWorld, drill: Drill) {
  if (drill.gone !== undefined) return true;
  drill.gathering ??= g.tick;
  const end = drill.way[drill.way.length - 1];
  let living = 0,
    up = 0;
  for (const id of drill.party) {
    const q = g.players[id];
    if (q.hp <= 0) continue;
    living++;
    if (Math.hypot(q.x - end.x, q.z - end.z) <= coveredRules.gatherWithin) up++;
  }
  if (up < living * coveredRules.gather && g.tick - drill.gathering < coveredRules.gatherTicks) return false;
  drill.gone = g.tick;
  return true;
}
// Whether he has come to the end of the covered way and waits there for the rest.
export function flankWaits(p: AiSoldier, s: AiSquad | undefined): boolean {
  const drill = s && drills.get(s);
  return (
    !!drill &&
    drill.gathering !== undefined &&
    drill.gone === undefined &&
    drill.party.has(p.id) &&
    drill.passed.get(p.id) === drill.way.length
  );
}
// Whether he is on his way round by a covered way, or running in from the end of it.
export function goingRound(g: AiWorld, p: AiSoldier, s: AiSquad | undefined): boolean {
  const drill = s && drills.get(s);
  if (drill?.kind !== "coveredWay" || drill.flag !== p.objective || !drill.party.has(p.id)) return false;
  if (!drill.done.has(p.id)) return true;
  const flag = g.sectors[drill.flag];
  return (
    drill.gone !== undefined && g.tick - drill.gone < coveredRules.rushTicks && Math.hypot(p.x - flag.x, p.z - flag.z) > coveredRules.rushTo
  );
}
// A flanker with no way to the point goes in with the rest.
export function flankUnreachable(p: AiSoldier, s: AiSquad | undefined) {
  if (s) drills.get(s)?.done.add(p.id);
}
// Whether the squad has a flank party still walking round this flag.
export function flankUnderWay(g: AiWorld, s: AiSquad, flag: number): boolean {
  const drill = drills.get(s);
  if (!drill || drill.flag !== flag) return false;
  for (const id of drill.party) if (!drill.done.has(id) && g.players[id].hp > 0) return true;
  return false;
}
