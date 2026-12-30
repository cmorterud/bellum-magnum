import { DurableObject } from "cloudflare:workers";
import { originAllowed, requestOrigin } from "./origins";
import { callerAddress, overLimit } from "./limits";
import { clearOldCodes, oldCodeSweeps, type OldCodesEnv } from "./old-codes";
import { ownSecret } from "./player-codes";
import { battleRotation, battleSetup, coopSquadSeats, coopTeamSize, roomSeats } from "../src/coop/protocol";
import { loadRoomBattle } from "../src/coop/room-battle";
import { maxRooms, runExpiryMs, runVerdict, type RunRow, type RunVerdict } from "../src/net/room-cap";
import {
  isBattleRoom,
  newBattleRoom,
  openBattles,
  openSquads,
  pickBattle,
  readBattleListing,
  readListing,
  squadListingMs,
  type BattleListing,
  type BattleMatch,
  type SquadList,
  type SquadListing,
} from "../src/coop/squads";

// The quick-join list of open squads. One SQLite-backed object holds a row per
// listed room; rooms report on change and once a minute, and visitors read a
// 10 s copy kept in each Worker isolate, so the object sees few requests.
export interface LobbyEnv extends OldCodesEnv {
  SQUAD_LOBBY: DurableObjectNamespace<SquadLobby>;
  COOP_ORIGIN?: string;
  COOP_SQUADS?: string;
  // Rooms that may run a round at once (src/net/room-cap.ts; default 24).
  COOP_MAX_ROOMS?: string;
  // Cloudflare rate limiters (wrangler.jsonc "ratelimits"); missing in unit tests.
  COOP_JOIN_LIMIT?: RateLimit;
  COOP_STATS_LIMIT?: RateLimit;
}
const localOrigins = new Set(["http://127.0.0.1:5173", "http://localhost:5173", "http://127.0.0.1:4173", "http://localhost:4173"]);
const cacheMs = 4_000;
let cached: { at: number; body: string } | undefined;

/** Handles GET /coop-squads and GET /coop-battle; returns null for any other path. */
export async function lobbyRequest(request: Request, env: LobbyEnv): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname === "/coop-battle") return battleRequest(request, env);
  if (url.pathname !== "/coop-squads") return null;
  const origin = requestOrigin(request) ?? "";
  const allowed = env.COOP_ORIGIN ? originAllowed(env.COOP_ORIGIN, origin) : localOrigins.has(origin);
  if (!allowed) return new Response("Origin not allowed", { status: 403 });
  if (request.method !== "GET") return new Response("Method not allowed", { status: 405 });
  const headers = {
    "Access-Control-Allow-Origin": origin,
    Vary: "Origin",
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  };
  if (env.COOP_SQUADS?.trim().toLowerCase() === "off")
    return new Response(JSON.stringify({ squads: [], battles: [], at: Date.now() }), { headers });
  const now = Date.now();
  if (!cached || now - cached.at > cacheMs) {
    try {
      cached = { at: now, body: JSON.stringify(await env.SQUAD_LOBBY.getByName("lobby").list()) };
    } catch {
      /* keep the last copy, if any */
    }
  }
  if (!cached) return new Response("Squad list unavailable", { status: 503, headers });
  return new Response(cached.body, { headers });
}

// GET /coop-battle: the Play button's answer, a public battle with a free seat
// (or a new one), as { room, map }. Never cached: each answer reserves a seat.
async function battleRequest(request: Request, env: LobbyEnv): Promise<Response> {
  const origin = requestOrigin(request) ?? "";
  const allowed = env.COOP_ORIGIN ? originAllowed(env.COOP_ORIGIN, origin) : localOrigins.has(origin);
  if (!allowed) return new Response("Origin not allowed", { status: 403 });
  if (request.method !== "GET") return new Response("Method not allowed", { status: 405 });
  const headers = {
    "Access-Control-Allow-Origin": origin,
    Vary: "Origin",
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  };
  if (env.COOP_SQUADS?.trim().toLowerCase() === "off") return new Response("Public battles are closed today", { status: 503, headers });
  // Each answer counts a player into a battle, so it shares the join limit.
  if (await overLimit(env.COOP_JOIN_LIMIT, `join:${callerAddress(request)}`))
    return new Response("Too many tries from this address. Wait a minute.", { status: 429, headers });
  try {
    // Battles whose players voted this one out (src/coop/squads.ts removedFromRooms).
    const avoid = (new URL(request.url).searchParams.get("avoid") ?? "").split(",").filter(isBattleRoom).slice(0, 3);
    return new Response(JSON.stringify(await env.SQUAD_LOBBY.getByName("lobby").match(Date.now(), avoid)), { headers });
  } catch {
    return new Response("Matchmaking unavailable", { status: 503, headers });
  }
}

// A new public battle starts on one of the big fronts, a different one each day.
const openingBattles = battleRotation.slice(0, 4);
/** Seats on each battlefield of the rotation, worked out once per object. */
const battleSeats = new Map<string, number>();
async function seatsOn(map: string) {
  let seats = battleSeats.get(map);
  if (seats === undefined) {
    const setup = battleSetup(map as (typeof battleRotation)[number]);
    seats = roomSeats(setup, coopTeamSize((await loadRoomBattle(setup.map, setup.mode)).map));
    battleSeats.set(map, seats);
  }
  return seats;
}

export class SquadLobby extends DurableObject<LobbyEnv> {
  private readonly secret: string;

  constructor(ctx: DurableObjectState, env: LobbyEnv) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS squads (room TEXT PRIMARY KEY, map TEXT NOT NULL, side TEXT NOT NULL,
      players INTEGER NOT NULL, phase TEXT NOT NULL, updated INTEGER NOT NULL)`);
    // Rooms list their bot difficulty since 2026-12-13; older tables gain the column.
    try {
      ctx.storage.sql.exec(`ALTER TABLE squads ADD COLUMN difficulty TEXT`);
    } catch {
      /* already there */
    }
    // And whether they play a mission, since 2026-12-27.
    try {
      ctx.storage.sql.exec(`ALTER TABLE squads ADD COLUMN mission INTEGER`);
    } catch {
      /* already there */
    }
    // Public battles (since 2026-12-18): a row per pb- room, as it last reported.
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS battles (room TEXT PRIMARY KEY, map TEXT NOT NULL, players INTEGER NOT NULL,
      seats INTEGER NOT NULL, phase TEXT NOT NULL, updated INTEGER NOT NULL)`);
    // Battles list when their clock runs out since 2026-12-19 (the landing's battle list).
    try {
      ctx.storage.sql.exec(`ALTER TABLE battles ADD COLUMN ends INTEGER`);
    } catch {
      /* already there */
    }
    // Rooms running a round now (since 2026-12-20), for the cap on how many run at once.
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS running (room TEXT PRIMARY KEY, runner TEXT NOT NULL, updated INTEGER NOT NULL)`);
    // When to look for codes from before there was a key (worker/old-codes.ts), and how often still.
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS sweeps (due INTEGER NOT NULL, times INTEGER NOT NULL)`);
    const { value, fresh } = ownSecret(ctx.storage.sql);
    this.secret = value;
    if (fresh) {
      const due = Date.now() + oldCodeSweeps.afterMs;
      ctx.storage.sql.exec(`INSERT INTO sweeps (due, times) VALUES (?, ?)`, due, oldCodeSweeps.times);
      void ctx.storage.setAlarm(due);
    }
  }

  /** The key for players' codes (worker/player-codes.ts). For the Worker itself: it never leaves our server. */
  codeSecret(): string {
    return this.secret;
  }

  async alarm(): Promise<void> {
    await this.tidy(Date.now());
  }
  /** Forgets rooms that stopped without a word, and with them the code of whoever led them. */
  async tidy(now: number): Promise<void> {
    const { sql } = this.ctx.storage;
    const [sweep] = sql.exec<{ due: number; times: number }>(`SELECT due, times FROM sweeps`).toArray();
    if (sweep && sweep.due <= now) {
      // Counted first, so that one that fails is tried again an hour later and not for ever.
      if (sweep.times > 1) sql.exec(`UPDATE sweeps SET due = ?, times = ?`, now + oldCodeSweeps.everyMs, sweep.times - 1);
      else sql.exec(`DELETE FROM sweeps`);
      await clearOldCodes(this.env).catch((error) => console.warn("Old codes not cleared", error));
    }
    sql.exec(`DELETE FROM running WHERE updated <= ?`, now - runExpiryMs);
    await this.wake();
  }
  private async wake() {
    const { sql } = this.ctx.storage;
    const { at } = sql
      .exec<{ at: number | null }>(
        `SELECT MIN(at) AS at FROM (SELECT updated + ? AS at FROM running UNION ALL SELECT due FROM sweeps)`,
        runExpiryMs,
      )
      .toArray()[0];
    if (at !== null) await this.ctx.storage.setAlarm(at);
  }

  /**
   * A room asks to start a round: "ok" takes (or keeps) its place on the
   * running list, anything else refuses (src/net/room-cap.ts).
   */
  claimRun(room: string, runner: string, now = Date.now()): RunVerdict {
    this.ctx.storage.sql.exec(`DELETE FROM running WHERE updated < ?`, now - runExpiryMs);
    const rows = this.ctx.storage.sql.exec<RunRow>(`SELECT room, runner, updated FROM running`).toArray();
    const verdict = runVerdict(rows, room, runner, now, maxRooms(this.env.COOP_MAX_ROOMS));
    if (verdict === "ok")
      this.ctx.storage.sql.exec(
        `INSERT INTO running (room, runner, updated) VALUES (?, ?, ?) ON CONFLICT (room) DO UPDATE SET updated = excluded.updated`,
        room,
        runner,
        now,
      );
    if (verdict === "ok") void this.wake();
    return verdict;
  }

  /** A running room is still running. */
  renewRun(room: string, now = Date.now()): void {
    this.ctx.storage.sql.exec(`UPDATE running SET updated = ? WHERE room = ?`, now, room);
  }

  /** A room stopped: its place goes to the next squad. */
  endRun(room: string): void {
    this.ctx.storage.sql.exec(`DELETE FROM running WHERE room = ?`, room);
  }

  /**
   * A public battle for one more player, or a squad going in together. Each
   * answer counts them in at once, so several pressing Play together fill one battle (a new room
   * included) before the room itself reports them.
   */
  async match(now = Date.now(), avoid: readonly string[] = [], players = 1): Promise<BattleMatch> {
    this.ctx.storage.sql.exec(`DELETE FROM battles WHERE updated < ?`, now - squadListingMs);
    const rows = this.ctx.storage.sql
      .exec<BattleListing & { updated: number }>(`SELECT room, map, players, seats, phase, updated FROM battles`)
      .toArray();
    const found = pickBattle(rows, now, avoid, players);
    if (found) {
      this.ctx.storage.sql.exec(`UPDATE battles SET players = players + ? WHERE room = ?`, players, found.room);
      return { room: found.room, map: found.map };
    }
    const map = openingBattles[Math.floor(now / 86_400_000) % openingBattles.length];
    const room = newBattleRoom();
    this.ctx.storage.sql.exec(
      `INSERT INTO battles (room, map, players, seats, phase, updated) VALUES (?, ?, ?, ?, 'waiting', ?)`,
      room,
      map,
      players,
      await seatsOn(map),
      now,
    );
    return { room, map };
  }

  /** A public battle's state; null takes it off (nobody left). */
  reportBattle(room: string, listing: BattleListing | null): void {
    if (!listing) {
      this.ctx.storage.sql.exec(`DELETE FROM battles WHERE room = ?`, room);
      return;
    }
    const entry = readBattleListing(listing);
    if (!entry || entry.room !== room) return;
    this.ctx.storage.sql.exec(
      `INSERT OR REPLACE INTO battles (room, map, players, seats, phase, ends, updated) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      entry.room,
      entry.map,
      entry.players,
      entry.seats,
      entry.phase,
      entry.ends ?? null,
      Date.now(),
    );
  }

  list(): SquadList {
    const now = Date.now();
    this.ctx.storage.sql.exec(`DELETE FROM squads WHERE updated < ?`, now - squadListingMs);
    const rows = this.ctx.storage.sql
      .exec<Omit<SquadListing, "mission"> & { mission: number | null; updated: number }>(
        `SELECT room, map, side, players, phase, difficulty, mission, updated FROM squads`,
      )
      .toArray()
      .map(({ mission, ...row }) => (mission ? { ...row, mission: true as const } : row));
    this.ctx.storage.sql.exec(`DELETE FROM battles WHERE updated < ?`, now - squadListingMs);
    const battles = this.ctx.storage.sql
      .exec<BattleListing & { ends: number | null; updated: number }>(`SELECT room, map, players, seats, phase, ends, updated FROM battles`)
      .toArray()
      .map(({ ends, ...row }) => (ends ? { ...row, ends } : row));
    return { squads: openSquads(rows, coopSquadSeats, now), battles: openBattles(battles, now), at: now };
  }

  /** A room's current listing; null takes it off the list. */
  report(room: string, listing: SquadListing | null): void {
    if (!listing) {
      this.ctx.storage.sql.exec(`DELETE FROM squads WHERE room = ?`, room);
      return;
    }
    const entry = readListing(listing);
    if (!entry || entry.room !== room) return;
    this.ctx.storage.sql.exec(
      `INSERT OR REPLACE INTO squads (room, map, side, players, phase, difficulty, mission, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      entry.room,
      entry.map,
      entry.side,
      entry.players,
      entry.phase,
      entry.difficulty ?? null,
      entry.mission ? 1 : null,
      Date.now(),
    );
  }
}
