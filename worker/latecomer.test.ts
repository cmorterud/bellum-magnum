import { expect, it, vi } from "vitest";
import { battleSetup, coopSetup } from "../src/coop/protocol";
import { testRoom } from "./test-room";

// Until 2026-12-29 whoever joined while the battle was being built got a seat
// and then never heard from the room again.
vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));

for (const [what, name, setup] of [
  ["a squad", "sq-efghjkmnpqrs", coopSetup("railhead", true, false)],
  ["a public battle", "pb-efghjkmnpqrs", battleSetup("railhead")],
] as const)
  it(`lets in a player who joins ${what} while its battle is being built`, async () => {
    let allow = (_verdict: string) => {};
    const claimed = new Promise<string>((done) => (allow = done));
    const lobby = {
      claimRun: () => claimed,
      renewRun: async () => {},
      endRun: async () => {},
      report: async () => {},
      reportBattle: async () => {},
    };
    const room = await testRoom(name, { SQUAD_LOBBY: { getByName: () => lobby } });
    try {
      const first = room.join(setup);
      // A public battle starts with its first player; a squad when somebody says so.
      const starting = setup.public ? first : first.then(({ socket }) => room.send(socket, { type: "start" }));
      if (!setup.public) await first;
      await vi.waitFor(() => expect((room.inner as unknown as { starting: boolean }).starting).toBe(true), 20_000);
      const late = await room.join(setup);
      expect(late.error).toBeUndefined();
      expect(room.inner.room).toBeUndefined();
      allow("ok");
      await starting;
      await vi.waitFor(() => expect(late.socket.last("state")).toBeDefined(), 5_000);
      expect(room.inner.room!.game.humanPlayerIds).toContain(late.seat);
      expect((await first).seat).not.toBe(late.seat);
      // Nor is anyone thrown out for pressing Start as it begins.
      await room.send(late.socket, { type: "start" });
      expect(late.socket.closed).toBeUndefined();
    } finally {
      room.stop();
    }
  }, 60_000);
