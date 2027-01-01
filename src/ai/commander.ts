// The hive commander: one plan a side, made from the shared picture.
//
// The legacy commander (src/squads.ts commandTeam) sends each squad to the
// flag that is cheapest for that squad, one squad at a time. This one plans
// for the side as a whole, from what the side believes (src/ai/picture.ts):
//
//  1. Hold what is threatened, with as much as the threat calls for.
//  2. Pick one main effort: the flag where the side can bring the most
//     strength against the least believed resistance, and send enough squads
//     there together to outnumber it. It stays the main effort until it
//     falls or has plainly failed.
//  3. Spend what is left thinly: a squad to pin each other enemy flag, so its
//     garrison cannot walk to the main effort.
//  4. With four squads or more, keep one back in reserve at the flag nearest
//     the main effort.
//
// The plan is written on the side's intent board, where every later layer
// reads its mission. For now a mission reaches the soldiers through the
// levers squads already have: the squad's flag, the reserve, and the massed
// assault that waits short of the flag until enough have gathered.
import type { AiSoldier, AiSquad, AiWorld, Side } from "./world";
import { dist, type Vec } from "../engine/vec";
import { believedStrength } from "./picture";
import { flankUnderWay, leadSection } from "./section";
import { planStorm, type Storm } from "./storm";
import { planWave, type Waves } from "./wave";
import { planStand, type Stand } from "./stand";
import type { Called } from "./call";

export const commandRules = {
  // Strength within this of a flag bears on it.
  near: 30,
  // Where a side must see for itself (AiObjective.seenAt), its reserve goes to
  // look at an own flag nobody has seen for this long, and one squad of three
  // or more is a patrol: it slips off to the enemy flag thought emptiest.
  lookAgain: 60 * 30,
  // The main effort is sent this many soldiers for each enemy believed on the
  // flag, and never fewer than minMass or less than massShare of the
  // soldiers free to attack.
  odds: 1.5,
  minMass: 8,
  massShare: 0.5,
  // A threatened flag of its own gets this many for each enemy believed near.
  holdOdds: 1.2,
  // The main effort changes only for a flag this much better, and not at all
  // for the first while unless it has fallen.
  commitTicks: 60 * 30,
  switchMargin: 6,
  // An attacker's main effort also stays while it is winning ground: while
  // the flag's control moved its way within this long. Attackers on
  // Verdun's second phase switched between two flags every minute, each time
  // as the defenders they had drawn onto the first made it look the worse
  // target, and took neither (2026-12-13).
  gainTicks: 90 * 30,
  // A squad already on a mission is this many metres "nearer" to it than it
  // stands, so squads are not swapped between flags every plan.
  keep: 20,
  // An attacking squad stays on the flag it was sent against for this long
  // whatever the plan would now prefer: the commander re-dealt its squads
  // about every 20 s (median life of a mission, Verdun and the Spring
  // Offensive, 2026-12-12), and a squad needs longer than that to walk to
  // its flag, let alone work round it.
  stickTicks: 60 * 30,
  // Metres of approach that weigh as one enemy when choosing the main effort.
  metresPerEnemy: 12,
  // An attacker that must take every open flag presses a flag farther than
  // this from its main effort with the squads the main effort does not need.
  broadFront: 40,
  // A defender keeping one flag holds back at least this many squads for it
  // before any go to outposts.
  keepSquads: 3,
  // Choosing that keep, each house standing within houseReach of a flag
  // counts as this many metres farther back: a defence stands where there
  // are walls to fight from (src/village-tactics.ts garrisons them). At most
  // houseCap houses count.
  houseWorth: 15,
  houseReach: 22,
  houseCap: 3,
};

// How many houses stand round a flag, for choosing where a defence stands.
const housesNear = (g: AiWorld, at: Vec) =>
  Math.min(
    commandRules.houseCap,
    (g.map.buildings ?? []).filter(
      (b) =>
        b.kit &&
        Math.hypot(Math.max(0, Math.abs(b.x - at.x) - b.w / 2), Math.max(0, Math.abs(b.z - at.z) - b.d / 2)) <= commandRules.houseReach,
    ).length,
  );

export type MissionKind = "assault" | "fix" | "hold" | "reserve";
export interface Mission {
  squad: number;
  kind: MissionKind;
  flag: number;
  since: number;
  // Since when the squad has been on this flag, whatever the kind.
  on: number;
}
export interface IntentBoard {
  // The main effort's flag, or -1 when the side only holds.
  main: number;
  mainSince: number;
  // The main effort's flag at its most won (control toward this side), and when.
  mainGain?: { best: number; at: number };
  missions: Record<number, Mission>;
  plannedAt: number;
  // The storm of the phase's last standing flag (src/ai/storm.ts).
  storm?: Storm;
  // The men forming up to go over together, and those who have (src/ai/wave.ts).
  waves?: Waves;
  // Men a player has taken with him, and the flag they fight for (src/ai/call.ts).
  called?: Called;
  // The lines a defence has taken, by flag (src/ai/stand.ts).
  stands?: Map<number, Stand>;
}
export const createBoard = (): IntentBoard => ({ main: -1, mainSince: 0, missions: {}, plannedAt: -1 });

const soldier = (g: AiWorld, id: number) => (g.players[id]?.id === id ? g.players[id] : g.players.find((p) => p.id === id));
const living = (g: AiWorld, s: AiSquad) =>
  s.members.map((id) => soldier(g, id)).filter((q): q is AiSoldier => !!q && q.hp > 0 && !q.downed);
function centre(g: AiWorld, s: AiSquad, alive: AiSoldier[]): Vec {
  if (!alive.length) return g.map.spawn[s.team];
  return { x: alive.reduce((n, q) => n + q.x, 0) / alive.length, z: alive.reduce((n, q) => n + q.z, 0) / alive.length };
}

// Plans for one side and sets its squads' flags. Returns false when the side
// has no picture or nothing to command, so the caller can fall back.
export function commandHive(g: AiWorld, team: Side, squads: AiSquad[]): boolean {
  const side = g.picture?.sides[team];
  if (!side || !squads.length) return false;
  const board = (side.board ??= createBoard());
  const known = g.ai.objectives(team);
  const flags = known
    .map((s, i) => ({ s, i }))
    .filter((f) => g.ai.objectiveOpen(f.i))
    .map((f) => {
      const foe = believedStrength(side, g.tick, f.s, commandRules.near);
      const owned = f.s.owner === team;
      return { ...f, foe, owned, threatened: owned && (f.s.contested || Math.abs(f.s.control) < 0.97 || foe >= 1) };
    });
  if (!flags.length) return false;
  // Nothing open to take: a pure defence. The side garrisons its flags evenly
  // and keeps each squad on its own (src/squads.ts commandTeam); moving
  // squads between threatened flags plan by plan left them out of position.
  // A flag the attack has stripped but not yet taken (nobody's) is still the
  // defence's to fight for: it is the one about to fall.
  const standing = (f: (typeof flags)[number]) => f.s.owner !== g.offensive!.attacker;
  const defending = !!g.offensive && g.offensive.attacker !== team && flags.length > 1 && flags.some(standing);
  // Not where the lanes advance apart: each lane given up opens the ground
  // behind it, so holding one flag stops only that lane. There the side holds
  // them all and goes for a flag it has just lost with what it can spare.
  const keeping = defending && !g.offensive!.lanes;
  if (!keeping && flags.every((f) => f.owned)) {
    board.missions = {};
    board.storm = undefined;
    board.main = -1;
    planStand(g, team, board, squads);
    return false;
  }
  const units = squads.map((s) => {
    const alive = living(g, s);
    return { s, alive, n: alive.length, at: centre(g, s, alive), taken: false };
  });
  for (const u of units) {
    u.s.reserve = false;
  }
  // A defence reads what the attack needs. An attack must take every open
  // flag, so it is beaten by holding one: the defender masses on a keep, the
  // flag farthest from the attacker's start line, and leaves an outpost on
  // each other flag it holds, so the attack's whole weight meets the
  // defence's whole weight where the defence chose to stand.
  if (keeping) {
    const held = flags.filter(standing);
    const from = g.map.spawn[g.offensive!.attacker];
    const missions: Record<number, Mission> = {};
    const post = (u: (typeof units)[number], flag: number, kind: MissionKind = "hold") => {
      const old = board.missions[u.s.id];
      missions[u.s.id] = {
        squad: u.s.id,
        kind,
        flag,
        since: old && old.kind === kind && old.flag === flag ? old.since : g.tick,
        on: old && old.flag === flag ? old.on : g.tick,
      };
      u.taken = true;
      u.s.objective = flag;
      u.s.assault = null;
    };
    // The squad already bound for a flag stays; otherwise the nearest.
    const nearestFree = (f: (typeof flags)[number]) =>
      units
        .filter((u) => !u.taken && u.n > 0)
        .sort(
          (a, b) =>
            dist(a.at, f.s) -
              (a.s.objective === f.i ? commandRules.keep : 0) -
              (dist(b.at, f.s) - (b.s.objective === f.i ? commandRules.keep : 0)) || a.s.id - b.s.id,
        );
    const fit = units.filter((u) => u.n > 0).length;
    const depth = (f: (typeof flags)[number]) => dist(f.s, from) + housesNear(g, f.s) * commandRules.houseWorth;
    const stand =
      held.find((f) => f.i === board.main) ?? held.reduce((a, b) => (depth(b) > depth(a) || (depth(b) === depth(a) && b.i < a.i) ? b : a));
    const spare = Math.max(0, fit - commandRules.keepSquads);
    for (const f of held.filter((f) => f !== stand).slice(0, spare)) {
      const u = nearestFree(f)[0];
      if (u) post(u, f.i);
    }
    if (stand.i !== board.main) board.mainSince = g.tick;
    board.main = stand.i;
    for (const u of units) if (!u.taken) post(u, stand.i);
    board.missions = missions;
    board.plannedAt = g.tick;
    planStand(g, team, board, squads);
    return true;
  }
  const missions: Record<number, Mission> = {};
  const give = (u: (typeof units)[number], kind: MissionKind, flag: number) => {
    const old = board.missions[u.s.id];
    missions[u.s.id] = {
      squad: u.s.id,
      kind,
      flag,
      since: old && old.kind === kind && old.flag === flag ? old.since : g.tick,
      on: old && old.flag === flag ? old.on : g.tick,
    };
    u.taken = true;
    u.s.objective = flag;
    u.s.reserve = kind === "reserve";
  };
  // Nearest free squads first; one already bound for this flag counts as nearer.
  const nearest = (to: Vec, flag: number) =>
    units
      .filter((u) => !u.taken && u.n > 0)
      .sort(
        (a, b) =>
          dist(a.at, to) -
            (a.s.objective === flag ? commandRules.keep : 0) -
            (dist(b.at, to) - (b.s.objective === flag ? commandRules.keep : 0)) || a.s.id - b.s.id,
      );
  const send = (flag: (typeof flags)[number], kind: MissionKind, soldiers: number, atLeast = 1, most = Infinity) => {
    let sent = 0,
      count = 0;
    for (const u of nearest(flag.s, flag.i)) {
      if (count >= most || (count >= atLeast && sent >= soldiers)) break;
      give(u, kind, flag.i);
      sent += u.n;
      count++;
    }
    return sent;
  };

  // 1. Hold what is threatened, the worst threatened first.
  for (const f of flags.filter((f) => f.threatened).sort((a, b) => b.foe - a.foe || a.i - b.i))
    send(f, "hold", Math.ceil(f.foe * commandRules.holdOdds));

  // 2. The main effort.
  const targets = flags.filter((f) => !f.owned);
  const free = () => units.filter((u) => !u.taken && u.n > 0);
  const freeStrength = free().reduce((n, u) => n + u.n, 0);
  const middle = free().reduce(
    (a, u) => ({ x: a.x + (u.at.x * u.n) / Math.max(1, freeStrength), z: a.z + (u.at.z * u.n) / Math.max(1, freeStrength) }),
    { x: 0, z: 0 },
  );
  // Lower is better: believed defenders, plus the approach in enemies' worth;
  // a flag nobody holds is easier than one that must be knocked down first.
  const cost = (f: (typeof flags)[number]) =>
    f.foe * commandRules.odds + dist(middle, f.s) / commandRules.metresPerEnemy + (f.s.owner ? 2 : 0);
  let main = targets.find((f) => f.i === board.main);
  if (targets.length && freeStrength > 0) {
    const best = targets.reduce((a, b) => (cost(b) < cost(a) || (cost(b) === cost(a) && b.i < a.i) ? b : a));
    let gaining = false;
    if (main && g.offensive?.attacker === team) {
      const toward = team === "blue" ? main.s.control : -main.s.control;
      const gain = board.mainGain;
      if (!gain || toward > gain.best + 0.05) board.mainGain = { best: toward, at: g.tick };
      gaining = g.tick - board.mainGain!.at < commandRules.gainTicks;
    }
    const committed = !!main && (g.tick - board.mainSince < commandRules.commitTicks || gaining);
    if (!main || (!committed && cost(best) + commandRules.switchMargin < cost(main))) main = best;
  } else main = undefined;
  if (main && main.i !== board.main) {
    board.mainSince = g.tick;
    board.mainGain = undefined;
  }
  board.main = main?.i ?? -1;
  const others = targets.filter((f) => f !== main).sort((a, b) => dist(middle, a.s) - dist(middle, b.s) || a.i - b.i);
  // 4 (decided before the rest is spent). A reserve, when there are squads to spare.
  let reserve: (typeof units)[number] | undefined;
  const ownedFlags = flags.filter((f) => f.owned);
  // An attack down to the phase's last standing flag storms it with every
  // squad it has (src/ai/storm.ts): no reserve is kept back then.
  const attacker = !!g.offensive && g.offensive.attacker === team;
  const keep = attacker && main && targets.length === 1 && (flags.length > 1 || g.offensive!.lanes) ? main : undefined;
  if (main && !keep && units.length >= 4 && ownedFlags.length && free().length >= 3) {
    const unseen = ownedFlags
      .filter((f) => f.s.seenAt !== undefined && g.tick - f.s.seenAt > commandRules.lookAgain)
      .sort((a, b) => a.s.seenAt! - b.s.seenAt! || a.i - b.i)[0];
    const post = unseen ?? ownedFlags.reduce((a, b) => (dist(b.s, main!.s) < dist(a.s, main!.s) ? b : a));
    // The squad nearest that flag and farthest from the fight.
    // The squad that was the reserve stays the reserve; otherwise the squad
    // nearest that flag, and not one in the middle of an attack.
    const fresh = (u: (typeof units)[number]) => {
      const old = board.missions[u.s.id];
      return !old || (old.kind !== "assault" && old.kind !== "fix") || g.tick - old.on >= commandRules.stickTicks;
    };
    const was = free().find((u) => board.missions[u.s.id]?.kind === "reserve");
    const pool = free().filter(fresh);
    reserve = was ?? (pool.length ? pool : free()).sort((a, b) => dist(a.at, post.s) - dist(b.at, post.s) || a.s.id - b.s.id)[0];
    give(reserve, "reserve", post.i);
  }
  if (main && others.length && others[0].s.seenAt !== undefined && units.length >= 3 && free().length >= 2) {
    const was = free().find((u) => {
      const old = board.missions[u.s.id];
      return old?.kind === "fix" && others.some((f) => f.i === old.flag) && g.tick - old.on < commandRules.stickTicks * 2;
    });
    if (was) give(was, "fix", board.missions[was.s.id].flag);
    else {
      const empty = [...others].sort((a, b) => a.foe - b.foe || dist(b.s, main!.s) - dist(a.s, main!.s) || a.i - b.i)[0];
      send(empty, "fix", 0, 1, 1);
    }
  }
  if (main) {
    const mass = Math.max(
      commandRules.minMass,
      Math.ceil(main.foe * commandRules.odds),
      Math.ceil((freeStrength - (reserve?.n ?? 0)) * commandRules.massShare),
    );
    // Squads lately sent against a flag that still stands stay on it: the
    // main effort's as its assault, the others' as the fixing party.
    let stuck = 0;
    for (const u of free()) {
      const old = board.missions[u.s.id];
      if (!old || (old.kind !== "assault" && old.kind !== "fix")) continue;
      // A squad whose flank party is still on its way round keeps the flag
      // for as long again: the walk round is the longer one.
      const round = flankUnderWay(g, u.s, old.flag);
      if (g.tick - old.on >= commandRules.stickTicks * (round ? 2 : 1)) continue;
      const flag = targets.find((f) => f.i === old.flag);
      if (!flag) continue;
      give(u, flag === main ? "assault" : "fix", flag.i);
      if (flag === main) stuck += u.n;
    }
    // 3. One squad to pin each other target, while the main effort keeps its mass.
    const pinning = Math.max(0, Math.min(others.length, free().length - Math.max(1, Math.ceil(mass / 5))));
    // The main effort never takes the squads kept to pin: a small squad
    // nearest the flag must not draw a third squad in behind it.
    if (stuck < mass) send(main, "assault", mass - stuck, stuck ? 0 : 1, Math.max(1, free().length - pinning));
    for (const f of others.slice(0, Math.min(pinning, free().length))) send(f, "fix", 0);
    // Whatever is still free joins the main effort, unless the others lie
    // too far to be reached from it in turn (the attack must take every open
    // flag): then the rest go at those, each squad to the nearest, so the
    // whole front is pressed at once.
    const attacking = !!g.offensive && g.offensive.attacker === team;
    const far = others.filter((f) => dist(f.s, main!.s) > commandRules.broadFront);
    const broad = attacking && far.length > 0;
    for (const u of free()) {
      if (!broad) {
        give(u, "assault", main.i);
        continue;
      }
      const to = far.reduce((a, b) => (dist(u.at, b.s) < dist(u.at, a.s) || (dist(u.at, b.s) === dist(u.at, a.s) && b.i < a.i) ? b : a));
      give(u, "fix", to.i);
    }
  } else {
    // Nothing to attack: stand on its own flags nearest the enemy.
    const posts = [...ownedFlags].sort((a, b) => b.foe - a.foe || a.i - b.i);
    free().forEach((u, k) => {
      if (posts.length) give(u, "hold", posts[k % posts.length].i);
    });
  }
  // The massed assault waits short of an enemy-held flag until enough have
  // gathered (src/squads.ts formUp).
  for (const u of units) {
    const m = missions[u.s.id];
    const massed = m?.kind === "assault" && !!known[m.flag].owner && known[m.flag].owner !== team;
    if (massed) u.s.assault ??= g.tick;
    else u.s.assault = null;
  }
  planStorm(g, team, board, keep?.i ?? -1, keep?.foe ?? 0, units, missions);
  // Each squad's leader turns its mission into a drill (src/ai/section.ts).
  for (const u of units) if (u.n) leadSection(g, u.s, missions[u.s.id], u.at);
  if (attacker || g.orders) planWave(g, team, board, main?.i ?? -1, squads);
  else if (g.offensive) planStand(g, team, board, squads);
  board.missions = missions;
  board.plannedAt = g.tick;
  return true;
}
