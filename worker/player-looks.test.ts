import { expect, it, vi } from "vitest";
import { coopSetup } from "../src/coop/protocol";
import { testRoom } from "./test-room";

vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));
const setup = coopSetup("railhead", true, false);
const look = (rank: number) => ({ name: 30 + rank, rank, worn: 1, ribbons: 0 });

it("tells the squad each player's rank and kit, in the lobby, in battle and once he has gone", async () => {
  const room = await testRoom("sq-cdefghjkmnpq", { COOP_TEST_IDLE_SECONDS: "900" });
  try {
    const [a, b] = [await room.join(setup, { look: look(3) }), await room.join(setup, { look: { rank: "Field Marshal" } })];
    expect(a.socket.last("squad")!.looks.slice(0, 2)).toEqual([look(3), null]);
    // Promoted, or another name picked, before he pressed Ready.
    await room.send(b.socket, { type: "ready", kit: "rifleman", look: look(5) });
    expect(a.socket.last("squad")!.looks[1]).toEqual(look(5));
    await room.send(a.socket, { type: "ready", kit: "rifleman" });
    expect(a.socket.last("state")!.state.looks?.slice(0, 2)).toEqual([look(3), look(5)]);
    // One who comes in mid-round is known at once.
    const c = await room.join(setup, { look: look(1) });
    const battle = room.inner.room!;
    expect(battle.snapshot().looks?.[c.seat!]).toEqual(look(1));
    battle.leave(c.seat!);
    expect(battle.snapshot().looks?.[c.seat!]).toBeNull();
  } finally {
    room.stop();
  }
}, 60_000);
