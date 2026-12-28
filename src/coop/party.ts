// A squad that goes into a public battle together (its leader's button in the
// lobby). The battle's room keeps them side by side: the first to arrive
// reserves places for the rest on one side and in one squad of four
// (src/player-squads.ts), since the pages load at their own speed. The squad's
// own room name is never told to the battle: a party goes by a passing id.
import { playerSquad } from "../player-squads";
import type { Party } from "./party-id";
import { seatSide, type CoopSetup, type Seat } from "./protocol";

/** How long an empty place waits for a friend whose page is still loading. */
export const partyHoldMs = 90_000;

type Group = { team: string; squad: number; free: Seat[] };
type Kept = { team: string; squad: number; seats: Set<Seat>; until: number };

/** Who sits where in a public battle. */
export class PartySeats {
  private parties = new Map<string, Kept>();

  /** Places kept for friends still on their way. */
  waiting(taken: (seat: Seat) => boolean, now: number): Seat[] {
    return [...this.parties.values()].flatMap((p) => (p.until > now ? [...p.seats].filter((seat) => !taken(seat)) : []));
  }

  /**
   * The seat for one more player, or undefined when the battle is full.
   * seats: every seat of the battlefield, which alternate between the sides.
   */
  seat(
    setup: Pick<CoopSetup, "side" | "versus">,
    seats: readonly Seat[],
    taken: (seat: Seat) => boolean,
    party: Party | undefined,
    now: number,
  ) {
    const waiting = new Set(this.waiting(taken, now)),
      side = (seat: Seat) => seatSide(setup, seat),
      open = seats.filter((seat) => !taken(seat) && !waiting.has(seat)),
      count = (team: string) => seats.filter((seat) => (taken(seat) || waiting.has(seat)) && side(seat) === team).length,
      blueFirst = count("blue") <= count("red"),
      short = blueFirst ? "blue" : "red";
    const alone = () => open.find((seat) => side(seat) === short) ?? open[0];
    if (!party) return alone();
    const kept = this.parties.get(party.id);
    if (kept) {
      const own = [...kept.seats].find((seat) => !taken(seat) && seats.includes(seat));
      // More friends than places were kept for: near them, or at least on their side.
      return (
        own ??
        open.find((seat) => side(seat) === kept.team && playerSquad(seat) === kept.squad) ??
        open.find((seat) => side(seat) === kept.team) ??
        alone()
      );
    }
    const groups: Group[] = [];
    for (const seat of open) {
      const team = side(seat),
        squad = playerSquad(seat),
        group = groups.find((g) => g.team === team && g.squad === squad);
      if (group) group.free.push(seat);
      else groups.push({ team, squad, free: [seat] });
    }
    // Room for all of them first, then the side with fewer players.
    const room = (g: Group) => Math.min(g.free.length, party.size);
    const best = groups.sort((a, b) => room(b) - room(a) || Number(b.team === short) - Number(a.team === short) || a.squad - b.squad)[0];
    if (!best) return undefined;
    const places = best.free.slice(0, party.size);
    this.parties.set(party.id, { team: best.team, squad: best.squad, seats: new Set(places), until: now + partyHoldMs });
    return places[0];
  }
}
