import { DurableObject } from "cloudflare:workers";
import { partOf } from "../src/front-place";
import { isFrontSide, type FrontReply, type FrontSide, type FrontWinReply } from "../src/shared-front";
import { FrontBook } from "./front-book";
import { originAllowed, requestOrigin } from "./origins";
import {
  RateLimit,
  addCounts,
  batchProblem,
  emptyCounts,
  isTallyKey,
  ratesFrom,
  tallyBadge,
  tallyKeys,
  type TallyBatch,
  type TallyCounts,
  type WarOfficeReply,
} from "../src/war-tally";

// The War Office: one SQLite-backed object adds up every battle's counts
// (src/war-tally.ts). Free-plan friendly: a POST writes two rows (the totals
// and this minute's bucket), and GETs are served from a 30 s copy kept in
// each Worker isolate, so visitors' polling rarely reaches the object.
export interface WarOfficeEnv {
  WAR_OFFICE: DurableObjectNamespace<WarOffice>;
  COOP_ORIGIN?: string;
}
export const localOrigins = new Set(["http://127.0.0.1:5173", "http://localhost:5173", "http://127.0.0.1:4173", "http://localhost:4173"]);
const cacheMs = 30_000;
const keepMinutes = 15;
// One browser sends once a minute per open battle; a few tabs behind one
// address (a household, a school) still fit. The whole war takes at most
// this many batches a minute, which keeps a flood inside the free plan.
const perAddress = new RateLimit(6, 60_000);
const perMinuteOverall = 600;
// The shared front (worker/front.ts). A battle lasts minutes, so a household
// playing side by side stays well under these, and one person making wins up
// can nudge the line but not run it.
const winsPerAddress = [new RateLimit(6, 10 * 60_000), new RateLimit(60, 24 * 60 * 60_000)],
  winsOverall = new RateLimit(240, 60_000);

let cached: { at: number; body: string } | undefined;

function cors(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

/** The totals as JSON from the 30 s isolate copy; a failing object falls back to the last copy, however old. */
async function cachedTotals(env: WarOfficeEnv): Promise<string | undefined> {
  const now = Date.now();
  if (!cached || now - cached.at > cacheMs) {
    try {
      cached = { at: now, body: JSON.stringify(await env.WAR_OFFICE.getByName("war").totals()) };
    } catch {
      /* keep the last copy, if any */
    }
  }
  return cached?.body;
}

/**
 * GET /war-office/badge?count=shells: shields.io endpoint JSON for the README.
 * Open to any origin (shields fetches it from its own servers) and read-only.
 * Always answers 200 with a badge, saying "unavailable" when the object fails.
 */
async function badgeResponse(url: URL, env: WarOfficeEnv): Promise<Response> {
  const count = url.searchParams.get("count");
  const key = isTallyKey(count) ? count : "shells";
  const body = await cachedTotals(env);
  let totals;
  try {
    totals = body ? (JSON.parse(body) as WarOfficeReply).totals : undefined;
  } catch {
    totals = undefined;
  }
  const badge = tallyBadge(totals, key);
  return new Response(JSON.stringify(badge), {
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": `public, max-age=${badge.isError ? 60 : 300}`,
    },
  });
}

/** Handles /war-office and /war-office/badge; returns null for any other path. */
export async function warOfficeRequest(request: Request, env: WarOfficeEnv): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname === "/war-office/badge") {
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    return badgeResponse(url, env);
  }
  if (url.pathname !== "/war-office") return null;
  const origin = requestOrigin(request) ?? "";
  const allowed = env.COOP_ORIGIN ? originAllowed(env.COOP_ORIGIN, origin) : localOrigins.has(origin);
  if (!allowed) return new Response("Origin not allowed", { status: 403 });
  const headers = cors(origin);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  const office = env.WAR_OFFICE.getByName("war");
  if (request.method === "GET") {
    // A failing object still answers from the last copy, however old; else 503.
    const body = await cachedTotals(env);
    if (!body) return new Response("War Office unavailable", { status: 503, headers });
    return new Response(body, { headers: { ...headers, "Content-Type": "application/json", "Cache-Control": "public, max-age=30" } });
  }
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers });
  if (Number(request.headers.get("Content-Length") ?? 0) > 1024) return new Response("Too large", { status: 413, headers });
  const text = await request.text();
  if (text.length > 1024) return new Response("Too large", { status: 413, headers });
  let batch: TallyBatch;
  try {
    batch = JSON.parse(text);
  } catch {
    return new Response("Not JSON", { status: 400, headers });
  }
  const problem = batchProblem(batch);
  if (problem) return new Response(problem, { status: 422, headers });
  let status: 204 | 429;
  try {
    status = await office.add(batch.counts, request.headers.get("CF-Connecting-IP") ?? "local");
  } catch {
    return new Response("War Office unavailable", { status: 503, headers });
  }
  return new Response(status === 204 ? null : "Too many reports; try again later", { status, headers });
}

type Row = Record<TallyKey, number>;
type TallyKey = (typeof tallyKeys)[number];
const columns = tallyKeys.join(", ");
const params = tallyKeys.map(() => "?").join(", ");
const increments = tallyKeys.map((k) => `${k} = ${k} + ?`).join(", ");

export class WarOffice extends DurableObject<WarOfficeEnv> {
  private minuteBatches = { minute: 0, n: 0 };
  private readonly book: FrontBook;
  constructor(ctx: DurableObjectState, env: WarOfficeEnv) {
    super(ctx, env);
    const cols = tallyKeys.map((k) => `${k} INTEGER NOT NULL DEFAULT 0`).join(", ");
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS totals (id INTEGER PRIMARY KEY CHECK (id = 1), ${cols})`);
    ctx.storage.sql.exec(`INSERT OR IGNORE INTO totals (id) VALUES (1)`);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS minutes (minute INTEGER PRIMARY KEY, ${cols})`);
    this.book = new FrontBook(ctx.storage.sql);
  }

  totals(): WarOfficeReply {
    const now = Date.now();
    const totals = this.ctx.storage.sql.exec<Row>(`SELECT ${columns} FROM totals WHERE id = 1`).one();
    const minutes = this.ctx.storage.sql
      .exec<Row & { minute: number }>(`SELECT minute, ${columns} FROM minutes ORDER BY minute`)
      .toArray()
      .map(({ minute, ...counts }) => ({ minute, counts: counts as TallyCounts }));
    return { totals: addCounts(emptyCounts(), totals), perSecond: ratesFrom(minutes, now), at: now };
  }

  /** Adds a checked batch; 204 when added, 429 when a limit refused it. */
  add(counts: TallyCounts, address: string, trusted = false): 204 | 429 {
    const now = Date.now(),
      minute = Math.floor(now / 60_000);
    if (!trusted) {
      if (this.minuteBatches.minute !== minute) this.minuteBatches = { minute, n: 0 };
      if (this.minuteBatches.n >= perMinuteOverall || !perAddress.take(address, now)) return 429;
      this.minuteBatches.n++;
    }
    const values = tallyKeys.map((k) => Math.max(0, Math.floor(counts[k] ?? 0)));
    this.ctx.storage.sql.exec(`UPDATE totals SET ${increments} WHERE id = 1`, ...values);
    this.ctx.storage.sql.exec(
      `INSERT INTO minutes (minute, ${columns}) VALUES (?, ${params}) ON CONFLICT (minute) DO UPDATE SET ${increments}`,
      minute,
      ...values,
      ...values,
    );
    this.ctx.storage.sql.exec(`DELETE FROM minutes WHERE minute < ?`, minute - keepMinutes);
    return 204;
  }

  /** A co-op room's counts: the room ran the battle itself, so no client limits apply. */
  addFromRoom(counts: TallyCounts): void {
    this.add(counts, "room", true);
  }

  /** The shared front as it stands. */
  front(): FrontReply {
    return this.book.read(Date.now());
  }

  /** A battle a player says he won alone; "no such part" and "too many" change nothing. */
  win(map: string, side: FrontSide, address: string): FrontWinReply | "no such part" | "too many" {
    const now = Date.now(),
      part = partOf({ id: map });
    if (!part || !isFrontSide(side)) return "no such part";
    if (!winsPerAddress.every((limit) => limit.take(address, now)) || !winsOverall.take("all", now)) return "too many";
    return this.book.win(part, side, now);
  }

  /** A battle won online: the room fought it itself, so no limits apply. */
  winFromRoom(map: string, side: FrontSide): void {
    const part = partOf({ id: map });
    if (part && isFrontSide(side)) this.book.win(part, side, Date.now());
  }
}
