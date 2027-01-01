import { DatabaseSync } from "node:sqlite";
import { expect, it, vi } from "vitest";
import { fairPlayRules } from "../src/coop/fair-play";
import { battleSetup } from "../src/coop/protocol";
import { runExpiryMs } from "../src/net/room-cap";
import { trainingCourseRevision } from "../src/training-leaderboard";
import { TrainingBoard } from "./leaderboard";
import { oldCodeSweeps, oldCodesRequest } from "./old-codes";
import { codesOf, withPlayerCodes } from "./player-codes";
import { SquadLobby } from "./squad-lobby";
import { testRoom } from "./test-room";

// Codes made from players' addresses: with a key, and gone when they have done their work.
vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));

const hour = 3_600_000,
  ip = "203.0.113.9";
function storage(db = new DatabaseSync(":memory:")) {
  const exec = (query: string, ...values: (string | number | null)[]) => {
    const rows = db.prepare(query).all(...values);
    return { toArray: () => rows.map((row) => ({ ...row })), one: () => ({ ...rows[0] }) };
  };
  const kept = {
    alarm: null as number | null,
    sql: { exec },
    getAlarm: async () => kept.alarm,
    setAlarm: async (at: number) => void (kept.alarm = at),
    deleteAlarm: async () => void (kept.alarm = null),
  };
  return { db, kept, all: (table: string) => db.prepare(`SELECT * FROM ${table}`).all() };
}

it("sends a room the player's codes in place of his address, and believes nobody else's word for them", async () => {
  const lobby = new SquadLobby({ storage: storage().kept } as never, {} as never),
    env = { SQUAD_LOBBY: { getByName: () => lobby } } as never,
    room = "pb-abcdefghjkmn";
  const forged = { "X-Player-Code": "forged", "X-Player-Runner": "forged" };
  const nobody = await withPlayerCodes(new Request("https://x/coop/r", { headers: forged }), env, room);
  expect(codesOf(nobody)).toEqual({});
  const request = new Request("https://x/coop/r", { headers: { ...forged, "CF-Connecting-IP": ip } });
  const codes = codesOf(await withPlayerCodes(request, env, room));
  expect(codes.address).toMatch(/^[0-9a-f]{16}$/);
  // The same leader in every room, and only there.
  const elsewhere = codesOf(await withPlayerCodes(request, env, "sq-abcdefghjkmn"));
  expect(elsewhere).toEqual({ runner: codes.runner });
  expect(codes.runner).not.toBe(codes.address);
});

it("keeps one key through restarts, and no two objects the same", () => {
  const store = storage(),
    start = (s = store) => new SquadLobby({ storage: s.kept } as never, {} as never).codeSecret();
  expect(start()).toMatch(/^[0-9a-f]{64}$/);
  expect(start()).toBe(start());
  expect(start(storage())).not.toBe(start());
});

it("forgets who led a battle that stopped without a word", async () => {
  const store = storage(),
    lobby = new SquadLobby({ storage: store.kept } as never, {} as never),
    now = Date.now();
  store.db.exec(`UPDATE clearing SET due = NULL, times = 0`);
  lobby.claimRun("pb-bcdefghjkmnp", "code", now);
  await vi.waitFor(() => expect(store.kept.alarm).toBe(now + runExpiryMs));
  store.kept.alarm = null;
  await lobby.tidy(now + runExpiryMs);
  expect(store.all("running")).toEqual([]);
  expect(store.kept.alarm).toBeNull();
});

// What Cloudflare's SQL binding refuses: a dataset without its full name, and no first day.
// https://developers.cloudflare.com/analytics/sql-api/errors/#invalid-sql
function analytics(rows: Record<string, unknown>[], lost: (ask: number) => boolean = () => false) {
  let asked = 0;
  return async ({ query, params }: { query: string; params?: Record<string, unknown> }) => {
    if (!/FROM events\.analyticsEngine\.\w+ /.test(query)) throw Error("Input was invalid: bare dataset name");
    if (!/timestamp >= \$from/.test(query) || Number.isNaN(Date.parse(String(params?.from))))
      throw Error("Input was invalid: no lower bound");
    if (lost(asked++)) return { data: [] };
    return { data: /GROUP BY/.test(query) ? rows : [{ records: 40 }] };
  };
}

it("clears the bans from before the key, a few times over, and says how it went", async () => {
  const store = storage(),
    held = new Set(["pb-abcdefghjkmn"]);
  const COOP_ROOMS = {
    getByName: (room: string) => ({
      clearOldBans: async () => {
        if (room === "pb-broken") throw Error("gone");
        return held.delete(room);
      },
    }),
  };
  // The first answers come from a copy without the rows.
  const query = vi.fn(analytics([{ room: "pb-abcdefghjkmn" }, { room: "pb-broken" }, { room: "" }], (ask) => ask < 4));
  const lobby = new SquadLobby({ storage: store.kept } as never, { ANALYTICS_SQL: { query }, COOP_ROOMS } as never);
  await vi.waitFor(() => expect(store.kept.alarm).not.toBeNull());
  for (let i = 0; i < 20 && store.kept.alarm !== null; i++) {
    const at = store.kept.alarm;
    store.kept.alarm = null;
    await lobby.tidy(at);
  }
  expect(store.kept.alarm).toBeNull();
  expect(held.size).toBe(0);
  const went = lobby.oldCodes()!;
  expect(went.left).toBe(0);
  expect(went.told).toHaveLength(oldCodeSweeps.times);
  expect(went.told[0]).toEqual({ records: 40, battles: 3, unnamed: 1, cleared: 1, failed: 1, refused: 0 });
  expect(went.told[1].cleared).toBe(0);
  // Restarting doesn't begin it again.
  new SquadLobby({ storage: store.kept } as never, {} as never);
  expect(store.all("clearing")).toHaveLength(1);
  expect(store.kept.alarm).toBeNull();
  // An object still on its old code can't say.
  const reply = await oldCodesRequest(
    new Request("https://x/old-codes"),
    { SQUAD_LOBBY: { getByName: () => lobby }, TRAINING_BOARD: { getByName: () => ({}) } } as never,
    trainingCourseRevision,
  );
  expect(await reply!.json()).toEqual({ battles: went, training: null });
});

it("says so when Cloudflare refuses every question", async () => {
  const store = storage();
  const query = async () => {
    throw Error("Input was invalid");
  };
  const lobby = new SquadLobby({ storage: store.kept } as never, { ANALYTICS_SQL: { query } } as never);
  await lobby.tidy(Date.now() + 1);
  expect(lobby.oldCodes()!.told[0]).toMatchObject({ records: 0, refused: 10 });
});

it("clears the Training board's old codes at once, and each new one after an hour", async () => {
  const boards = new Map<string, ReturnType<typeof storage>>();
  const open = (course: string) => {
    if (!boards.has(course)) boards.set(course, storage());
    return new TrainingBoard({ storage: boards.get(course)!.kept } as never, { TRAINING_BOARD: { getByName: open } } as never);
  };
  for (const course of ["2026-12-05", trainingCourseRevision]) {
    const old = storage();
    old.db.exec(`CREATE TABLE posts (address TEXT NOT NULL, at INTEGER NOT NULL); INSERT INTO posts VALUES ('old', ${Date.now()})`);
    boards.set(course, old);
  }
  const board = open(trainingCourseRevision),
    now = Date.now();
  await board.alarm();
  for (const store of boards.values()) {
    expect(store.all("posts")).toEqual([]);
    expect(store.all("uncleared")).toEqual([]);
  }
  boards.get(trainingCourseRevision)!.db.exec(`INSERT INTO posts VALUES ('a', ${now}), ('b', ${now + 1000})`);
  expect(board.oldCodes()).toEqual({ boards: 0, overdue: 0 });
  await board.tidy(now + hour);
  expect(boards.get(trainingCourseRevision)!.all("posts")).toHaveLength(1);
  expect(boards.get(trainingCourseRevision)!.kept.alarm).toBe(now + 1000 + hour);
});

it("keeps a player voted out of a battle away for half an hour, then forgets him", async () => {
  const room = await testRoom("pb-cdefghjkmnpr");
  try {
    const now = Date.now();
    room.store.set("removed", [["old", 1]]);
    room.store.set("bans", [
      ["code", now + fairPlayRules.removedMs],
      ["over", now - 1],
    ]);
    await room.inner.alarm();
    expect(room.store.get("bans")).toEqual([["code", now + fairPlayRules.removedMs]]);
    const banned = await room.join(battleSetup("railhead"), {}, "rifleman", { address: "code" });
    expect(banned.error).toMatch(/voted you out/);
    vi.spyOn(Date, "now").mockReturnValue(now + fairPlayRules.removedMs);
    await room.inner.alarm();
    expect(room.store.has("bans")).toBe(false);
    expect(await room.inner.clearOldBans()).toBe(true);
    expect(await room.inner.clearOldBans()).toBe(false);
    expect(room.store.has("removed")).toBe(false);
  } finally {
    vi.restoreAllMocks();
    room.stop();
  }
}, 60_000);
