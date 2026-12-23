import type { Sector, Team } from "./sim-types";

// Lanes: an attack and defend plan whose fronts advance apart
// (OffensivePlan.lanes). Each lane is a file of flags from the attacker's side
// to the defender's rear. Only a lane's front flag can be taken; when it falls
// the next one in that lane opens at once, whatever the other lanes are doing,
// so an attack that breaks through in one place can turn on its neighbours.
// Every flag must still fall for the attack to win.
//
// A flag that has just fallen stays open for a while: the defence may win it
// back (its counterattack), and only then does it lock. Cody, 2026-12-23:
// Spring Offensive and Nimy were "two waves shooting at each other" while a
// whole line of flags had to fall before anybody moved on.

export const laneRules = {
  // How long a fallen flag can be won back.
  counterattackTicks: 60 * 30,
  // Half the width of ground a lane's soldiers come back on, metres.
  spawnHalf: 18,
  // A lane's spawn with an enemy this close is too hot to use.
  spawnClear: 18,
};

export interface Lane {
  name: string;
  // Sector indices, the first to fall first.
  flags: number[];
  // How many have fallen; flags.length once the lane is through.
  at: number;
  // The most that have ever fallen: a flag pays its time and men once.
  best: number;
  // Until when the last flag to fall can be won back.
  openUntil?: number;
}

type Flags = readonly Pick<Sector, "id">[];
export const createLanes = (lanes: { name: string; flags: string[] }[], sectors: Flags): Lane[] =>
  lanes.map((l) => ({ name: l.name, flags: l.flags.map((id) => sectors.findIndex((s) => s.id === id)), at: 0, best: 0 }));

export const laneOf = (lanes: readonly Lane[], flag: number) => lanes.findIndex((l) => l.flags.includes(flag));
// The flag a lane has just lost, while it can still be won back.
export const lostFlag = (l: Lane) => (l.openUntil === undefined ? undefined : l.flags[l.at - 1]);
export const laneOpen = (lanes: readonly Lane[], flag: number) => lanes.some((l) => l.flags[l.at] === flag || lostFlag(l) === flag);
export const laneTaken = (lanes: readonly Lane[], flag: number) =>
  lanes.some((l) => l.flags.indexOf(flag) >= 0 && l.flags.indexOf(flag) < l.at);
export const lanesThrough = (lanes: readonly Lane[]) => lanes.every((l) => l.at >= l.flags.length);
export const flagsFallen = (lanes: readonly Lane[]) => lanes.reduce((n, l) => n + l.at, 0);
// How deep the attack is in its slowest lane.
export const lanesDepth = (lanes: readonly Lane[]) => Math.min(...lanes.filter((l) => l.at < l.flags.length).map((l) => l.at));
// Which step of the plan a lane's spawns belong to. Neither side's moves until
// the fallen flag locks.
export const laneStep = (l: Lane) => Math.min(l.at, l.flags.length - 1) - (l.openUntil === undefined || l.at >= l.flags.length ? 0 : 1);

export interface LaneChange {
  lane: number;
  flag: number;
  kind: "fell" | "retaken" | "locked";
  // The first time this flag falls.
  first?: boolean;
}

function settle(s: Sector, team: Team) {
  s.owner = team;
  s.control = team === "blue" ? 1 : -1;
  s.contested = false;
}

// Runs once a tick after flag capture and moves each lane on or back.
export function advanceLanes(lanes: Lane[], sectors: Sector[], attacker: Team, tick: number): LaneChange[] {
  const defender: Team = attacker === "blue" ? "red" : "blue";
  const changes: LaneChange[] = [];
  lanes.forEach((l, lane) => {
    const lost = lostFlag(l);
    if (lost !== undefined && sectors[lost].owner === defender) {
      // Won back: the flag behind it closes again, whole.
      if (l.at < l.flags.length) settle(sectors[l.flags[l.at]], defender);
      l.at--;
      l.openUntil = undefined;
      changes.push({ lane, flag: lost, kind: "retaken" });
      return;
    }
    const front = l.flags[l.at],
      falls = front !== undefined && sectors[front].owner === attacker;
    // It locks when its time is up, though not from under a fight for it, or
    // when the attack takes the next one.
    if (lost !== undefined && (falls || (tick >= l.openUntil! && sectors[lost].owner === attacker && !sectors[lost].contested))) {
      settle(sectors[lost], attacker);
      l.openUntil = undefined;
      changes.push({ lane, flag: lost, kind: "locked" });
    }
    if (!falls) return;
    l.at++;
    const first = l.at > l.best;
    l.best = Math.max(l.best, l.at);
    // A lane's last flag has nothing behind it to counterattack from.
    if (l.at < l.flags.length) l.openUntil = tick + laneRules.counterattackTicks;
    else settle(sectors[front], attacker);
    changes.push({ lane, flag: front, kind: "fell", first });
  });
  return changes;
}
