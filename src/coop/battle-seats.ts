// Places in a public battle as it moves between battlefields of different
// sizes: a full one holds 32, but Sawmill Valley seats 16 and Railhead 12. The
// vote offers only battlefields with room for everybody here, and a player
// whose place the next one doesn't have gets another on his own side.
import { mapCard } from "../maps/cards";
import { battleSetup, coopMaxTeamSize, roomSeats, seatSide, type CoopMapId, type CoopSetup, type Seat } from "./protocol";

/** How many players a public battle on this battlefield seats, from its card: nothing is loaded. */
export const battleSeatCount = (map: CoopMapId) => roomSeats(battleSetup(map), Math.min(coopMaxTeamSize, mapCard(map)!.size));

/** Whether a battlefield has places for these players, each on the side he is on. Seats alternate between the sides. */
export function seatsEverybody(map: CoopMapId, seated: readonly Seat[]) {
  const aSide = battleSeatCount(map) / 2,
    odd = seated.filter((seat) => seat % 2 === 1).length;
  return odd <= aSide && seated.length - odd <= aSide;
}

/**
 * Where each player sits on a battlefield with this many seats: where he was
 * if it has that place, else the first free one on his side. Only those who
 * move are listed.
 */
export function newSeats(setup: Pick<CoopSetup, "side" | "versus">, seats: number, seated: readonly Seat[]): Map<Seat, Seat> {
  const taken = new Set(seated.filter((seat) => seat < seats)),
    moves = new Map<Seat, Seat>();
  for (const seat of seated) {
    if (seat < seats) continue;
    for (let to = 0; to < seats; to++)
      if (!taken.has(to) && seatSide(setup, to) === seatSide(setup, seat)) {
        taken.add(to);
        moves.set(seat, to);
        break;
      }
  }
  return moves;
}
