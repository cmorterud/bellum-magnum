// The vote on where to fight next, between rounds. A public battle offers the
// next few battlefields of its rotation for a quarter of a minute. A squad may
// vote as long as its lobby is open, on playing here again or on somewhere
// new; it is decided once everybody here has voted, and the leader, whose vote
// also breaks a tie, can still pick anything himself. The room counts
// (worker/coop.ts); pages only see the numbers.
import { mapTraits } from "../map-traits";
import { seatsEverybody } from "./battle-seats";
import { battleRotation, battleSetup, coopMapIds, coopSetup, type BallotView, type CoopSetup, type Seat } from "./protocol";

export const ballotRules = {
  /** Battlefields a public battle offers, and new ones a squad is offered. */
  choices: 3,
  /** A public battle's vote: no longer than this, and no shorter, so that the scores can be read. */
  publicMs: 15_000,
  leastMs: 8_000,
  /**
   * A battle that has been on this many battlefields (well over an hour) goes
   * round them again. Each one leaves 5 to 15 MB behind, and all eight with a
   * long fight on top would pass the 128 MB a Worker may use.
   */
  mostMaps: 5,
};

const after = <T>(list: readonly T[], at: number, count: number) =>
  Array.from({ length: Math.min(count, list.length) }, (_, i) => list[(at + 1 + i) % list.length]);

/** The next battlefields on the rotation with room for the players here, the first of them where the battle goes without a vote. */
export function battleChoices(
  last: Pick<CoopSetup, "map" | "side">,
  seated: readonly Seat[] = [],
  fought: ReadonlySet<string> = new Set(),
): CoopSetup[] {
  return after(battleRotation, battleRotation.indexOf(last.map), battleRotation.length - 1)
    .filter((map) => seatsEverybody(map, seated) && (fought.size < ballotRules.mostMaps || fought.has(map)))
    .slice(0, ballotRules.choices)
    .map((map) => battleSetup(map, last.side));
}

const missionMaps = coopMapIds.filter((id) => mapTraits({ id }).mission);
/** What a squad votes on: this again, then others of its kind (missions after a mission). */
export function squadChoices(last: CoopSetup): CoopSetup[] {
  const mission = last.mode === "mission",
    all = (mission ? missionMaps : battleRotation).filter((map) => map !== last.map);
  // Carries on round the list from this battlefield, so each evening goes through them all.
  const order = mission ? missionMaps : battleRotation,
    at = order.indexOf(last.map),
    turn = (map: (typeof order)[number]) => (order.indexOf(map) - at + order.length) % order.length;
  return [
    last,
    ...all
      .sort((a, b) => turn(a) - turn(b))
      .slice(0, ballotRules.choices)
      .map((map) =>
        coopSetup(map, last.tanks, last.rain, last.side, last.difficulty, mission ? "mission" : "map", last.versus, last.presetWalls),
      ),
  ];
}

export class Ballot {
  private votes = new Map<number, number>();
  constructor(
    readonly choices: readonly CoopSetup[],
    private readonly openedAt: number,
    /** A public battle's closes by itself. */
    private readonly timed: boolean,
  ) {}
  cast(seat: number, choice: number) {
    if (!this.choices[choice]) return false;
    this.votes.set(seat, choice);
    return true;
  }
  /** When a timed vote has to be looked at again; undefined for a squad's. */
  closesAt(here: readonly number[]) {
    if (!this.timed) return undefined;
    return this.openedAt + (this.everyone(here) ? ballotRules.leastMs : ballotRules.publicMs);
  }
  private everyone(here: readonly number[]) {
    return here.length > 0 && here.every((seat) => this.votes.has(seat));
  }
  /** A squad of one has nothing to vote on. */
  open(here: readonly number[]) {
    return this.timed || here.length > 1;
  }
  /**
   * The choice made, or undefined while the vote goes on. here: the seats
   * whose players are here, the leader's first. fits: whether a public battle
   * can still go there, since players come in while it votes.
   */
  decided(here: readonly number[], now: number, fits: (choice: CoopSetup) => boolean = () => true): CoopSetup | undefined {
    const closes = this.closesAt(here);
    if (!this.open(here) || (closes === undefined ? !this.everyone(here) : now < closes)) return undefined;
    const counts = this.counts(here).map((votes, i) => (fits(this.choices[i]) ? votes : -1)),
      most = Math.max(...counts),
      lead = this.votes.get(here[0]);
    // A tie: a squad's leader breaks it; in public it goes to the next on the rotation.
    if (!this.timed && lead !== undefined && counts[lead] === most) return this.choices[lead];
    return this.choices[counts.indexOf(most)];
  }
  private counts(here: readonly number[]) {
    const counts = this.choices.map(() => 0);
    for (const seat of here) {
      const choice = this.votes.get(seat);
      if (choice !== undefined) counts[choice]++;
    }
    return counts;
  }
  view(seat: number, here: readonly number[], now: number): BallotView {
    const closes = this.closesAt(here);
    return {
      choices: this.choices.map(({ map, mode }) => ({ map, mode })),
      votes: this.counts(here),
      mine: this.votes.get(seat) ?? null,
      ...(closes === undefined ? {} : { left: Math.max(0, closes - now) }),
    };
  }
  /** A place emptied: whoever takes it hasn't voted. */
  forget(seat: number) {
    this.votes.delete(seat);
  }
}
