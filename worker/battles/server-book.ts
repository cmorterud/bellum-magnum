import { DurableObject } from "cloudflare:workers";
import type { ServerHours } from "../plan-use";
import type { BattlesEnv } from "./env";

/** Servers that may run at once, and the hours of them in a month, unless the deploy says otherwise (Cody, 2026-12-30). */
export const defaultServers = 50,
  defaultHours = 300;
// A server that stopped without saying so gives its place up after this.
export const serverExpiryMs = 3 * 60_000;
const limit = (value: string | undefined, fallback: number) => {
  const n = Number(value?.trim() || fallback);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};
export const monthOf = (now: number) => new Date(now).toISOString().slice(0, 7);

/**
 * Which rooms have a server, and how long servers have run this month. It is
 * the one thing that bounds what they cost: Cloudflare neither limits how many
 * of these containers run nor counts them in its spending limits.
 */
export class ServerBook extends DurableObject<BattlesEnv> {
  constructor(ctx: DurableObjectState, env: BattlesEnv) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS servers (room TEXT PRIMARY KEY, updated INTEGER NOT NULL)`);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS months (month TEXT PRIMARY KEY, ms INTEGER NOT NULL)`);
  }

  /** Whether this room may start a server now; its place is taken if so. */
  claim(room: string, now = Date.now()): boolean {
    const sql = this.ctx.storage.sql;
    sql.exec(`DELETE FROM servers WHERE updated < ?`, now - serverExpiryMs);
    const others = sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM servers WHERE room <> ?`, room).one().n;
    if (others >= limit(this.env.COOP_MAX_SERVERS, defaultServers)) return false;
    const month = this.hours(now);
    if (month.hours >= month.limit) return false;
    sql.exec(`INSERT INTO servers (room, updated) VALUES (?, ?) ON CONFLICT (room) DO UPDATE SET updated = excluded.updated`, room, now);
    return true;
  }

  /** The room's server has run this much longer; done gives its place up. */
  ran(room: string, ms: number, done = false, now = Date.now()): void {
    const sql = this.ctx.storage.sql;
    sql.exec(
      `INSERT INTO months (month, ms) VALUES (?, ?) ON CONFLICT (month) DO UPDATE SET ms = ms + excluded.ms`,
      monthOf(now),
      Math.max(0, Math.round(ms)),
    );
    if (done) sql.exec(`DELETE FROM servers WHERE room = ?`, room);
    else
      sql.exec(`INSERT INTO servers (room, updated) VALUES (?, ?) ON CONFLICT (room) DO UPDATE SET updated = excluded.updated`, room, now);
  }

  /** How long servers have run this month, and the most they may. */
  hours(now = Date.now()): ServerHours {
    const ms = this.ctx.storage.sql.exec<{ ms: number }>(`SELECT ms FROM months WHERE month = ?`, monthOf(now)).toArray()[0]?.ms ?? 0;
    return { hours: ms / 3_600_000, limit: limit(this.env.COOP_SERVER_HOURS, defaultHours) };
  }
}
