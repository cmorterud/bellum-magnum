import { expect, it, vi } from "vitest";

// A public battle's room (pb-) outside Cloudflare: strangers join one after
// another, each on the side with fewer players, until every seat the
// battlefield has is taken; the first starts the round at once.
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

it("seats strangers on the side with fewer players, starts at once and fills every seat the battlefield has", async () => {
  const { FortVauxRoom } = await import("./coop");
  const { battleSetup, coopMapRevision, coopProtocol, coopSetup, roomSeats, seatSide, coopTeamSize } = await import("../src/coop/protocol");
  const { loadCoopBattle } = await import("../src/coop/maps");
  const name = "pb-abcdefghjkmn";
  const sockets: FakeSocket[] = [];
  const store = new Map<string, unknown>();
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
  const object = new FortVauxRoom(ctx as never, {} as never) as unknown as {
    webSocketMessage(socket: unknown, data: string): Promise<void>;
    room?: { game: { humanPlayerIds: number[]; players: { team: string }[] } };
    timer?: ReturnType<typeof setInterval>;
    name?: string;
  };
  object.name = name;
  const setup = battleSetup("railhead");
  const { map } = await loadCoopBattle("railhead", "map");
  const mapRevision = coopMapRevision(map);
  const join = async (joinSetup = setup) => {
    const socket: FakeSocket = {
      readyState: WebSocket.OPEN,
      bufferedAmount: 0,
      sent: [],
      attachment: { joinBy: Date.now() + 20_000, lobbyUntil: Date.now() + 60_000, name },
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
      JSON.stringify({ type: "join", version: coopProtocol, mapRevision, kit: "rifleman", setup: joinSetup }),
    );
    const waiting = socket.sent.map((text) => JSON.parse(text)).find((m) => m.type === "waiting");
    return {
      socket,
      seat: waiting?.seat as number | undefined,
      error: socket.sent.map((text) => JSON.parse(text)).find((m) => m.type === "error")?.message as string | undefined,
    };
  };
  try {
    // A squad's link can't open a public battle.
    expect((await join(coopSetup("railhead", true, false))).error).toMatch(/public battle/);

    const seats = roomSeats(setup, coopTeamSize(map));
    expect(seats).toBe(12);
    const first = await join();
    expect(first.seat).toBe(0);
    // No muster: the round is running with one player.
    expect(object.room).toBeTruthy();
    const joined = [first.seat!];
    for (let i = 1; i < seats; i++) {
      const next = await join();
      expect(next.error).toBeUndefined();
      joined.push(next.seat!);
      const sides = joined.map((seat) => seatSide(setup, seat));
      // Never more than one player apart.
      expect(Math.abs(sides.filter((s) => s === "blue").length - sides.filter((s) => s === "red").length)).toBeLessThanOrEqual(1);
    }
    expect(new Set(joined).size).toBe(seats);
    // Each player's soldier is theirs, on the side the seat says.
    const game = object.room!.game;
    for (const seat of joined) {
      expect(game.humanPlayerIds).toContain(seat);
      expect(game.players[seat].team).toBe(seatSide(setup, seat));
    }
    expect((await join()).error).toMatch(/full/);
  } finally {
    clearInterval(object.timer);
  }
}, 60_000);

it("lets its players vote on the next battlefield after a round, and a page back late takes its soldier from the bot", async () => {
  const { FortVauxRoom } = await import("./coop");
  const { battleSetup, coopMapRevision, coopProtocol } = await import("../src/coop/protocol");
  const { ballotRules, battleChoices } = await import("../src/coop/ballot");
  const { loadCoopBattle } = await import("../src/coop/maps");
  const name = "pb-bcdefghjkmnp";
  const sockets: FakeSocket[] = [];
  const store = new Map<string, unknown>();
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
  type Room = { setup: { map: string }; game: { phase: string; humanPlayerIds: number[] } };
  const object = new FortVauxRoom(ctx as never, {} as never) as unknown as {
    webSocketMessage(socket: unknown, data: string): Promise<void>;
    room?: Room;
    round: number;
    rematchUntil: number;
    nextKits: unknown[];
    timer?: ReturnType<typeof setInterval>;
    name?: string;
    roundEnded(room: unknown): void;
    tryRematch(now: number): void;
    rematchTimer?: ReturnType<typeof setTimeout>;
  };
  object.name = name;
  const setup = battleSetup("railhead");
  const { map } = await loadCoopBattle("railhead", "map");
  const socketFor = () => {
    const socket: FakeSocket = {
      readyState: WebSocket.OPEN,
      bufferedAmount: 0,
      sent: [],
      attachment: { joinBy: Date.now() + 20_000, lobbyUntil: Date.now() + 60_000, name },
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
    return socket;
  };
  const messages = (socket: FakeSocket) => socket.sent.map((text) => JSON.parse(text));
  try {
    const a = socketFor(),
      b = socketFor();
    for (const socket of [a, b])
      await object.webSocketMessage(
        socket,
        JSON.stringify({ type: "join", version: coopProtocol, mapRevision: coopMapRevision(map), kit: "rifleman", setup }),
      );
    const room = object.room!;
    expect(room.game.humanPlayerIds.sort()).toEqual([0, 1]);
    // The round ends: the room offers the next battlefields on the rotation.
    room.game.phase = "ended";
    object.roundEnded(room);
    const news = () => messages(a).findLast((m) => m.type === "rematch");
    expect(news().setup).toEqual(setup);
    expect(news().ballot).toMatchObject({ votes: [0, 0, 0], mine: null });
    expect(news().ballot.left).toBeGreaterThan(ballotRules.leastMs);
    // Both want the third. Being ready changes nothing while the vote is open.
    const [, , next] = battleChoices(setup);
    for (const socket of [a, b]) await object.webSocketMessage(socket, JSON.stringify({ type: "ballot", round: object.round, choice: 2 }));
    await object.webSocketMessage(a, JSON.stringify({ type: "ballot", round: object.round, choice: 7 }));
    for (const socket of [a, b])
      await object.webSocketMessage(socket, JSON.stringify({ type: "rematch", round: object.round, kit: "rifleman" }));
    expect(object.room).toBe(room);
    expect(news().ballot).toMatchObject({ votes: [0, 0, 2], mine: 2 });
    expect(news().ballot.left).toBeLessThanOrEqual(ballotRules.leastMs);
    object.nextKits = object.nextKits.map(() => null);
    object.tryRematch(Date.now() + ballotRules.leastMs);
    expect(news().setup).toEqual(next);
    expect(news().ballot).toBeUndefined();
    // Player A is back on the new battlefield and ready; B's page is still building it.
    await object.webSocketMessage(a, JSON.stringify({ type: "rematch", round: object.round, kit: "rifleman" }));
    expect(object.room).toBe(room);
    // The break ends: the round starts with A, and B's soldier is a bot for now.
    object.rematchUntil = Date.now() - 1;
    object.tryRematch(Date.now());
    await vi.waitFor(() => expect(object.room).not.toBe(room));
    const fresh = object.room!;
    expect(fresh.setup.map).toBe(next.map);
    expect(fresh.game.humanPlayerIds).toEqual([0]);
    await object.webSocketMessage(b, JSON.stringify({ type: "rematch", round: object.round - 1, kit: "marksman" }));
    expect(fresh.game.humanPlayerIds.sort()).toEqual([0, 1]);
  } finally {
    clearInterval(object.timer);
    clearTimeout(object.rematchTimer);
  }
}, 60_000);

it("moves a public battle through the rotation, keeping its sides", async () => {
  const { battleRotation, battleSetup, nextBattle } = await import("../src/coop/protocol");
  let setup = battleSetup(battleRotation[0], "red");
  const seen = new Set<string>();
  for (let i = 0; i < battleRotation.length; i++) {
    seen.add(setup.map);
    setup = nextBattle(setup);
    expect(setup.public).toBe(true);
    expect(setup.versus).toBe(true);
    expect(setup.side).toBe("red");
  }
  expect(seen.size).toBe(battleRotation.length);
  expect(setup.map).toBe(battleRotation[0]);
});

it("removes a player its battle votes out and keeps their address out of the room", async () => {
  const { FortVauxRoom } = await import("./coop");
  const { battleSetup, coopMapRevision, coopProtocol } = await import("../src/coop/protocol");
  const { loadCoopBattle } = await import("../src/coop/maps");
  const name = "pb-cdefghjkmnpq";
  const sockets: FakeSocket[] = [];
  const store = new Map<string, unknown>();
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
  const object = new FortVauxRoom(ctx as never, {} as never) as unknown as {
    webSocketMessage(socket: unknown, data: string): Promise<void>;
    room?: { game: { humanPlayerIds: number[] } };
    timer?: ReturnType<typeof setInterval>;
    name?: string;
  };
  object.name = name;
  const setup = battleSetup("railhead");
  const { map } = await loadCoopBattle("railhead", "map");
  const messages = (socket: FakeSocket) => socket.sent.map((text) => JSON.parse(text));
  const join = async (address: string) => {
    const socket: FakeSocket = {
      readyState: WebSocket.OPEN,
      bufferedAmount: 0,
      sent: [],
      attachment: { joinBy: Date.now() + 20_000, lobbyUntil: Date.now() + 60_000, name, address },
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
    return { socket, seat: messages(socket).find((m) => m.type === "waiting")?.seat as number };
  };
  try {
    const a = await join("aaaa"),
      b = await join("bbbb"),
      c = await join("cccc");
    expect(object.room!.game.humanPlayerIds.sort()).toEqual([a.seat, b.seat, c.seat].sort());
    // A report calls the vote, and everyone but its target hears of it.
    await object.webSocketMessage(a.socket, JSON.stringify({ type: "report", seat: c.seat, reason: "cheating" }));
    expect(messages(b.socket).some((m) => m.type === "notice" && /vote to remove/i.test(m.message))).toBe(true);
    expect(messages(c.socket).some((m) => m.type === "notice")).toBe(false);
    expect(c.socket.closed).toBeUndefined();
    // The second yes carries it (2 of the 2 other players).
    await object.webSocketMessage(b.socket, JSON.stringify({ type: "vote", yes: true }));
    const removed = messages(c.socket).find((m) => m.type === "error");
    expect(removed).toMatchObject({ removed: true });
    expect(c.socket.closed).toBeTruthy();
    expect(object.room!.game.humanPlayerIds).not.toContain(c.seat);
    expect(store.get("removed")).toEqual([["cccc", expect.any(Number)]]);
    // Back from the same address: kept out. Another address takes the seat.
    const again = await join("cccc");
    expect(messages(again.socket).find((m) => m.type === "error")).toMatchObject({ removed: true });
    expect((await join("dddd")).seat).toBeTypeOf("number");
  } finally {
    clearInterval(object.timer);
  }
}, 60_000);
