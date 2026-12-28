import { afterEach, expect, it, vi } from "vitest";
import { coopSetup } from "../src/coop/protocol";
import { keepSeat, takeKeptSeat } from "../src/coop/kept-seat";
import { SaveStore } from "../src/save-store";
import { testRoom } from "./test-room";

vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));
afterEach(() => {
  vi.useRealTimers();
});
const setup = coopSetup("railhead", true, false);

it("keeps a lobby seat for a minute, shows it only at first, and gives it away when there is no other place", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const room = await testRoom("sq-abcdefghjkmn");
  const [a, b] = [await room.join(setup), await room.join(setup)];
  await room.drop(b.socket);
  expect(a.socket.last("squad")).toMatchObject({ seated: [true, true, false, false], away: [false, true, false, false] });
  // After the first seconds the others see an open place.
  vi.advanceTimersByTime(6_000);
  await room.inner.alarm();
  expect(a.socket.last("squad")!.seated).toEqual([true, false, false, false]);
  // It is still theirs: a newcomer takes another one, and they come back to it.
  expect((await room.join(setup)).seat).toBe(2);
  vi.advanceTimersByTime(40_000);
  const back = await room.join(setup, { resume: b.token });
  expect(back).toMatchObject({ seat: 1, token: b.token });
  expect(room.held()).toEqual([]);
  // The last place left goes to whoever comes.
  await room.drop(back.socket);
  expect((await room.join(setup)).seat).toBe(3);
  expect((await room.join(setup)).seat).toBe(1);
  expect((await room.join(setup, { resume: b.token })).error).toMatch(/full/);
}, 60_000);

it("has a bot fight for a dropped player and gives the soldier back within the minute", async () => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  const room = await testRoom("sq-bcdefghjkmnp", { COOP_TEST_IDLE_SECONDS: "900" });
  try {
    const [a, b] = [await room.join(setup), await room.join(setup, {}, "medic")];
    for (const { socket } of [a, b]) await room.send(socket, { type: "ready", kit: socket === b.socket ? "medic" : "rifleman" });
    const { game } = room.inner.room!;
    const people = () => [...game.humanPlayerIds].sort();
    expect(people()).toEqual([0, 1]);
    await room.drop(b.socket);
    vi.advanceTimersByTime(3_000);
    expect(people()).toEqual([0, 1]);
    vi.advanceTimersByTime(3_000);
    expect(people()).toEqual([0]);
    expect(a.socket.last("notice")!.message).toMatch(/dropped out · A bot fights for them/);
    // A newcomer doesn't get the seat.
    expect((await room.join(setup)).seat).toBe(2);
    vi.advanceTimersByTime(45_000);
    const back = await room.join(setup, { resume: b.token });
    expect(back.seat).toBe(1);
    expect(people()).toEqual([0, 1, 2]);
    const soldier = game.players[1];
    expect(soldier.pendingLoadout ?? soldier.loadout).toBe("medic");
    // Gone for longer than that, the seat is free.
    await room.drop(back.socket);
    vi.advanceTimersByTime(61_000);
    expect((await room.join(setup)).seat).toBe(1);
  } finally {
    room.stop();
  }
}, 60_000);

it("starts the next round without a player who dropped", async () => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  const room = await testRoom("sq-cdefghjkmnpq");
  try {
    const [a, b] = [await room.join(setup), await room.join(setup)];
    for (const { socket } of [a, b]) await room.send(socket, { type: "ready", kit: "rifleman" });
    const first = room.inner.room!;
    first.game.phase = "ended";
    room.inner.roundEnded(first);
    await room.drop(b.socket);
    await room.send(a.socket, { type: "rematch", round: 1, kit: "rifleman" });
    expect(room.inner.room).toBe(first);
    vi.advanceTimersByTime(5_000);
    room.inner.tryRematch(Date.now());
    await vi.waitFor(() => expect(room.inner.room).not.toBe(first));
    const next = room.inner.room!;
    expect(next.game.humanPlayerIds).toEqual([0]);
    // Back in time, he takes his soldier in the round that began without him.
    expect((await room.join(setup, { resume: b.token })).seat).toBe(1);
    expect([...next.game.humanPlayerIds].sort()).toEqual([0, 1]);
  } finally {
    room.stop();
  }
}, 60_000);

it("keeps a closed tab's seat for the same room once, for a minute", () => {
  const data = new Map<string, string>();
  const store = new SaveStore(() => ({
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }));
  keepSeat("room", "token", 0, store);
  expect(takeKeptSeat("room", 59_000, store)).toBe("token");
  expect(takeKeptSeat("room", 59_000, store)).toBeUndefined();
  keepSeat("room", "token", 0, store);
  expect(takeKeptSeat("room", 61_000, store)).toBeUndefined();
  keepSeat("room", "token", 0, store);
  expect(takeKeptSeat("another", 1, store)).toBeUndefined();
});

it("keeps a player whose messages waited while the room stood still", async () => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  const room = await testRoom("sq-defghjkmnpqr");
  try {
    const a = await room.join(setup);
    await room.send(a.socket, { type: "ready", kit: "rifleman" });
    vi.setSystemTime(Date.now() + 30_000);
    for (let i = 0; i < 1800; i++) await room.send(a.socket, { type: "vote", yes: true });
    expect(a.socket.closed).toBeUndefined();
    expect(room.inner.room!.game.humanPlayerIds).toContain(a.seat);
  } finally {
    room.stop();
  }
}, 60_000);
