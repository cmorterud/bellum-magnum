import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { testYard } from "../map";
import { CoopClient } from "./client";
import { loadCoopMap } from "./maps";
import { allCopies, coopSetup, encodeState } from "./protocol";
import { unanswered } from "./squads";
import { CoopRoom } from "./room";

// The page's socket, played by the test.
class FakeSocket {
  static OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 1;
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
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  // Node 25 and later have a real sessionStorage, which would carry a seat into the next test.
  const stored = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

let client: CoopClient;
function join() {
  const callbacks = { error: vi.fn(), reconnecting: vi.fn(), waiting: vi.fn(), rematch: vi.fn() };
  client = new CoopClient(
    new URL("wss://example.test/coop/t"),
    "rifleman",
    callbacks as unknown as ConstructorParameters<typeof CoopClient>[2],
    testYard,
    coopSetup("fort-vaux", false, false),
  );
  return callbacks;
}
const waiting = JSON.stringify({ type: "waiting", token: "seat-token", seat: 0, ack: 0 });

it("tries again when a newcomer's first connection closes before they hold a seat", () => {
  const callbacks = join();
  FakeSocket.all[0].emit("close");
  vi.advanceTimersByTime(1_000);
  expect(FakeSocket.all).toHaveLength(2);
  FakeSocket.all[1].emit("open");
  expect(JSON.parse(FakeSocket.all[1].sent[0])).toMatchObject({ type: "join" });
  FakeSocket.all[1].emit("message", waiting);
  expect(callbacks.waiting).toHaveBeenCalledWith(0);
  expect(callbacks.error).not.toHaveBeenCalled();
  // Nobody is told a seat was lost: there was none yet.
  expect(callbacks.reconnecting).not.toHaveBeenCalled();
});

it("tries again when the first connection goes unanswered", () => {
  const callbacks = join();
  vi.advanceTimersByTime(6_000);
  expect(FakeSocket.all).toHaveLength(2);
  expect(callbacks.error).not.toHaveBeenCalled();
});

it("gives up with a message when no connection holds", () => {
  const callbacks = join();
  vi.advanceTimersByTime(30_000);
  expect(callbacks.error).toHaveBeenCalledExactlyOnceWith(unanswered.join, undefined);
  const tried = FakeSocket.all.length;
  vi.advanceTimersByTime(30_000);
  expect(FakeSocket.all).toHaveLength(tried);
});

it("stops at once when the room refuses the join", () => {
  const callbacks = join();
  FakeSocket.all[0].emit("message", JSON.stringify({ type: "error", message: "Room full" }));
  FakeSocket.all[0].emit("close");
  vi.advanceTimersByTime(30_000);
  expect(callbacks.error).toHaveBeenCalledOnce();
  expect(FakeSocket.all).toHaveLength(1);
});

const moved = (round: number) =>
  JSON.stringify({ type: "rematch", round, setup: coopSetup("verdun", false, false), ready: [], connected: [], seated: [], kits: [] });

it("tells a newcomer between two battles where the next one is", () => {
  const callbacks = join();
  FakeSocket.all[0].emit("message", waiting);
  FakeSocket.all[0].emit("message", moved(3));
  expect(callbacks.rematch).toHaveBeenCalledOnce();
});

it("tells a player who missed the end of the battle where it went while he was cut off", () => {
  const callbacks = join();
  const page = FakeSocket.all[0];
  page.emit("message", waiting);
  // As after a round's snapshots, with the fight still on.
  Object.assign(client, { round: 2, ended: false });
  page.emit("close");
  vi.advanceTimersByTime(1_000);
  const back = FakeSocket.all[1];
  back.emit("open");
  expect(JSON.parse(back.sent[0])).toMatchObject({ resume: "seat-token" });
  back.emit("message", waiting);
  back.emit("message", moved(2));
  expect(callbacks.rematch).toHaveBeenCalledOnce();
  // News of another round than his is still not for him.
  back.emit("message", moved(1));
  expect(callbacks.rematch).toHaveBeenCalledOnce();
});

// A page so busy that each of its timers fires late: its clock runs four times as fast as they do.
function busyPage() {
  const from = performance.now();
  let timers = 0;
  vi.spyOn(performance, "now").mockImplementation(() => from + timers * 4);
  return (ms: number) => {
    for (const end = timers + ms; timers < end; ) {
      timers += 50;
      vi.advanceTimersByTime(50);
    }
  };
}

it("tries again on a page whose timers are always late", () => {
  const pass = busyPage();
  const callbacks = join();
  pass(6_000);
  // It may only have been too busy to read the answer.
  expect(FakeSocket.all).toHaveLength(1);
  pass(6_000);
  expect(FakeSocket.all).toHaveLength(2);
  expect(callbacks.error).not.toHaveBeenCalled();
});

it("rejoins a battle that fell silent, on a page whose timers are always late", async () => {
  const setup = coopSetup("fort-vaux", false, false),
    room = new CoopRoom(["rifleman", "rifleman"], 480, setup, await loadCoopMap(setup.map));
  const pass = busyPage();
  const callbacks = Object.assign(join(), { state: vi.fn() });
  const [socket] = FakeSocket.all;
  socket.emit("message", waiting);
  room.step(0);
  const { snapshot, wire } = room.publishSnapshot(),
    view = { sent: new Map<number, number>() };
  room.holdsAll(view);
  socket.emit(
    "message",
    JSON.stringify({
      type: "state",
      round: 1,
      state: JSON.parse(encodeState(room.wireFor(wire, 0, view))),
      copies: JSON.parse(encodeState(allCopies(snapshot))),
      history: [],
      events: [],
      connected: [true, true, false, false],
      pings: [null, null, null, null],
      local: room.localSnapshot(0),
      ack: 0,
      n: 1,
    }),
  );
  expect(callbacks.state).toHaveBeenCalledOnce();
  pass(6_000);
  expect(callbacks.reconnecting).not.toHaveBeenCalled();
  pass(6_000);
  expect(callbacks.reconnecting).toHaveBeenCalledOnce();
});

it("knows a stretch it was itself held up in from a connection that is uneven", () => {
  join();
  const held = () => client.connection(performance.now()).pageHeld;
  for (let i = 0; i < 20; i++) {
    vi.advanceTimersByTime(17);
    client.alpha(performance.now());
  }
  expect(held()).toBe(false);
  // One long frame, and the snapshots that waited behind it.
  vi.advanceTimersByTime(400);
  client.alpha(performance.now());
  expect(held()).toBe(true);
  for (let i = 0; i < 200; i++) {
    vi.advanceTimersByTime(17);
    client.alpha(performance.now());
  }
  expect(held()).toBe(false);
});
