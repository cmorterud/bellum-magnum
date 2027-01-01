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

// Until 2027-01-01 the room read the seats it held after it had looked who was
// there. The battle could begin meanwhile, or another player take the same seat.
// Friends whose server is only now up arrive in the same moment: in two of 20 timed
// battles on 30 December one of two players got a seat and never heard more.
const squadRoom = () => {
  const lobby = { claimRun: async () => "ok", renewRun: async () => {}, endRun: async () => {}, report: async () => {} };
  return testRoom("sq-efghjkmnpqrs", { SQUAD_LOBBY: { getByName: () => lobby } });
};

it("lets in a player whose held seats are still being read as the battle begins", async () => {
  const setup = coopSetup("railhead", true, false);
  const room = await squadRoom();
  try {
    const first = await room.join(setup);
    const { storage } = (room.inner as unknown as { ctx: { storage: { get(key: string): Promise<unknown> } } }).ctx,
      read = storage.get;
    let asked = () => {},
      answer = () => {};
    const reading = new Promise<void>((done) => (asked = done)),
      held = new Promise<void>((done) => (answer = done));
    storage.get = async (key) => {
      if (key === "held") {
        asked();
        await held;
      }
      return read(key);
    };
    const joining = room.join(setup);
    await reading;
    await room.send(first.socket, { type: "start" });
    expect(room.inner.room).toBeDefined();
    answer();
    const late = await joining;
    expect(late.error).toBeUndefined();
    await vi.waitFor(() => expect(late.socket.last("state")).toBeDefined(), 5_000);
    expect(room.inner.room!.game.humanPlayerIds).toContain(late.seat);
    expect(late.seat).not.toBe(first.seat);
  } finally {
    room.stop();
  }
}, 60_000);

it("gives friends who arrive in the same moment a seat each, and the battle to all", async () => {
  const setup = coopSetup("railhead", true, false);
  const room = await squadRoom();
  try {
    const friends = await Promise.all([room.join(setup), room.join(setup), room.join(setup)]);
    expect(new Set(friends.map(({ seat }) => seat)).size).toBe(3);
    await room.send(friends[2].socket, { type: "start" });
    for (const { socket, seat } of friends) {
      await vi.waitFor(() => expect(socket.last("state")).toBeDefined(), 5_000);
      expect(room.inner.room!.game.humanPlayerIds).toContain(seat);
    }
  } finally {
    room.stop();
  }
}, 60_000);

// Found by timing battles on 2027-01-01: a server slow to start loses a page's first
// connection, which was seated all the same. Its seat went to the page's second one, and the
// battle then began for the connection that was gone.
for (const [what, name, setup] of [
  ["a squad", "sq-efghjkmnpqrs", coopSetup("railhead", true, false)],
  ["a public battle", "pb-efghjkmnpqrs", battleSetup("railhead")],
] as const)
  for (const back of ["as a newcomer", "with his token", "before the room hears the first is gone"])
    it(`lets in a player of ${what} whose first connection is lost while the battle is being built, back ${back}`, async () => {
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
        const joining = room.join(setup);
        const starting = setup.public ? joining : joining.then(({ socket }) => room.send(socket, { type: "start" }));
        await vi.waitFor(() => expect((room.inner as unknown as { starting: boolean }).starting).toBe(true), 20_000);
        const lost = room.sockets[0],
          token = lost.last("waiting")!.token,
          late = back.startsWith("before");
        if (!late) await room.drop(lost);
        const second = await room.join(setup, back === "as a newcomer" ? {} : { resume: token });
        if (late) await room.drop(lost);
        expect(second.error).toBeUndefined();
        allow("ok");
        await starting;
        await vi.waitFor(() => expect(second.socket.last("state")).toBeDefined(), 5_000);
        expect(room.inner.room!.game.humanPlayerIds).toEqual([second.seat]);
      } finally {
        room.stop();
      }
    }, 60_000);
