import { expect, it, vi } from "vitest";
import { playerSquad } from "../src/player-squads";
import { battleSetup, coopSetup, seatSide } from "../src/coop/protocol";
import { testRoom } from "./test-room";

// A squad's leader takes everyone into a public battle (worker/go-online.ts),
// where they sit together (src/coop/party.ts).
vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));

it("sends the whole squad to one battle when its leader asks, and nobody else can", async () => {
  const asked: number[] = [];
  const lobby = {
    match: async (_now: number, _avoid: string[], players: number) => {
      asked.push(players);
      return { room: "pb-abcdefghjkmn", map: "verdun" };
    },
    report: async () => {},
    claimRun: async () => "ok",
    renewRun: async () => {},
    endRun: async () => {},
  };
  const setup = coopSetup("railhead", true, false);
  const room = await testRoom("sq-efghjkmnpqrs", { SQUAD_LOBBY: { getByName: () => lobby } });
  try {
    const [a, b] = [await room.join(setup), await room.join(setup)];
    await room.send(b.socket, { type: "online" });
    expect(asked).toEqual([]);
    await room.send(a.socket, { type: "online" });
    expect(asked).toEqual([2]);
    const sent = [a, b].map(({ socket }) => socket.last("online"));
    expect(sent[0]).toMatchObject({ room: "pb-abcdefghjkmn", map: "verdun", party: { size: 2 } });
    expect(sent[1]).toEqual(sent[0]);
    // The battle never hears the squad's own name.
    expect(JSON.stringify(sent[0])).not.toContain("sq-");
  } finally {
    room.stop();
  }
}, 60_000);

it("seats a squad together in the battle", async () => {
  const room = await testRoom("pb-efghjkmnpqrs");
  const setup = battleSetup("railhead"),
    party = { id: "abcdef012345", size: 3 };
  try {
    const seats: number[] = [];
    await room.join(setup);
    for (let i = 0; i < 3; i++) {
      seats.push((await room.join(setup, { party })).seat!);
      await room.join(setup);
    }
    expect(new Set(seats.map((seat) => seatSide(setup, seat))).size).toBe(1);
    expect(new Set(seats.map(playerSquad)).size).toBe(1);
  } finally {
    room.stop();
  }
}, 60_000);
