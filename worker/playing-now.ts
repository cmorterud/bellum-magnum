import { DurableObject } from "cloudflare:workers";
import { keepAnswerMs, type Kept } from "./health-kept";
import { joinMail, type JoinMailEnv } from "./join-mail";
import { callerAddress, overLimit } from "./limits";
import { isTestRun } from "../src/test-run";
import { originAllowed, requestOrigin } from "./origins";
import { ownerAllowed } from "./owner-only";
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
// only the owner (worker/owner-only.ts) may read the count, at /health/playing
// and /health/playing/data: under /health, so that one sign-in guards both pages.
export interface PlayingEnv extends JoinMailEnv {
  PLAYING_NOW: DurableObjectNamespace<PlayingNow>;
  COOP_ORIGIN?: string;
  // Cloudflare's rate limiter (wrangler.jsonc "ratelimits"); missing in unit tests.
  PLAYING_LIMIT?: globalThis.RateLimit;
}
const localOrigins = new Set(["http://127.0.0.1:5173", "http://localhost:5173", "http://127.0.0.1:4173", "http://localhost:4173"]);
// A page beats once a minute, plus once per battle begun and page closed;
// a household behind one address still fits.
const perAddress = new RateLimit(30, 60_000);
/** The most battles kept, all of them in memory. */
export const maxBattles = 5_000;
/** Rows written in a day, of the 100,000 the free plan gives everything here: the rest is the co-op rooms'. */
export const maxRowsWritten = 30_000;

/** Handles /playing-now, /health/playing and its old address /playing; returns null for any other path. */
export async function playingRequest(request: Request, env: PlayingEnv, allowed = ownerAllowed): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname === playingPath) return beatRequest(request, env);
  if (/^\/playing(\/|\/data)?$/.test(url.pathname))
    return new Response(null, { status: 302, headers: { Location: `/health${url.pathname}${url.search}`, "Cache-Control": "no-store" } });
  const data = url.pathname === "/health/playing/data";
  if (!data && url.pathname !== "/health/playing" && url.pathname !== "/health/playing/") return null;
  if (!(await allowed(request))) return new Response("This page is private.", { status: 403, headers: { "Cache-Control": "no-store" } });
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
  const address = callerAddress(request);
  if (!perAddress.take(address, Date.now()) || (await overLimit(env.PLAYING_LIMIT, `playing:${address}`)))
    return new Response("Too many beats", { status: 429, headers });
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
  // Our own tests get a yes and leave nothing.
  if (isTestRun(request.headers.get("User-Agent") ?? "")) return new Response(null, { status: 204, headers });
  try {
    await env.PLAYING_NOW.getByName("now").beat(beat as PlayingBeat);
  } catch {
    return new Response("Not counted", { status: 503, headers });
  }
  return new Response(null, { status: 204, headers });
}

type Battle = { battle: string; visit: string; kind: PlayingKind; map: string; mode: string; first: number; seen: number; gone: number };
const online = ({ kind }: { kind: PlayingKind }) => kind === "coop" || kind === "public";
const dayMs = 24 * 60 * 60_000;

/**
 * Every battle is held in memory and only written to storage: Cloudflare counts
 * each row a query looks at against the day's allowance, which the co-op rooms
 * share, and reading them back for every beat would use it up on a busy day.
 */
export class PlayingNow extends DurableObject<PlayingEnv> {
  private readonly battles: Map<string, Battle>;
  private written = { day: 0, rows: 0 };

  constructor(ctx: DurableObjectState, env: PlayingEnv) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS battles (battle TEXT PRIMARY KEY, visit TEXT NOT NULL, kind TEXT NOT NULL,
      map TEXT NOT NULL, mode TEXT NOT NULL, first INTEGER NOT NULL, seen INTEGER NOT NULL, gone INTEGER NOT NULL)`);
    const kept = ctx.storage.sql.exec<Battle>(`SELECT battle, visit, kind, map, mode, first, seen, gone FROM battles`).toArray();
    this.battles = new Map(kept.map((b) => [b.battle, b]));
  }

  async beat(beat: PlayingBeat, now = Date.now()): Promise<void> {
    const gone = beat.gone ? 1 : 0,
      known = this.battles.get(beat.battle);
    if (known) {
      if (known.visit !== beat.visit) return;
      Object.assign(known, { seen: now, gone });
      if (this.mayWrite(1, now))
        this.ctx.storage.sql.exec(`UPDATE battles SET seen = ?, gone = ? WHERE battle = ?`, now, gone, beat.battle);
      return;
    }
    this.forget(now);
    if (this.battles.size >= maxBattles) return;
    const newcomer = online(beat) && !gone && ![...this.battles.values()].some((b) => b.visit === beat.visit && online(b));
    const { battle, visit, kind, map, mode } = beat;
    this.battles.set(battle, { battle, visit, kind, map, mode, first: now, seen: now, gone });
    // The row and its key.
    if (this.mayWrite(2, now))
      this.ctx.storage.sql.exec(
        `INSERT INTO battles (battle, visit, kind, map, mode, first, seen, gone) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        battle,
        visit,
        kind,
        map,
        mode,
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
    if (this.battles.size) await this.ctx.storage.setAlarm(Math.min(...[...this.battles.values()].map((b) => b.seen)) + keepPlayingMs);
  }

  /** Past the day's share of writes the count goes on in memory only. */
  private mayWrite(rows: number, now: number) {
    const day = Math.floor(now / dayMs);
    if (day !== this.written.day) this.written = { day, rows: 0 };
    if (this.written.rows + rows > maxRowsWritten) return false;
    this.written.rows += rows;
    return true;
  }

  private forget(now: number) {
    for (const [battle, { seen }] of this.battles)
      if (seen <= now - keepPlayingMs) {
        this.battles.delete(battle);
        this.ctx.storage.sql.exec(`DELETE FROM battles WHERE battle = ?`, battle);
      }
  }

  /** The health page's last answers (worker/health-kept.ts), so that every copy of the Worker shares them. */
  async healthKept(now = Date.now()): Promise<Kept[]> {
    const all = await this.ctx.storage.list<Kept>({ prefix: "health " });
    const old = [...all].filter(([, k]) => Math.max(k.at, k.refused?.at ?? 0) <= now - keepAnswerMs).map(([key]) => key);
    if (old.length) await this.ctx.storage.delete(old);
    return [...all.values()].filter((k) => !old.includes(`health ${k.name}`));
  }
  async keepHealth(kept: Kept): Promise<void> {
    await this.ctx.storage.put(`health ${kept.name}`, kept);
  }

  /** `since`: when the reader's day began. */
  report(since: number, now = Date.now()): PlayingReply {
    this.forget(now);
    const from = Number.isFinite(since) && since > 0 ? since : now - dayMs,
      all = [...this.battles.values()];
    // Newest battle first: a visit still listed in the battle it just left counts in the new one.
    const seen = new Set<string>();
    const here = all
      .filter((b) => b.seen > now - stillPlayingMs && !b.gone)
      .sort((a, b) => b.first - a.first)
      .filter(({ visit }) => !seen.has(visit) && seen.add(visit));
    const today = all.filter((b) => b.seen >= from);
    const count = (of: Battle[]) => ({
      people: new Set(of.map((b) => b.visit)).size,
      battles: of.filter((b) => b.kind !== "practice").length,
    });
    return {
      at: now,
      now: here.map(({ kind, map, mode, first }) => ({ kind, map, mode, since: first })),
      today: {
        ...count(today),
        maps: [...new Set(today.map((b) => b.map))]
          .map((map) => ({ map, ...count(today.filter((b) => b.map === map)) }))
          .sort((a, b) => b.people - a.people || b.battles - a.battles || (a.map < b.map ? -1 : 1)),
      },
      last: all.reduce<number | null>((last, b) => Math.max(last ?? 0, b.seen), null),
    };
  }
}
