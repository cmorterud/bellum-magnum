import { DatabaseSync } from "node:sqlite";
import { expect, it, vi } from "vitest";
import { fairPlayRules } from "../src/coop/fair-play";
import { battleSetup } from "../src/coop/protocol";
import { runExpiryMs } from "../src/net/room-cap";
import { TrainingBoard } from "./leaderboard";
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
  lobby.claimRun("pb-bcdefghjkmnp", "code", now);
  await vi.waitFor(() => expect(store.kept.alarm).toBe(now + runExpiryMs));
  store.kept.alarm = null;
  await lobby.tidy(now + runExpiryMs);
  expect(store.all("running")).toEqual([]);
  expect(store.kept.alarm).toBeNull();
});

it("forgets each code on the Training board after an hour", async () => {
  const store = storage(),
    board = new TrainingBoard({ storage: store.kept } as never, {} as never),
    now = Date.now();
  store.db.exec(`INSERT INTO posts VALUES ('a', ${now}), ('b', ${now + 1000})`);
  await board.tidy(now + hour);
  expect(store.all("posts")).toHaveLength(1);
  expect(store.kept.alarm).toBe(now + 1000 + hour);
});

it("keeps a player voted out of a battle away for half an hour, then forgets him", async () => {
  const room = await testRoom("pb-cdefghjkmnpr");
  try {
    const now = Date.now();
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
  } finally {
    vi.restoreAllMocks();
    room.stop();
  }
}, 60_000);
