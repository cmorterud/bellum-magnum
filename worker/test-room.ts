// A room outside Cloudflare for the worker's tests: sockets that keep what
// they were sent, and storage in memory. The test itself mocks
// "cloudflare:workers" (vi.mock is hoisted in the file that calls it).
import type { Loadout } from "../src/loadouts";
import { coopMapRevision, coopProtocol, type CoopSetup, type RoomMessage } from "../src/coop/protocol";
import { loadRoomBattle } from "../src/coop/room-battle";
import type { CoopRoom } from "../src/coop/room";
import type { HeldSeat } from "./held-seats";

export class FakeSocket {
  readyState: number = 1;
  bufferedAmount = 0;
  sent: string[] = [];
  closed?: string;
  readonly listeners: Record<string, (event: { data?: string; code?: number }) => void> = {};
  constructor(public attachment?: unknown) {}
  accept() {}
  addEventListener(type: string, heard: (event: { data?: string; code?: number }) => void) {
    this.listeners[type] = heard;
  }
  send(text: string) {
    this.sent.push(text);
  }
  close(_code?: number, reason?: string) {
    this.closed = reason ?? "closed";
    this.readyState = 3;
  }
  serializeAttachment(value: unknown) {
    this.attachment = value;
  }
  deserializeAttachment() {
    return this.attachment;
  }
  messages<T extends RoomMessage["type"]>(type: T) {
    return this.sent.map((text) => JSON.parse(text) as RoomMessage).filter((m): m is Extract<RoomMessage, { type: T }> => m.type === type);
  }
  last<T extends RoomMessage["type"]>(type: T) {
    return this.messages(type).at(-1);
  }
}

type Inner = {
  name?: string;
  room?: CoopRoom;
  round: number;
  timer?: { stop(): void };
  rematchTimer?: ReturnType<typeof setTimeout>;
  rematchUntil: number;
  fetch(request: Request): Promise<Response>;
  webSocketMessage(socket: unknown, data: string): Promise<void>;
  webSocketClose(socket: unknown, code?: number): Promise<void>;
  alarm(): Promise<void>;
  clearOldBans(): Promise<boolean>;
  roundEnded(room: CoopRoom): void;
  tryRematch(now: number): void;
};

export async function testRoom(name: string, env: Record<string, unknown> = {}) {
  const { FortVauxRoom } = await import("./coop");
  const sockets: FakeSocket[] = [];
  const store = new Map<string, unknown>();
  const ctx = {
    id: { toString: () => name },
    getWebSockets: () => sockets,
    storage: {
      get: async (k: string) => store.get(k),
      put: async (k: string, v: unknown) => void store.set(k, v),
      delete: async (k: string) => store.delete(k),
      setAlarm: async () => {},
      deleteAlarm: async () => {},
    },
    waitUntil: () => {},
  };
  const inner = new FortVauxRoom(ctx as never, env as never) as unknown as Inner;
  inner.name = name;
  return {
    inner,
    store,
    sockets,
    held: () => (store.get("held") ?? []) as HeldSeat[],
    /** Another page opens the room and joins it; extra goes into its join message. */
    async join(setup: CoopSetup, extra: Record<string, unknown> = {}, kit: Loadout = "rifleman", codes: { address?: string } = {}) {
      const socket = new FakeSocket({ joinBy: Date.now() + 20_000, lobbyUntil: Date.now() + 900_000, name, ...codes });
      sockets.push(socket);
      const { map } = await loadRoomBattle(setup.map, setup.mode);
      await inner.webSocketMessage(
        socket,
        JSON.stringify({ type: "join", version: coopProtocol, mapRevision: coopMapRevision(map), kit, setup, ...extra }),
      );
      const seat = socket.last("waiting");
      return { socket, seat: seat?.seat, token: seat?.token, error: socket.last("error")?.message };
    },
    send: (socket: FakeSocket, message: unknown) => inner.webSocketMessage(socket, JSON.stringify(message)),
    /** The page is gone, as when its connection drops. */
    async drop(socket: FakeSocket) {
      socket.readyState = 3;
      await inner.webSocketClose(socket, 1006);
    },
    stop() {
      inner.timer?.stop();
      clearTimeout(inner.rematchTimer);
    },
  };
}
