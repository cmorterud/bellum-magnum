import { DurableObject } from "cloudflare:workers";
import { joinMail, type JoinMailEnv } from "./join-mail";
import { callerAddress } from "./limits";
import { originAllowed, requestOrigin } from "./origins";
import { ownerAllowed, type OwnerEnv } from "./owner-only";
import { playingPage } from "./playing-page";
import {
  beatProblem,
  keepPlayingMs,
  maxBeatBytes,
  playingPath,
  stillPlayingMs,
  type PlayingBeat,
  type PlayingKind,
  type PlayingReply,
} from "../src/playing-now";
import { RateLimit } from "../src/war-tally";

// Who is playing now (src/playing-now.ts). Anyone's page may POST a beat;
// only the owner, signed in through Cloudflare Access (worker/owner-only.ts),
// may read the count, at /playing and /playing/data.
export interface PlayingEnv extends OwnerEnv, JoinMailEnv {
  PLAYING_NOW: DurableObjectNamespace<PlayingNow>;
  COOP_ORIGIN?: string;
}
const localOrigins = new Set(["http://127.0.0.1:5173", "http://localhost:5173", "http://127.0.0.1:4173", "http://localhost:4173"]);
// A page beats once a minute, plus once per battle begun and page closed;
// a household behind one address still fits.
const perAddress = new RateLimit(30, 60_000);
/** The most battles kept: a flood stops being counted before it costs anything. */
export const maxBattles = 20_000;

/** Handles /playing-now, /playing and /playing/data; returns null for any other path. */
export async function playingRequest(request: Request, env: PlayingEnv, allowed = ownerAllowed): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname === playingPath) return beatRequest(request, env);
  const data = url.pathname === "/playing/data";
  if (!data && url.pathname !== "/playing" && url.pathname !== "/playing/") return null;
  // The same words whether it isn't switched on or the visitor isn't the owner.
  if (!(await allowed(request, env)))
    return new Response("This page is private.", { status: 403, headers: { "Cache-Control": "no-store" } });
  if (request.method !== "GET") return new Response("Method not allowed", { status: 405 });
  if (!data) return playingPage();
  const headers = { "Cache-Control": "no-store" };
  try {
    const since = Number(url.searchParams.get("since"));
    return Response.json(await env.PLAYING_NOW.getByName("now").report(since), { headers });
  } catch {
    return new Response("The count is unavailable", { status: 503, headers });
  }
}

async function beatRequest(request: Request, env: PlayingEnv): Promise<Response> {
  const origin = requestOrigin(request) ?? "";
  if (!(env.COOP_ORIGIN ? originAllowed(env.COOP_ORIGIN, origin) : localOrigins.has(origin)))
    return new Response("Origin not allowed", { status: 403 });
  const headers = { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers });
  if (Number(request.headers.get("Content-Length") ?? 0) > maxBeatBytes) return new Response("Too large", { status: 413, headers });
  if (!perAddress.take(callerAddress(request), Date.now())) return new Response("Too many beats", { status: 429, headers });
  const body = await request.text();
  if (body.length > maxBeatBytes) return new Response("Too large", { status: 413, headers });
  let beat: unknown;
  try {
    beat = JSON.parse(body);
  } catch {
    return new Response("Not JSON", { status: 400, headers });
  }
  const problem = beatProblem(beat);
  if (problem) return new Response(problem, { status: 422, headers });
  try {
    await env.PLAYING_NOW.getByName("now").beat(beat as PlayingBeat);
  } catch {
    return new Response("Not counted", { status: 503, headers });
  }
  return new Response(null, { status: 204, headers });
}

type Battle = { visit: string; kind: PlayingKind; map: string; mode: string; first: number };

export class PlayingNow extends DurableObject<PlayingEnv> {
  constructor(ctx: DurableObjectState, env: PlayingEnv) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS battles (battle TEXT PRIMARY KEY, visit TEXT NOT NULL, kind TEXT NOT NULL,
      map TEXT NOT NULL, mode TEXT NOT NULL, first INTEGER NOT NULL, seen INTEGER NOT NULL, gone INTEGER NOT NULL)`);
  }

  async beat(beat: PlayingBeat, now = Date.now()): Promise<void> {
    const sql = this.ctx.storage.sql,
      gone = beat.gone ? 1 : 0;
    const known = sql.exec(`SELECT 1 FROM battles WHERE battle = ?`, beat.battle).toArray().length > 0;
    if (known) {
      sql.exec(`UPDATE battles SET seen = ?, gone = ? WHERE battle = ? AND visit = ?`, now, gone, beat.battle, beat.visit);
      return;
    }
    const online = beat.kind === "coop" || beat.kind === "public";
    const newcomer =
      online && !gone && !sql.exec(`SELECT 1 FROM battles WHERE visit = ? AND kind IN ('coop', 'public')`, beat.visit).toArray().length;
    this.forget(now);
    if (sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM battles`).one().n >= maxBattles) return;
    sql.exec(
      `INSERT INTO battles (battle, visit, kind, map, mode, first, seen, gone) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      beat.battle,
      beat.visit,
      beat.kind,
      beat.map,
      beat.mode,
      now,
      now,
      gone,
    );
    // The last visitor for a while is forgotten on time too.
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + keepPlayingMs);
    if (newcomer) await joinMail(this.env, this.ctx.storage, beat, this.report(now, now).now.length, now);
  }

  async alarm(): Promise<void> {
    await this.tidy(Date.now());
  }

  /** Forgets what is two days old and comes back when the next battle will be. */
  async tidy(now: number): Promise<void> {
    this.forget(now);
    const oldest = this.ctx.storage.sql.exec<{ seen: number | null }>(`SELECT MIN(seen) AS seen FROM battles`).one().seen;
    if (oldest !== null) await this.ctx.storage.setAlarm(oldest + keepPlayingMs);
  }

  private forget(now: number) {
    this.ctx.storage.sql.exec(`DELETE FROM battles WHERE seen <= ?`, now - keepPlayingMs);
  }

  /** `since`: when the reader's day began. */
  report(since: number, now = Date.now()): PlayingReply {
    this.forget(now);
    const sql = this.ctx.storage.sql;
    const from = Number.isFinite(since) && since > 0 ? since : now - 24 * 60 * 60_000;
    // Newest battle first: a visit still listed in the battle it just left counts in the new one.
    const seen = new Set<string>();
    const here = sql
      .exec<Battle>(
        `SELECT visit, kind, map, mode, first FROM battles WHERE seen > ? AND gone = 0 ORDER BY first DESC`,
        now - stillPlayingMs,
      )
      .toArray()
      .filter(({ visit }) => !seen.has(visit) && seen.add(visit));
    const count = `COUNT(DISTINCT visit) AS people, COALESCE(SUM(kind != 'practice'), 0) AS battles FROM battles WHERE seen >= ?`;
    return {
      at: now,
      now: here.map(({ kind, map, mode, first }) => ({ kind, map, mode, since: first })),
      today: {
        ...sql.exec<{ people: number; battles: number }>(`SELECT ${count}`, from).one(),
        maps: sql
          .exec<{ map: string; people: number; battles: number }>(
            `SELECT map, ${count} GROUP BY map ORDER BY people DESC, battles DESC, map`,
            from,
          )
          .toArray(),
      },
      last: sql.exec<{ last: number | null }>(`SELECT MAX(seen) AS last FROM battles`).one().last,
    };
  }
}
