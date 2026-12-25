// The storm of the keep: the hive attack's drill for a phase's last flag.
//
// Every flag of an attack-and-defend phase must fall, so a hive defence
// masses on one, the keep (src/ai/commander.ts). Probes of hive v hive
// matches (2026-12-13, Nimy and Verdun) showed the attack taking every other
// flag and then bleeding out in front of the keep: some 48 attackers alive
// round it, nearly all from one side, only 1 to 9 of them within 15 m at any
// moment while 20 to 29 defenders stood on it; the two sides traded about one
// for one until the attacker's pool ran dry.
//
// So once the keep is the only flag of the phase still standing, the side's
// squads storm it as one, the way a set-piece attack on a strongpoint went
// in (SS 135, 1916; SS 143, 1917):
//
//  1. Gather. The squads split into three groups by where they stand, and
//     each group walks to a forming-up point on its own side of the keep:
//     straight in front, and well round to the left and right. There they
//     wait, low, until most have arrived or the gathering has gone on too
//     long.
//  2. Prepare. A soldier calls the side's guns down on the keep when they
//     are ready, and one man of each squad throws smoke between his group
//     and the keep. The storm waits for the shells to finish falling.
//  3. Go. Every group goes in at once: each soldier makes for the flag
//     itself (all of them are capture men), without stopping to trade shots
//     at range, so the defence meets the whole attack from three sides in
//     the same moment instead of a trickle from one.
//
// A storm that has not taken the keep after a while gathers again, from the
// survivors and the men come up since. Nothing here names a map: the points
// come from the keep, the attack's side of it, and the map's walkable ground.
import type { AiCommand, AiSoldier, AiSquad, AiWorld, Side } from "./world";
import { dist, type Vec } from "../engine/vec";
import type { IntentBoard, Mission } from "./commander";
import { believedStrength } from "./picture";
const stormReach = (at: Vec, from: Vec, g: AiWorld) => g.ai.reaches(from, [at]);

export const stormRules = {
  // Forming-up points lie this far from the keep, beyond the shells' reach.
  gatherAt: 36,
  // The left and right groups form up this far round from straight in front:
  // each wing takes the bearing of these that is walkable and believed
  // emptiest of enemies (strength counted within wingReach of the point).
  wings: [40, 55, 70].map((d) => (d * Math.PI) / 180),
  wingReach: 18,
  // A soldier within this of his point has arrived.
  arrive: 8,
  // Share of the storm's soldiers near the keep that must have arrived.
  ready: 0.65,
  // Only soldiers within this of the keep are waited for.
  waitFor: 90,
  // Longest gathering, and the shortest (so a storm is not called the
  // moment the last other flag falls, with the men still on it).
  gatherTicks: 50 * 30,
  minGatherTicks: 12 * 30,
  // Smoke and shells: the storm waits this long at least after the call.
  prepTicks: 6 * 30,
  // and at most this long for a fire mission to finish.
  prepMaxTicks: 16 * 30,
  // It goes this long before the last of them, to be on the defenders as they get up.
  lead: 2.5 * 30,
  // The smoke goes this far from the thrower toward the keep.
  smokeAhead: 14,
  // A storm that has not taken the keep in this long gathers again.
  goTicks: 70 * 30,
  // unless at least stillIn of its soldiers are within onFlag of the flag.
  onFlag: 15,
  stillIn: 4,
  // The keep must hold at least this many believed defenders to be stormed;
  // fewer and the squads simply walk onto it.
  defended: 3,
};

export type StormStage = "gather" | "prepare" | "go";
export interface Storm {
  flag: number;
  stage: StormStage;
  since: number;
  started: number;
  attempt: number;
  // Forming-up point of each group, and each storming squad's group.
  points: Vec[];
  groups: Record<number, number>;
  // Squads whose smoke man has thrown in this storm.
  smoked: Set<number>;
  // Fire mission called for this storm.
  called: boolean;
}

const living = (g: AiWorld, s: AiSquad) => s.members.map((id) => g.players[id]).filter((q) => q && q.hp > 0 && !q.downed);

// Whether men standing at `at` are in plain sight from a flag, or from in front
// of it, where its defenders lie (src/ai/stand.ts).
export function seenByDefence(g: AiWorld, flag: Vec, at: Vec) {
  const d = Math.max(1, dist(flag, at)),
    out = Math.min(10, d / 2);
  return g.ai.inSight(flag, at) || g.ai.inSight({ x: flag.x + ((at.x - flag.x) / d) * out, z: flag.z + ((at.z - flag.z) / d) * out }, at);
}

// A walkable spot near the wanted forming-up point, a little nearer or
// farther and a little round: the first the defence can't see, or the first
// clear one when it sees them all, or the wanted point when none is clear.
function clearPoint(g: AiWorld, keep: Vec, bearing: number): Vec {
  const halfW = g.map.width / 2 - 6,
    halfD = g.map.depth / 2 - 6;
  let open: Vec | undefined;
  for (const r of [0, 4, 8, 13, 18, -4])
    for (const turn of [0, 0.2, -0.2, 0.4, -0.4]) {
      const d = stormRules.gatherAt + r,
        a = bearing + turn;
      const at = {
        x: Math.max(-halfW, Math.min(halfW, keep.x + Math.sin(a) * d)),
        z: Math.max(-halfD, Math.min(halfD, keep.z + Math.cos(a) * d)),
      };
      if (g.ai.blocked(at.x, at.z, 0.7)) continue;
      if (!seenByDefence(g, keep, at)) return at;
      open ??= at;
    }
  if (open) return open;
  return { x: keep.x + Math.sin(bearing) * stormRules.gatherAt, z: keep.z + Math.cos(bearing) * stormRules.gatherAt };
}

// Called at the end of each hive plan for an attacking side. `keep` is the
// phase's last standing flag, or -1. `foe` is the strength believed on it.
export function planStorm(
  g: AiWorld,
  team: Side,
  board: IntentBoard,
  keep: number,
  foe: number,
  units: { s: AiSquad; n: number; at: Vec }[],
  missions: Record<number, Mission>,
) {
  const old = board.storm;
  if (keep < 0 || (!old && foe < stormRules.defended)) {
    board.storm = undefined;
    return;
  }
  const flag = g.ai.objectives(team)[keep];
  const storming = units.filter((u) => u.n > 0 && missions[u.s.id]?.flag === keep && missions[u.s.id].kind === "assault");
  if (!storming.length) {
    board.storm = undefined;
    return;
  }
  let storm = old && old.flag === keep ? old : undefined;
  // A storm gathers again only once it has plainly stalled: not while its
  // men are on the flag or the flag is still turning their way.
  const onFlag = g.players.filter((q) => q.team === team && q.hp > 0 && dist(q, flag) < stormRules.onFlag).length;
  const regather =
    !!storm &&
    storm.stage === "go" &&
    g.tick - storm.since >= stormRules.goTicks &&
    onFlag < stormRules.stillIn &&
    !flag.contested &&
    flag.owner !== null;
  if (!storm || regather) {
    // The attack's side of the keep: where its storming strength stands now.
    const n = storming.reduce((t, u) => t + u.n, 0);
    const mid = storming.reduce((a, u) => ({ x: a.x + (u.at.x * u.n) / n, z: a.z + (u.at.z * u.n) / n }), { x: 0, z: 0 });
    const front = Math.atan2(mid.x - flag.x, mid.z - flag.z);
    // Each wing: of the bearings tried round that side, the point the side
    // believes holds fewest enemies, that the storm can walk to, the wider
    // the better on a tie.
    const side = g.picture?.sides[team];
    const wing = (sign: number) => {
      let best: Vec | undefined,
        score = Infinity;
      for (const turn of stormRules.wings) {
        const at = clearPoint(g, flag, front + sign * turn);
        if (g.ai.blocked(at.x, at.z, 0.7) || stormReach(at, mid, g) === false) continue;
        const s = (side ? believedStrength(side, g.tick, at, stormRules.wingReach) : 0) - turn * 0.5;
        if (s < score) {
          score = s;
          best = at;
        }
      }
      return best ?? clearPoint(g, flag, front + sign * stormRules.wings[0]);
    };
    storm = {
      flag: keep,
      stage: "gather",
      since: g.tick,
      started: storm?.started ?? g.tick,
      attempt: (storm?.attempt ?? 0) + 1,
      points: [wing(-1), clearPoint(g, flag, front), wing(1)],
      groups: {},
      smoked: new Set(),
      called: false,
    };
  }
  // Each storming squad to a group: squads in order round the keep from the
  // left, split into three nearly equal runs, so each walks to the side it
  // already leans toward. A squad that joins later goes to the nearest point.
  const fresh = storming.filter((u) => storm!.groups[u.s.id] === undefined);
  if (fresh.length === storming.length) {
    const front = Math.atan2(storm.points[1].x - flag.x, storm.points[1].z - flag.z);
    const round = (u: (typeof storming)[number]) =>
      Math.atan2(
        Math.sin(Math.atan2(u.at.x - flag.x, u.at.z - flag.z) - front),
        Math.cos(Math.atan2(u.at.x - flag.x, u.at.z - flag.z) - front),
      );
    [...storming]
      .sort((a, b) => round(a) - round(b) || a.s.id - b.s.id)
      .forEach((u, k) => {
        storm!.groups[u.s.id] = Math.min(2, Math.floor((k * 3) / storming.length));
      });
  } else
    for (const u of fresh)
      storm.groups[u.s.id] = storm.points.reduce((best, pt, k) => (dist(u.at, pt) < dist(u.at, storm!.points[best]) ? k : best), 0);
  for (const id of Object.keys(storm.groups).map(Number)) if (!storming.some((u) => u.s.id === id)) delete storm.groups[id];
  // The storm replaces the massed assault's wait short of the flag.
  for (const u of storming) u.s.assault = null;

  if (storm.stage === "gather") {
    let waiting = 0,
      there = 0;
    for (const u of storming) {
      const point = storm.points[storm.groups[u.s.id]];
      for (const q of living(g, u.s)) {
        if (dist(q, flag) > stormRules.waitFor) continue;
        waiting++;
        if (dist(q, point) <= stormRules.arrive) there++;
      }
    }
    const long = g.tick - storm.since;
    if (long >= stormRules.gatherTicks || (long >= stormRules.minGatherTicks && waiting > 0 && there >= waiting * stormRules.ready)) {
      storm.stage = "prepare";
      storm.since = g.tick;
    }
  } else if (storm.stage === "prepare") {
    const long = g.tick - storm.since;
    const shelling = g.artillery.missions.some((m) => m.team === team && m.endsAt > g.tick + stormRules.lead);
    if ((long >= stormRules.prepTicks && !shelling) || long >= stormRules.prepMaxTicks) {
      storm.stage = "go";
      storm.since = g.tick;
      // Everyone sets off now, a few a tick so their route searches spread.
      for (const u of storming)
        for (const q of living(g, u.s)) {
          g.ai.rethinkSoon(q);
        }
    }
  }
  board.storm = storm;
}

const stormOf = (g: AiWorld, p: AiSoldier) => {
  const storm = g.picture?.sides[p.team]?.board?.storm;
  return storm && storm.flag === p.objective ? storm : undefined;
};
const groupOf = (storm: Storm, s: AiSquad | undefined) => (s ? storm.groups[s.id] : undefined);

// Where a storming soldier is to be before the go, and whether he is there
// (then he waits). Null once the storm goes, and for soldiers not in it.
export function stormPoint(g: AiWorld, p: AiSoldier, s: AiSquad | undefined): { at: Vec; there: boolean } | null {
  const storm = stormOf(g, p);
  if (!storm || storm.stage === "go") return null;
  const group = groupOf(storm, s);
  if (group === undefined) return null;
  const at = storm.points[group];
  return { at, there: dist(p, at) <= stormRules.arrive };
}

// A soldier of a storm that has gone: he makes for the flag itself.
export function storming(g: AiWorld, p: AiSoldier, s: AiSquad | undefined): boolean {
  const storm = stormOf(g, p);
  return !!storm && storm.stage === "go" && groupOf(storm, s) !== undefined;
}

// The fire mission on the keep, for one storming soldier with the guns
// ready, once in a storm.
export function stormFireMission(g: AiWorld, p: AiSoldier, s: AiSquad | undefined): Vec | null {
  const storm = stormOf(g, p);
  if (!storm || storm.stage !== "prepare" || storm.called || groupOf(storm, s) === undefined) return null;
  // Guns not ready, or not this soldier's turn to look (each look casts a ray).
  if (g.tick < g.artillery.readyAt[p.team] || g.tick % 10 !== p.id % 10) return null;
  const flag = g.sectors[storm.flag];
  // Never onto his own men.
  if (g.players.some((q) => q.team === p.team && q.hp > 0 && dist(q, flag) < g.ai.fireMissionDanger)) return null;
  const target = { x: flag.x, z: flag.z };
  if (g.ai.fireMissionRefused(p, target)) return null;
  storm.called = true;
  return target;
}

// One man of each storming squad throws smoke toward the keep while the
// storm prepares. Returns true when this soldier's command is the throw.
export function stormSmoke(g: AiWorld, p: AiSoldier, s: AiSquad | undefined, c: AiCommand): boolean {
  const storm = stormOf(g, p);
  if (!storm || storm.stage !== "prepare" || !s || groupOf(storm, s) === undefined || storm.smoked.has(s.id)) return false;
  if (!g.ai.smokeReady(p) || g.tick < p.nextGrenade || p.reloadAt || p.hop || p.fall || p.mantle) return false;
  const flag = g.sectors[storm.flag];
  const d = dist(p, flag);
  if (d < stormRules.smokeAhead + 4 || d > stormRules.gatherAt + 14) return false;
  const aim = { x: p.x + ((flag.x - p.x) / d) * stormRules.smokeAhead, z: p.z + ((flag.z - p.z) / d) * stormRules.smokeAhead };
  storm.smoked.add(s.id);
  c.smoke = true;
  c.grenade = c.fire = c.aim = false;
  c.x = c.z = 0;
  c.yaw = Math.atan2(aim.x - p.x, -(aim.z - p.z));
  c.pitch = 0.32;
  p.mode = "Screening the storm";
  return true;
}
