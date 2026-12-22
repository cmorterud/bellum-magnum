import { expect, it, vi } from "vitest";

// The co-op Worker's room object, outside Cloudflare: a stand-in Durable
// Object base and sockets whose send buffer the test sets.
vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));

type FakeSocket = { readyState: number; bufferedAmount: number; sent: string[]; send(text: string): void; close(): void; closed?: boolean };
const socket = (): FakeSocket => ({
  readyState: WebSocket.OPEN,
  bufferedAmount: 0,
  sent: [],
  send(text) {
    this.sent.push(text);
  },
  close() {
    this.closed = true;
  },
});

it.each([1, 0.5] as const)(
  "skips a backed-up player's stale snapshots, then resumes with every copy and the events missed (step %s)",
  async (stepTicks) => {
    const { FortVauxRoom } = await import("./coop");
    const { CoopRoom } = await import("../src/coop/room");
    const { loadCoopMap } = await import("../src/coop/maps");
    const { coopSetup, ReceivedCopies } = await import("../src/coop/protocol");
    const { InputRate } = await import("../src/net/input-rate");
    const setup = coopSetup("fort-vaux", true, false);
    const room = new CoopRoom(["rifleman", "rifleman"], 480, setup, await loadCoopMap(setup.map), 0, stepTicks);
    const host = socket(),
      guest = socket();
    const ctx = { id: { toString: () => "test" }, getWebSockets: () => [], storage: {} };
    const object = new FortVauxRoom(ctx as never, {} as never) as unknown as Record<string, unknown> & { publish(room: unknown): void };
    const claim = (seat: number) => ({ seat, kit: "rifleman", lobbyUntil: 0, token: `t${seat}`, setup });
    Object.assign(object, {
      room,
      round: 1,
      sessions: [host, guest].map((s, seat) => ({ claim: claim(seat), rate: new InputRate(0), socket: s })),
    });
    const tick = () => {
      room.step(0);
      object.publish(room);
    };

    const guestCopies = new ReceivedCopies();
    const read = (text: string) => {
      const message = JSON.parse(text);
      return { message, state: guestCopies.read(message.state, message.copies) };
    };
    tick();
    expect(read(guest.sent[0]).state).toBeTruthy();

    // The guest's link backs up: no snapshots queue behind it, but events made meanwhile are kept.
    guest.bufferedAmount = 200 * 1024;
    const before = guest.sent.length,
      events: number[] = [];
    for (let i = 0; i < 90 / stepTicks; i++) {
      tick();
      events.push(...JSON.parse(host.sent.at(-1)!).events.map((e: { id: number }) => e.id));
    }
    expect(events.length).toBeGreaterThan(0);
    expect(guest.sent.length).toBe(before);
    expect(host.sent.length).toBe(1 + 90 / stepTicks);
    // Counted by whole snapshots.
    expect((object.totals as { skipped: number }).skipped).toBe(90);

    // Drained: the next snapshot carries every copy (cards changed meanwhile) and every missed event.
    if (!Number.isInteger(room.game.tick)) tick();
    guest.bufferedAmount = 0;
    if (stepTicks < 1) {
      // Every copy comes with a whole tick's snapshot, so between two the guest waits.
      tick();
      expect(guest.sent.length).toBe(before);
    }
    tick();
    const resumed = read(guest.sent.at(-1)!);
    expect(resumed.message.copies).toBeTruthy();
    expect(resumed.state).toBeTruthy();
    const got = new Set(resumed.message.events.map((e: { id: number }) => e.id));
    for (const id of events) expect(got.has(id)).toBe(true);
    // And plain snapshots again after that.
    tick();
    const next = read(guest.sent.at(-1)!);
    expect(next.message.copies).toBeUndefined();
    expect(next.state).toBeTruthy();
    expect(guest.closed).toBeUndefined();
  },
  60_000,
);

it.each([1, 0.5] as const)(
  "sends each page its own soldiers, far ones less often, and every soldier whole in a new round (step %s)",
  async (stepTicks) => {
    const { FortVauxRoom } = await import("./coop");
    const { CoopRoom } = await import("../src/coop/room");
    const { loadCoopBattle } = await import("../src/coop/maps");
    const { battleSetup, ReceivedCopies } = await import("../src/coop/protocol");
    const { InputRate } = await import("../src/net/input-rate");
    const setup = battleSetup("spring-offensive");
    const { map } = await loadCoopBattle(setup.map, setup.mode);
    const pages = [socket(), socket()];
    const ctx = { id: { toString: () => "test" }, getWebSockets: () => [], storage: {} };
    const object = new FortVauxRoom(ctx as never, {} as never) as unknown as Record<string, unknown> & { publish(room: unknown): void };
    const claim = (seat: number) => ({ seat, kit: "rifleman", lobbyUntil: 0, token: `t${seat}`, setup });
    const round = (n: number) => {
      const room = new CoopRoom(["rifleman", "rifleman"], 480, setup, map, 0, stepTicks);
      Object.assign(object, { room, round: n });
      const copies = pages.map(() => new ReceivedCopies());
      for (let i = 0; i < 60; i++) {
        room.step(i * 33 * stepTicks);
        object.publish(room);
        for (const [seat, page] of pages.entries()) expect(copies[seat].read(JSON.parse(page.sent.at(-1)!).state)).toBeTruthy();
      }
      return pages.map((page) => JSON.parse(page.sent.at(-1)!).state.players.length as number);
    };
    Object.assign(object, { sessions: pages.map((s, seat) => ({ claim: claim(seat), rate: new InputRate(0), socket: s })) });
    const [first, second] = round(1);
    // A battle of 64: each page gets the soldiers due to it, fewer than all of them.
    expect(first).toBeLessThan(64);
    expect(second).toBeLessThan(64);
    // The next round's room: pages start from nothing and still rebuild every soldier.
    round(2);
  },
  60_000,
);
