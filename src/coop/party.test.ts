import { describe, expect, it } from "vitest";
import { playerSquad } from "../player-squads";
import { partyHoldMs, PartySeats } from "./party";
import { newPartyId, readParty } from "./party-id";
import { battleSetup, seatSide } from "./protocol";

const setup = battleSetup("railhead"),
  side = (seat: number) => seatSide(setup, seat);
function battle(size: number) {
  const seats = Array.from({ length: size }, (_, i) => i),
    taken = new Set<number>(),
    places = new PartySeats();
  return {
    taken,
    waiting: (now = 0) => places.waiting((s) => taken.has(s), now),
    join(party?: { id: string; size: number }, now = 0) {
      const seat = places.seat(setup, seats, (s) => taken.has(s), party, now);
      if (seat !== undefined) taken.add(seat);
      return seat;
    },
  };
}
const four = { id: "aaaaaaaaaaaa", size: 4 };

describe("a squad in a public battle", () => {
  it("sits together on one side while strangers come in between them", () => {
    const b = battle(32);
    const friends: number[] = [];
    b.join();
    for (let i = 0; i < 4; i++) {
      friends.push(b.join(four)!);
      b.join();
    }
    expect(new Set(friends.map(side)).size).toBe(1);
    expect(new Set(friends.map(playerSquad)).size).toBe(1);
    // The strangers evened out the sides.
    const blue = [...b.taken].filter((s) => side(s) === "blue").length;
    expect(Math.abs(blue - (b.taken.size - blue))).toBeLessThanOrEqual(1);
  });
  it("goes to a squad with room for all of them", () => {
    const b = battle(32);
    b.join();
    b.join();
    expect(playerSquad(b.join(four)!)).toBe(1);
  });
  it("keeps places for friends still loading, but not for ever", () => {
    const b = battle(12);
    b.join(four);
    expect(b.waiting()).toHaveLength(3);
    for (let i = 0; i < 8; i++) expect(b.join()).toBeDefined();
    expect(b.join()).toBeUndefined();
    expect(b.join(undefined, partyHoldMs + 1)).toBeDefined();
    // Late, the last friends still take what is free on their side.
    expect(b.join(four, partyHoldMs + 2)).toBeDefined();
  });
  it("seats one friend more than the party said, and splits it only when there is no other way", () => {
    const b = battle(32),
      pair = { id: "bbbbbbbbbbbb", size: 2 };
    const [first, second, late] = [b.join(pair)!, b.join(pair)!, b.join(pair)!];
    expect([side(second), side(late)]).toEqual([side(first), side(first)]);
    expect(playerSquad(late)).toBe(playerSquad(first));
    const full = battle(4);
    const seats = [0, 1, 2, 3].map(() => full.join(four)!);
    expect(new Set(seats).size).toBe(4);
    expect(full.join(four)).toBeUndefined();
  });
});

it("reads a party only as the room gave it out", () => {
  expect(readParty({ id: newPartyId(), size: 3 })).toMatchObject({ size: 3 });
  for (const bad of [undefined, null, "x", { id: "short", size: 2 }, { id: "aaaaaaaaaaaa", size: 5 }, { id: "aaaaaaaaaaaa", size: 0 }])
    expect(readParty(bad)).toBeUndefined();
});
