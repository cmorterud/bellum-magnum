import { expect, it, vi } from "vitest";
import { battleSeatCount, newSeats, seatsEverybody } from "../src/coop/battle-seats";
import { ballotRules, battleChoices } from "../src/coop/ballot";
import { battleRotation, battleSetup, seatSide } from "../src/coop/protocol";
import { testRoom } from "./test-room";

// Public battles going from a large battlefield to a small one (Railhead seats 12).
vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));

const seats = (count: number) => Array.from({ length: count }, (_, i) => i);

it("offers a battle only battlefields with a place for everybody in it, on his side", () => {
  expect(battleSeatCount("spring-offensive")).toBe(32);
  expect(battleSeatCount("railhead")).toBe(12);
  expect(seatsEverybody("railhead", seats(12))).toBe(true);
  expect(seatsEverybody("railhead", seats(13))).toBe(false);
  // Seven on one side are one too many, however few are on the other.
  expect(seatsEverybody("railhead", [0, 2, 4, 6, 8, 10, 12])).toBe(false);
  for (const map of battleRotation) {
    const choices = battleChoices(battleSetup(map), seats(32));
    expect(choices).toHaveLength(ballotRules.choices);
    for (const choice of choices) {
      expect(battleSeatCount(choice.map)).toBe(32);
      expect(choice.map).not.toBe(map);
    }
  }
  // A handful of players still see the small ones.
  expect(battleChoices(battleSetup("st-eloi"), seats(4)).map((c) => c.map)).toContain("railhead");
});

it("moves only those whose seat is gone, each to a free one on his side", () => {
  const setup = battleSetup("railhead");
  const moves = newSeats(setup, 12, [0, 1, 3, 12, 17, 30]);
  expect([...moves]).toEqual([
    [12, 2],
    [17, 5],
    [30, 4],
  ]);
  for (const [from, to] of moves) expect(seatSide(setup, to)).toBe(seatSide(setup, from));
});

it("takes players in high seats along to a small battlefield and starts it", async () => {
  const room = await testRoom("pb-abcdefghjkmp");
  try {
    const setup = battleSetup("st-eloi");
    const joined = [];
    for (let i = 0; i < 14; i++) joined.push(await room.join(setup));
    // Only the last two stay, in seats Railhead doesn't have.
    for (const { socket } of joined.slice(0, 12)) await room.send(socket, { type: "leave" });
    const [a, b] = joined.slice(12);
    expect([a.seat, b.seat]).toEqual([12, 13]);
    const last = room.inner.room!;
    last.game.phase = "ended";
    room.inner.roundEnded(last);
    const choice = a.socket.last("rematch")!.ballot!.choices.findIndex((c) => c.map === "railhead");
    expect(choice).toBeGreaterThanOrEqual(0);
    for (const { socket } of [a, b]) await room.send(socket, { type: "ballot", round: 1, choice });
    // Both have voted, so it closes early.
    room.inner.tryRematch(Date.now() + ballotRules.leastMs);
    const next = battleSetup("railhead");
    // Each page goes to build Railhead and comes back to his place.
    const back = [];
    for (const { socket, token } of [a, b]) {
      await room.drop(socket);
      back.push(await room.join(next, { resume: token }));
    }
    expect(back.map((p) => p.error)).toEqual([undefined, undefined]);
    expect(back.map((p) => p.seat)).toEqual([0, 1]);
    for (const { socket } of back) await room.send(socket, { type: "rematch", round: 1, kit: "rifleman" });
    await vi.waitFor(() => expect(room.inner.room).not.toBe(last));
    expect(room.inner.room!.setup.map).toBe("railhead");
    expect(room.inner.room!.game.humanPlayerIds.sort()).toEqual([0, 1]);
    expect(room.inner.timer).toBeTruthy();
  } finally {
    room.stop();
  }
}, 60_000);
