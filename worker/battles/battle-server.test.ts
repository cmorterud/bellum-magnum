import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BattleServer, waysTo } from "./battle-server";
import { Battles } from "./door";
import type { BattlesEnv } from "./env";
import { RoomLinks } from "./room-links";
import { ServerBook, serverExpiryMs } from "./server-book";

vi.mock("cloudflare:workers", () => {
  class Base {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  }
  return { DurableObject: Base, WorkerEntrypoint: Base };
});

// Where the object runs (server-place.ts dataCentre).
vi.stubGlobal("fetch", async () => new Response("fl=1\ncolo=DTW\n"));

const hour = 3_600_000,
  now = Date.UTC(2026, 11, 29, 12);
function book(env: Partial<BattlesEnv> = {}) {
  const db = new DatabaseSync(":memory:");
  const exec = (query: string, ...values: (string | number)[]) => {
    const rows = db.prepare(query).all(...values);
    return { toArray: () => rows, one: () => rows[0] };
  };
  return new ServerBook({ storage: { sql: { exec } } } as never, env as never);
}

describe("the count of battle servers", () => {
  it("lets no more run at once than allowed, and a freed place be taken", () => {
    const b = book({ COOP_MAX_SERVERS: "2" });
    expect([b.claim("a", now), b.claim("b", now), b.claim("c", now)]).toEqual([true, true, false]);
    expect(b.claim("a", now)).toBe(true);
    b.ran("a", 60_000, true, now);
    expect(b.claim("c", now)).toBe(true);
  });

  it("frees the place of a server that stopped without a word", () => {
    const b = book({ COOP_MAX_SERVERS: "1" });
    b.claim("a", now);
    expect(b.claim("b", now + serverExpiryMs)).toBe(false);
    expect(b.claim("b", now + serverExpiryMs + 1)).toBe(true);
  });

  it("starts none past the month's hours, until the next month", () => {
    const b = book({ COOP_SERVER_HOURS: "1" });
    b.ran("a", hour, true, now);
    expect(b.hours(now)).toEqual({ hours: 1, limit: 1 });
    expect(b.claim("b", now)).toBe(false);
    expect(b.claim("b", Date.UTC(2027, 0, 1))).toBe(true);
  });

  it("allows fifty servers and three hundred hours unless told otherwise", () => {
    const b = book({ COOP_MAX_SERVERS: "", COOP_SERVER_HOURS: "" });
    expect(Array.from({ length: 51 }, (_, i) => b.claim(`r${i}`, now)).filter(Boolean)).toHaveLength(50);
    b.ran("r0", 300 * hour, true, now);
    expect(b.claim("r0", now)).toBe(false);
  });
});

/** One room's object and its container. asleep() puts the object away, as Cloudflare does between two looks. */
function server({ claim = true, answers = true, used = true, far = 0, env: more = {} as Record<string, unknown> } = {}) {
  const kept = new Map<string, unknown>(),
    state = { used, answers, starts: 0, warmed: false, ran: [] as boolean[], alarm: undefined as number | undefined };
  const container = {
    running: false,
    images: { battle: "image" },
    start: () => {
      state.starts++;
      container.running = true;
    },
    destroy: async () => void (container.running = false),
    setInactivityTimeout: vi.fn(async () => undefined),
    interceptOutboundHttp: async () => undefined,
    getTcpPort: () => ({
      fetch: async (url: string) => {
        if (!state.answers || !container.running) throw Error("refused");
        if (far) await new Promise((done) => setTimeout(done, far));
        if (url.endsWith("/warm")) state.warmed = true;
        return Response.json({ used: state.used });
      },
    }),
  };
  const storage = {
    get: async (k: string) => kept.get(k),
    put: async (k: string | Record<string, unknown>, v?: unknown) => {
      for (const [key, value] of typeof k === "string" ? [[k, v] as const] : Object.entries(k)) kept.set(key, value);
    },
    setAlarm: async (at: number) => void (state.alarm = at),
    deleteAlarm: async () => void (state.alarm = undefined),
    delete: async (keys: string[]) => void keys.forEach((k) => kept.delete(k)),
    deleteAll: async () => kept.clear(),
  };
  const ctx = {
    container,
    storage,
    exports: { RoomLinks: () => ({}) },
    waitUntil: () => undefined,
    id: "0123456789abcdef",
    blockConcurrencyWhile: (run: () => Promise<unknown>) => run(),
  };
  const books = { claim: async () => claim, ran: async (_room: string, _ms: number, done: boolean) => void state.ran.push(done) };
  const env = { BUILD: "abc1234", COOP_SERVER_TRIES: "1", SERVER_BOOK: { getByName: () => books }, ...more };
  const asleep = () => new BattleServer(ctx as never, env as never);
  return { state, container, asleep, kept };
}

describe("one room's server", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    return () => vi.useRealTimers();
  });

  it("starts once for friends who arrive together", async () => {
    const { state, asleep } = server(),
      one = asleep();
    expect(await Promise.all([one.place("r", "abc1234", true), one.place("r", "abc1234", true)])).toEqual(["server", "server"]);
    expect(state.starts).toBe(1);
    expect(await asleep().place("r", "abc1234", false)).toBe("server");
  });

  it("starts none for a look, another build or without a place, and sends friends the same way", async () => {
    const other = server();
    expect(await other.asleep().place("r", "abc1234", false)).toBe("nowhere");
    expect(await other.asleep().place("r", "fffffff", true)).toBe("away");
    expect(await other.asleep().place("r", "abc1234", true)).toBe("away");
    const full = server({ claim: false });
    expect(await full.asleep().place("r", "abc1234", true)).toBe("away");
    expect(other.state.starts + full.state.starts).toBe(0);
  });

  it("gives up on one that isn't up in time, and stops it", async () => {
    const { state, container, asleep } = server({ answers: false });
    const place = asleep().place("r", "abc1234", true);
    await vi.advanceTimersByTimeAsync(11_000);
    expect(await place).toBe("away");
    expect(container.running).toBe(false);
    expect(state.ran).toEqual([true]);
    expect(await asleep().place("r", "abc1234", true)).toBe("away");
  });

  it("keeps it while someone is there, and stops it after two looks that find nobody", async () => {
    const { state, container, asleep } = server();
    await asleep().place("r", "abc1234", true);
    for (let i = 0; i < 20; i++) await asleep().alarm();
    expect(container.running).toBe(true);
    state.used = false;
    await asleep().alarm();
    state.used = true;
    await asleep().alarm();
    state.used = false;
    await asleep().alarm();
    expect(container.running).toBe(true);
    await asleep().alarm();
    expect(container.running).toBe(false);
    expect(state.alarm).toBeUndefined();
    expect(state.ran.at(-1)).toBe(true);
  });
});

describe("a battle tried in three places", () => {
  /** far: each one's round trip in ms, or null for one that never answers. */
  const places = (...far: (number | null)[]) => {
    const all: Record<string, ReturnType<typeof server>> = {},
      objects: Record<string, BattleServer> = {},
      env = { COOP_SERVER_TRIES: String(far.length), SERVERS: { getByName: (name: string) => (objects[name] ??= all[name].asleep()) } };
    for (const [i, ms] of far.entries()) all[i ? `r~${i + 1}` : "r"] = server({ far: ms ?? 0, answers: ms !== null, env });
    const start = async (ways?: number[]) => {
      const place = env.SERVERS.getByName("r").place("r", "abc1234", true, ways);
      await vi.advanceTimersByTimeAsync(12_000);
      return place;
    };
    return { all, at: env.SERVERS.getByName, start, running: () => Object.keys(all).filter((name) => all[name].container.running) };
  };
  beforeEach(() => {
    vi.useFakeTimers({ now });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    return () => vi.useRealTimers();
  });

  it("keeps the nearest and stops the rest", async () => {
    const { all, at, start, running } = places(40, 12, 30);
    expect(await start()).toBe("server");
    expect(running()).toEqual(["r~2"]);
    expect(await at("r").at("r")).toBe("r~2");
    expect(all["r~2"].state.warmed).toBe(true);
    expect(all.r.state.ran).toEqual([true]);
    // Whoever looks or joins later finds it there.
    expect(await at("r").place("r", "abc1234", false)).toBe("server");
  });

  it("keeps its own when that is the nearest, or the only one that starts", async () => {
    for (const far of [
      [12, 40, 30],
      [40, null, null],
    ] as (number | null)[][]) {
      const { at, start, running } = places(...far);
      expect(await start()).toBe("server");
      expect(running()).toEqual(["r"]);
      expect(await at("r").at("r")).toBe("r");
    }
  });

  it("counts the player's way to each object, and takes one it couldn't time only for want of another", async () => {
    const near = places(2, 12, 30);
    await near.start([45, 20, 20]);
    expect(near.running()).toEqual(["r~2"]);
    const untimed = places(2, 60);
    await untimed.start([Infinity, 20]);
    expect(untimed.running()).toEqual(["r~2"]);
    const only = places(2, null);
    await only.start([Infinity, 20]);
    expect(only.running()).toEqual(["r"]);
  });

  it("times the way to every object a server may start in", async () => {
    const far: Record<string, number> = { r: 30, "r~2": 10 },
      getByName = (name: string) => ({
        here: async () => {
          if (!far[name]) throw Error("out of reach");
          await new Promise((done) => setTimeout(done, far[name]));
        },
      });
    const ways = waysTo("r", { COOP_SERVER_TRIES: "3", SERVERS: { getByName } } as never);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await ways).toEqual([30, 10, Infinity]);
  });

  it("waits no longer than a moment for an object that never answers, and starts the servers all the same", async () => {
    const { at, running } = places(5, 3, 4),
      never = new Promise<void>(() => undefined);
    at("r~2").here = () => never;
    at("r~3").here = async () => {
      throw Error("out of reach");
    };
    const env = { COOP_SERVER_TRIES: "3", SERVERS: { getByName: at } } as never;
    const placed = new Battles({} as never, env).place("r", "abc1234", true);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(await Promise.race([placed, "still waiting"])).toBe("server");
    expect(running()).toEqual(["r"]);
  });

  it("starts a server when no way could be timed at all", async () => {
    for (const here of [() => new Promise<void>(() => undefined), () => Promise.reject(Error("out of reach"))]) {
      const { at, running } = places(40, 12, 30),
        env = { COOP_SERVER_TRIES: "3", SERVERS: { getByName: at } } as never;
      for (const name of ["r", "r~2", "r~3"]) at(name).here = here;
      const placed = new Battles({} as never, env).place("r", "abc1234", true);
      await vi.advanceTimersByTimeAsync(4_000);
      expect(await Promise.race([placed, "still waiting"])).toBe("server");
      // The nearest to its own object, as before ways were timed.
      expect(running()).toEqual(["r~2"]);
    }
  });

  it("goes to the live Worker when none starts", async () => {
    const { start, running } = places(null, null, null);
    expect(await start()).toBe("away");
    expect(running()).toEqual([]);
  });

  it("remembers nothing once the battle is over, and can start again", async () => {
    const { all, at, start, running } = places(40, 12, 30);
    await start();
    all["r~2"].state.used = false;
    const look = async () => {
      const looked = at("r~2").alarm();
      await vi.advanceTimersByTimeAsync(100);
      await looked;
    };
    await look();
    expect(running()).toEqual(["r~2"]);
    await look();
    expect(running()).toEqual([]);
    expect(Object.values(all).map(({ kept }) => kept.size)).toEqual([0, 0, 0]);
    expect(await at("r").place("r", "abc1234", false)).toBe("nowhere");
    expect(await start()).toBe("server");
  });
});

describe("what a room may tell the rest of the game", () => {
  const said: unknown[][] = [];
  const stub = { report: async (...args: unknown[]) => void said.push(args), list: async () => [] };
  const links = new RoomLinks({ props: { room: "sq-mine" } } as never, { SQUAD_LOBBY: { getByName: () => stub } } as never);
  const tell = async (path: string, ...args: unknown[]) =>
    (await links.fetch(new Request(`http://links.internal/${path}`, { method: "POST", body: JSON.stringify(args) }))).status;

  it("speaks for itself only, by the calls a room makes", async () => {
    expect(await tell("SQUAD_LOBBY/report", "sq-mine", null)).toBe(200);
    expect(await tell("SQUAD_LOBBY/report", "sq-other", null)).toBe(403);
    expect(await tell("SQUAD_LOBBY/list")).toBe(404);
    expect(await tell("COOP_ROOMS/getByName", "sq-other")).toBe(404);
    expect(said).toEqual([["sq-mine", null]]);
  });

  it("tells it nothing from the copy that times battles", async () => {
    const copy = new RoomLinks({ props: { room: "pb-mine" } } as never, { TRIAL_KEY: "key", SQUAD_LOBBY: links } as never);
    const ask = async (path: string, ...args: unknown[]) =>
      (await copy.fetch(new Request(`http://links.internal/${path}`, { method: "POST", body: JSON.stringify(args) }))).json();
    expect(await ask("SQUAD_LOBBY/report", "pb-mine", null)).toEqual({});
    expect(await ask("SQUAD_LOBBY/claimRun", "pb-mine", "address", 2)).toEqual({ value: "ok" });
    expect(await ask("COOP_STATS/writeDataPoint", {})).toEqual({});
  });
});
