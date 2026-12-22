import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { testYard } from "../map";
import { CoopClient } from "./client";
import { coopSetup } from "./protocol";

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
});

function join() {
  const callbacks = { error: vi.fn(), reconnecting: vi.fn(), waiting: vi.fn() };
  new CoopClient(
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
  expect(callbacks.error).toHaveBeenCalledExactlyOnceWith("The connection to the squad closed.", undefined);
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
