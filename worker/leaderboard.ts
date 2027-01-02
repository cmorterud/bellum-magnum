import { DurableObject } from "cloudflare:workers";
import { boardName } from "../src/soldier-name";
import { originAllowed, requestOrigin } from "./origins";
import { addressKey } from "../src/coop/fair-play";
import { ownSecret } from "./player-codes";
import { leaderboardSize, type BoardReply } from "../src/board-client";
import { hordeBoard, type HordeRun } from "../src/horde/board";
import { trainingBoard, type LeaderboardSubmission } from "../src/training-leaderboard";

// One SQLite-backed object per board and revision holds every browser's best run:
// the quickest through the shoot house, the longest in Last Trench.
// Free-tier friendly: one small table, a few rows read per request.
export interface BoardEnv {
  TRAINING_BOARD: DurableObjectNamespace<TrainingBoard>;
  COOP_ORIGIN?: string;
}
interface Kept {
  /** The object that keeps it. */
  object: string;
  longest: boolean;
  problem: (run: unknown) => string | null;
  /** What is kept beside the time. */
  beside: (run: never) => number[];
}
const boards: Record<string, Kept> = {
  [trainingBoard.path]: {
    object: trainingBoard.path.split("/").at(-1)!,
    longest: false,
    problem: trainingBoard.problem,
    beside: (run: LeaderboardSubmission) => run.splits,
  },
  [hordeBoard.path]: {
    object: hordeBoard.path.split("/").slice(-2).join(" "),
    longest: true,
    problem: hordeBoard.problem,
    beside: (run: HordeRun) => [run.rush, run.players],
  },
};
const localOrigins = new Set(["http://127.0.0.1:5173", "http://localhost:5173", "http://127.0.0.1:4173", "http://localhost:4173"]);
const perPlayerMs = 20_000;
const perAddressPerHour = 30;
const hour = 3_600_000;
// Courses whose boards nobody opens any more. They hold codes made without a
// key (worker/player-codes.ts), which this one has them clear once.
const oldCourses = ["2026-12-05"];

function cors(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

/** Handles /leaderboard/<board>/<revision>; returns null for any other path. */
export async function leaderboardRequest(request: Request, env: BoardEnv): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/leaderboard/")) return null;
  const origin = requestOrigin(request) ?? "";
  const allowed = env.COOP_ORIGIN ? originAllowed(env.COOP_ORIGIN, origin) : localOrigins.has(origin);
  if (!allowed) return new Response("Origin not allowed", { status: 403 });
  const headers = cors(origin);
  const kept = Object.hasOwn(boards, url.pathname) ? boards[url.pathname] : undefined;
  if (!kept) return new Response("Unknown course", { status: 404, headers });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "GET" && request.method !== "POST") return new Response("Method not allowed", { status: 405, headers });
  if (request.method === "POST" && Number(request.headers.get("Content-Length") ?? 0) > 2048)
    return new Response("Too large", { status: 413, headers });
  const reply = await env.TRAINING_BOARD.getByName(kept.object).fetch(request);
  const out = new Response(reply.body, reply);
  for (const [k, v] of Object.entries(headers)) out.headers.set(k, v);
  return out;
}

export class TrainingBoard extends DurableObject<BoardEnv> {
  private readonly secret: string;

  constructor(ctx: DurableObjectState, env: BoardEnv) {
    super(ctx, env);
    ctx.storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS runs (player TEXT PRIMARY KEY, name TEXT NOT NULL, ticks INTEGER NOT NULL, splits TEXT NOT NULL, at TEXT NOT NULL, posted INTEGER NOT NULL)`,
    );
    ctx.storage.sql.exec(`CREATE INDEX IF NOT EXISTS runs_ticks ON runs (ticks)`);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS posts (address TEXT NOT NULL, at INTEGER NOT NULL)`);
    const { value, fresh } = ownSecret(ctx.storage.sql);
    this.secret = value;
    // The old boards this one has still to clear.
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS uncleared (course TEXT PRIMARY KEY)`);
    if (fresh) {
      ctx.storage.sql.exec(`DELETE FROM posts`);
      for (const course of oldCourses) ctx.storage.sql.exec(`INSERT INTO uncleared (course) VALUES (?)`, course);
      void ctx.storage.setAlarm(Date.now());
    }
  }

  async alarm(): Promise<void> {
    await this.tidy(Date.now());
  }
  /** Opening an old board makes its key, which clears its codes: nothing is left for its alarm to do. */
  async cleared(): Promise<void> {
    this.ctx.storage.sql.exec(`DELETE FROM uncleared`);
    await this.ctx.storage.deleteAlarm();
  }
  /** Old boards still to clear, and codes here that have outlived their hour (worker/old-codes.ts). */
  oldCodes(): { boards: number; overdue: number } {
    const count = (query: string, ...values: number[]) => this.ctx.storage.sql.exec<{ n: number }>(query, ...values).one().n;
    return {
      boards: count(`SELECT COUNT(*) AS n FROM uncleared`),
      overdue: count(`SELECT COUNT(*) AS n FROM posts WHERE at <= ?`, Date.now() - 2 * hour),
    };
  }
  /** Deletes each address's code an hour after its post, when the limit no longer needs it. */
  async tidy(now: number): Promise<void> {
    for (const { course } of this.ctx.storage.sql.exec<{ course: string }>(`SELECT course FROM uncleared`).toArray()) {
      await this.env.TRAINING_BOARD.getByName(course).cleared();
      this.ctx.storage.sql.exec(`DELETE FROM uncleared WHERE course = ?`, course);
    }
    this.ctx.storage.sql.exec(`DELETE FROM posts WHERE at <= ?`, now - hour);
    const { at } = this.ctx.storage.sql.exec<{ at: number | null }>(`SELECT MIN(at) AS at FROM posts`).one();
    if (at !== null) await this.ctx.storage.setAlarm(at + hour);
  }
  private board(longest: boolean, player?: string): BoardReply {
    const order = longest ? "DESC" : "ASC",
      better = longest ? ">" : "<";
    const entries = this.ctx.storage.sql
      .exec<{ name: string; ticks: number; splits: string; at: string }>(
        `SELECT name, ticks, splits, at FROM runs ORDER BY ticks ${order}, at LIMIT ?`,
        leaderboardSize,
      )
      .toArray()
      .map((r) => ({ name: r.name, ticks: r.ticks, splits: JSON.parse(r.splits) as number[], at: r.at }));
    if (!player) return { entries };
    const mine = this.ctx.storage.sql
      .exec<{ ticks: number; at: string }>(`SELECT ticks, at FROM runs WHERE player = ?`, player)
      .toArray()[0];
    if (!mine) return { entries };
    // Ties go to whoever set the time first, matching the list order.
    const ahead = this.ctx.storage.sql
      .exec<{ n: number }>(
        `SELECT COUNT(*) AS n FROM runs WHERE ticks ${better} ? OR (ticks = ? AND at < ?)`,
        mine.ticks,
        mine.ticks,
        mine.at,
      )
      .one().n;
    return { entries, rank: ahead + 1, best: mine.ticks };
  }
  async fetch(request: Request) {
    const json = (body: unknown, status = 200) => Response.json(body, { status });
    const url = new URL(request.url);
    const { longest, problem: problemOf, beside } = boards[url.pathname];
    if (request.method === "GET") return json(this.board(longest, url.searchParams.get("player") ?? undefined));
    let entry: LeaderboardSubmission | HordeRun;
    try {
      entry = await request.json();
    } catch {
      return new Response("Not JSON", { status: 400 });
    }
    const problem = problemOf(entry);
    if (problem) return new Response(problem, { status: 422 });
    const name = boardName(entry.nameSeed);
    const now = Date.now(),
      address = await addressKey(request.headers.get("CF-Connecting-IP") ?? "local", "training-board", this.secret);
    this.ctx.storage.sql.exec(`DELETE FROM posts WHERE at < ?`, now - hour);
    const recent = this.ctx.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM posts WHERE address = ?`, address).one().n;
    if (recent >= perAddressPerHour) return new Response("Too many runs from this connection; try again later", { status: 429 });
    const previous = this.ctx.storage.sql
      .exec<{ ticks: number; posted: number }>(`SELECT ticks, posted FROM runs WHERE player = ?`, entry.player)
      .toArray()[0];
    if (previous && now - previous.posted < perPlayerMs) return new Response("Wait a moment before sending another run", { status: 429 });
    this.ctx.storage.sql.exec(`INSERT INTO posts (address, at) VALUES (?, ?)`, address, now);
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + hour);
    if (!previous || (longest ? entry.ticks > previous.ticks : entry.ticks < previous.ticks)) {
      this.ctx.storage.sql.exec(
        `INSERT OR REPLACE INTO runs (player, name, ticks, splits, at, posted) VALUES (?, ?, ?, ?, ?, ?)`,
        entry.player,
        name,
        entry.ticks,
        JSON.stringify(beside(entry as never)),
        new Date(now).toISOString(),
        now,
      );
    } else {
      // A lesser run keeps the best time but can rename the row.
      this.ctx.storage.sql.exec(`UPDATE runs SET name = ?, posted = ? WHERE player = ?`, name, now, entry.player);
    }
    return json(this.board(longest, entry.player));
  }
}
