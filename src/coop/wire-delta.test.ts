import { expect, it } from "vitest";
import { CoopRoom } from "./room";
import { loadCoopMap } from "./maps";
import {
  allCopies,
  applyPatch,
  coopSetup,
  patchOf,
  encodeState,
  ReceivedCopies,
  SentCopies,
  SentFields,
  SentTree,
  wireSnapshot,
  type Snapshot,
} from "./protocol";

const roundTrip = (value: unknown) => JSON.parse(encodeState(value as Snapshot));
// What a screen gets back must be the snapshot itself, numbers as the wire rounds them.
const same = (got: Snapshot | undefined, want: Snapshot) => expect(roundTrip(got)).toEqual(roundTrip(want));

it("sends each soldier's and section's changes only, and screens rebuild the whole snapshot", async () => {
  const setup = coopSetup("spring-offensive", true, false);
  const room = new CoopRoom(["rifleman", "rifleman"], 480, setup, await loadCoopMap(setup.map));
  const sent = { cards: new SentCopies(), drops: new SentCopies(), hot: new SentFields(), rest: new SentTree() };
  const early = new ReceivedCopies(),
    late = new ReceivedCopies();
  let deltaBytes = 0,
    fullBytes = 0;
  for (let i = 0; i < 900; i++) {
    room.step(i * 33);
    room.takeEvents();
    const snapshot = room.snapshot();
    const wire = roundTrip(wireSnapshot(snapshot, sent));
    if (i === 0) {
      same(early.read(wire, roundTrip(allCopies(snapshot))), snapshot);
      continue;
    }
    deltaBytes += encodeState(wire).length;
    fullBytes += encodeState(wireSnapshot(snapshot)).length;
    same(early.read(wire), snapshot);
    // A player resuming mid-stream (rejoin, or after skipped snapshots) gets every copy with this delta.
    if (i === 600) same(late.read(wire, roundTrip(allCopies(snapshot))), snapshot);
    if (i > 600) same(late.read(wire), snapshot);
  }
  expect(deltaBytes / fullBytes).toBeLessThan(0.45);
}, 120_000);

it("sends a changed object or list as the change inside it, and screens rebuild it exactly", () => {
  const cases: [unknown, unknown][] = [
    [
      {
        list: [
          { id: 1, x: 1, gun: { ammo: 5, aim: [0, 1, 2] } },
          { id: 2, x: 3 },
        ],
      },
      {
        list: [
          { id: 1, x: 1.5, gun: { ammo: 5, aim: [0, 1, 3] } },
          { id: 2, x: 3 },
        ],
      },
    ],
    [
      [1, 2, 3, 4],
      [1, 2],
    ],
    [
      [1, 2],
      [1, 2, { a: null }],
    ],
    [
      { a: 1, b: null, c: { d: 1 } },
      { a: 1, b: { e: 2 } },
    ],
    [{ a: [1] }, { a: { 0: 1 } }],
    [{ a: null }, { a: 0 }],
  ];
  for (const [last, next] of cases) {
    const patch = patchOf(last, next);
    expect(applyPatch(structuredClone(last), JSON.parse(JSON.stringify(patch)))).toEqual(next);
  }
  expect(patchOf({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBeUndefined();
  // Only what moved goes: the tank's x, not its guns.
  expect(patchOf(cases[0][0], cases[0][1])).toEqual({ $: -1, list: { $: 2, 0: { $: -1, x: 1.5, gun: { $: -1, aim: { $: 3, 2: 3 } } } } });
  // A change to something the screen never had: it rejoins for every copy.
  expect(applyPatch(undefined, { $: -1, x: 1 })).toBeUndefined();
  expect(applyPatch([1], { $: -1, x: 1 })).toBeUndefined();
});

it("tells a field set to null from a field that is gone", () => {
  const fields = new SentFields();
  const first = fields.change({ id: 1, x: 1, lastHit: null, mantle: { t: 0.5 } } as never);
  expect(first).toEqual({ id: 1, x: 1, lastHit: null, mantle: { t: 0.5 } });
  const next = fields.change({ id: 1, x: 1.0001, lastHit: null } as never);
  expect(next).toEqual({ id: 1, "-": ["mantle"] });
  const copies = new ReceivedCopies();
  const pose = (players: unknown[]) => ({
    tick: 1,
    phase: "playing",
    players,
    cards: [[1, {}]],
    weaponDrops: { list: [], sequence: 0, resting: [] },
  });
  expect(copies.read(pose([first]) as never)?.players[0]).toEqual({ id: 1, x: 1, lastHit: null, mantle: { t: 0.5 } });
  expect(copies.read(pose([next]) as never)?.players[0]).toEqual({ id: 1, x: 1, lastHit: null });
  // A soldier the screen never saw whole: it rejoins for every copy.
  expect(new ReceivedCopies().read(pose([next]) as never)).toBeUndefined();
});

it("rejoins for every copy when a numbered state message never arrived", async () => {
  const { vi } = await import("vitest");
  const { CoopClient } = await import("./client");
  const { battlefields } = await import("../battlefields");
  const { wireEvents } = await import("./protocol");
  class FakeSocket {
    static OPEN = 1;
    static all: FakeSocket[] = [];
    readyState = 1;
    bufferedAmount = 0;
    sent: string[] = [];
    private listeners = new Map<string, ((event: { data?: string }) => void)[]>();
    constructor() {
      FakeSocket.all.push(this);
    }
    addEventListener(type: string, listener: (event: { data?: string }) => void) {
      this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
    }
    emit(type: string, data?: string) {
      for (const listener of this.listeners.get(type) ?? []) listener({ data });
    }
    send(text: string) {
      this.sent.push(text);
    }
    close() {
      this.readyState = 3;
      this.emit("close");
    }
  }
  vi.stubGlobal("WebSocket", FakeSocket);
  try {
    const setup = coopSetup("fort-vaux", true, false);
    const room = new CoopRoom(["rifleman", "rifleman"], 480, setup, await loadCoopMap(setup.map));
    const map = battlefields.find((b) => b.id === setup.map)!;
    let shown = 0,
      reconnecting = 0;
    new CoopClient(
      new URL("wss://example.test/coop/t"),
      "rifleman",
      {
        waiting() {},
        rematch() {},
        reconnecting() {
          reconnecting++;
        },
        error(message) {
          throw new Error(message);
        },
        state() {
          shown++;
        },
      },
      map,
      setup,
    );
    const socket = FakeSocket.all[0];
    socket.emit("message", JSON.stringify({ type: "waiting", seat: 1, token: "t", ack: 0 }));
    const view = { sent: new Map<number, number>() };
    const send = (n: number, first = false) => {
      room.step(0);
      const { snapshot, wire: shared } = room.publishSnapshot();
      if (first) room.holdsAll(view);
      const wire = room.wireFor(shared, 1, view);
      socket.emit(
        "message",
        JSON.stringify({
          type: "state",
          round: 1,
          state: roundTrip(wire),
          events: wireEvents(room.takeEvents()),
          connected: [true, true, false, false],
          pings: [null, null, null, null],
          local: room.localSnapshot(1),
          ack: 0,
          n,
          ...(first ? { copies: roundTrip(allCopies(snapshot)), history: [] } : {}),
        }),
      );
    };
    send(1, true);
    send(2);
    send(3);
    expect(reconnecting).toBe(0);
    send(5); // 4 never came: the client drops this connection to rejoin
    expect(reconnecting).toBe(1);
    expect(socket.readyState).toBe(3);
    expect(shown).toBeGreaterThan(0);
  } finally {
    vi.unstubAllGlobals();
  }
}, 60_000);
