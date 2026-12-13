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
// (2026-12-12), so nothing was ever flanked. Given 90 m out and 22 m to the
// side, flankers walked 66-107 m and a quarter of them arrived; given 45 m
// out and 15 m to the side, 37% arrive after walks a third shorter
// (2026-12-13, four attack maps, two seeds each).
import type { Vec } from "./map";
import { believedStrength, type Mission } from "./hive-command";
import type { Game, Soldier } from "./simulation";
import type { Squad } from "./squads";

export const sectionRules = {
  // A flag with fewer enemies believed near than this is simply walked onto.
  flankAt: 2,
  // The flank is judged, and taken, this far to the side of the flag.
  offset: 15,
  // Enemy strength is counted within this of each side's point.
  reach: 20,
  // Two of every five soldiers of the squad go round.
  share: 0.4,
  // A flanker within this of the point has arrived and turns on the flag.
  arrive: 7,
  // Squads farther than this from the flag are not yet given a flank: the
  // approach comes first, and the picture of the flag is too old to choose by.
  from: 45,
  // The point stays this far inside the map's edge.
  margin: 6,
};

export interface Drill {
  kind: "fixAndFlank";
  flag: number;
  // The point to the side of the flag the flank party walks to.
  side: Vec;
  since: number;
  // The flank party, and those of it that have reached the point (or cannot).
  party: Set<number>;
  done: Set<number>;
}
const drills = new WeakMap<Squad, Drill>();
export const squadDrill = (s: Squad) => drills.get(s);

// Called when the side plans: gives each attacking squad its drill.
export function leadSection(g: Game, s: Squad, mission: Mission | undefined, centre: Vec) {
  const side = g.picture?.sides[s.team];
  const flag = mission ? g.sectors[mission.flag] : undefined;
  const attacking = !!mission && !!flag && (mission.kind === "assault" || mission.kind === "fix") && flag.owner !== s.team;
  if (!side || !attacking) { drills.delete(s); return; }
  const old = drills.get(s);
  // Kept while the squad is sent against this flag: a flank changed every
  // plan is no flank.
  if (old && old.flag === mission!.flag) return;
  drills.delete(s);
  const dx = flag!.x - centre.x, dz = flag!.z - centre.z, d = Math.hypot(dx, dz);
  if (d < sectionRules.offset || d > sectionRules.from) return;
  if (believedStrength(side, g.tick, flag!) < sectionRules.flankAt) return;
  // Left and right of the squad's line of approach, kept inside the map.
  const halfW = g.map.width / 2 - sectionRules.margin, halfD = g.map.depth / 2 - sectionRules.margin;
  const point = (sign: number): Vec => ({
    x: Math.max(-halfW, Math.min(halfW, flag!.x - (dz / d) * sign * sectionRules.offset)),
    z: Math.max(-halfD, Math.min(halfD, flag!.z + (dx / d) * sign * sectionRules.offset)),
  });
  const left = point(1), right = point(-1);
  const foeLeft = believedStrength(side, g.tick, left, sectionRules.reach), foeRight = believedStrength(side, g.tick, right, sectionRules.reach);
  // The emptier side; on a tie, odd and even squads take different sides.
  const pick = foeLeft < foeRight || (foeLeft === foeRight && s.id % 2 === 0) ? left : right;
  const alive = s.members.filter((id) => g.players[id].hp > 0);
  // Every other soldier from the second on: never the squad's first.
  const count = Math.floor(alive.length * sectionRules.share);
  const party = new Set(alive.filter((_, k) => k % 2 === 1).slice(0, count));
  if (!party.size) return;
  drills.set(s, { kind: "fixAndFlank", flag: mission!.flag, side: pick, since: g.tick, party, done: new Set() });
}

// Where a soldier of the flank party is to walk before it turns on the flag;
// null for everyone else, and for a flanker that has arrived.
export function flankPoint(g: Game, p: Soldier, s: Squad | undefined): Vec | null {
  if (!s) return null;
  const drill = drills.get(s);
  if (!drill || drill.flag !== p.objective || !drill.party.has(p.id) || drill.done.has(p.id)) return null;
  if (Math.hypot(p.x - drill.side.x, p.z - drill.side.z) <= sectionRules.arrive) { drill.done.add(p.id); return null; }
  return drill.side;
}
// A flanker with no way to the point goes in with the rest.
export function flankUnreachable(p: Soldier, s: Squad | undefined) {
  if (s) drills.get(s)?.done.add(p.id);
}
// Whether the squad has a flank party still walking round this flag.
export function flankUnderWay(g: Game, s: Squad, flag: number): boolean {
  const drill = drills.get(s);
  if (!drill || drill.flag !== flag) return false;
  for (const id of drill.party) if (!drill.done.has(id) && g.players[id].hp > 0) return true;
  return false;
}
