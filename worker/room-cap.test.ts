import { expect, it, vi } from "vitest";

// The cap on rooms running at once (src/coop/room-cap.ts) as a room meets
// it: the squad lobby refuses, the round doesn't start and the players hear
// why; once allowed, the room takes its place and gives it back when it stops.
vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));

type FakeSocket = {
  readyState: number;
  bufferedAmount: number;
  sent: string[];
  attachment: unknown;
  closed?: string;
  send(text: string): void;
  close(code?: number, reason?: string): void;
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
};

it("a public battle refused by the room cap doesn't start, tells its player, and frees its place when it stops", async () => {
  const { FortVauxRoom } = await import("./coop");
  const { battleSetup, coopMapRevision, coopProtocol } = await import("../src/coop/protocol");
  const { loadCoopBattle } = await import("../src/coop/maps");
  const name = "pb-cdefghjkmnpq";
  const sockets: FakeSocket[] = [];
  const store = new Map<string, unknown>();
  const calls: string[] = [];
  let verdict = "full";
  const lobby = {
    claimRun: async (room: string, runner: string) => {
      calls.push(`claim ${room} ${runner}`);
      return verdict;
    },
    renewRun: (room: string) => calls.push(`renew ${room}`),
    endRun: (room: string) => calls.push(`end ${room}`),
    reportBattle: () => {},
    report: () => {},
  };
  const ctx = {
    id: { toString: () => name },
    getWebSockets: () => sockets,
    storage: {
      get: async (k: string) => store.get(k),
      put: async (k: string, v: unknown) => {
        store.set(k, v);
      },
      delete: async (k: string) => store.delete(k),
      setAlarm: async () => {},
      deleteAlarm: async () => {},
    },
    waitUntil: () => {},
  };
  const object = new FortVauxRoom(ctx as never, { SQUAD_LOBBY: { getByName: () => lobby } } as never) as unknown as {
    webSocketMessage(socket: unknown, data: string): Promise<void>;
    room?: unknown;
    timer?: ReturnType<typeof setInterval>;
    name?: string;
    stop(message?: string): void;
  };
  object.name = name;
  const setup = battleSetup("railhead");
  const { map } = await loadCoopBattle("railhead", "map");
  const join = async () => {
    const socket: FakeSocket = {
      readyState: WebSocket.OPEN,
      bufferedAmount: 0,
      sent: [],
      attachment: { joinBy: Date.now() + 20_000, lobbyUntil: Date.now() + 60_000, name, runner: "runner-hash" },
      send(text) {
        this.sent.push(text);
      },
      close(_code, reason) {
        this.closed = reason ?? "closed";
        this.readyState = WebSocket.CLOSED;
      },
      serializeAttachment(value) {
        this.attachment = value;
      },
      deserializeAttachment() {
        return this.attachment;
      },
    };
    sockets.push(socket);
    await object.webSocketMessage(
      socket,
      JSON.stringify({ type: "join", version: coopProtocol, mapRevision: coopMapRevision(map), kit: "rifleman", setup }),
    );
    return socket;
  };
  try {
    const first = await join();
    expect(calls).toEqual([`claim ${name} runner-hash`]);
    expect(object.room).toBeUndefined();
    const notices = first.sent.map((text) => JSON.parse(text)).filter((m) => m.type === "notice");
    expect(notices.at(-1)?.message).toMatch(/front is full/);

    verdict = "ok";
    calls.length = 0;
    await join();
    expect(calls[0]).toBe(`claim ${name} runner-hash`);
    expect(object.room).toBeTruthy();
    object.stop("Test over.");
    expect(calls).toContain(`end ${name}`);
  } finally {
    clearInterval(object.timer);
  }
}, 60_000);
