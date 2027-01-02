// The shared front as the War Office keeps it (src/shared-front.ts has the
// rules): where the line stands, how many battles each side won on each of the
// last days, and how the past weeks ended. Nothing says who won them.
import {
  bigPush,
  freshLine,
  frontDay,
  frontParts,
  frontScore,
  frontSides,
  frontVersion,
  frontWeek,
  isFrontPart,
  isFrontSide,
  noWins,
  pushed,
  weekStarts,
  winWorth,
  worthAll,
  type FrontLine,
  type FrontPart,
  type FrontReply,
  type FrontSide,
  type FrontWinReply,
  type PartCounts,
  type PastWeek,
} from "../src/shared-front";

const countedDays = 7,
  pastShown = 8;

export class FrontBook {
  constructor(private readonly sql: Pick<SqlStorage, "exec">) {
    sql.exec(
      `CREATE TABLE IF NOT EXISTS front_line (part TEXT PRIMARY KEY, week INTEGER NOT NULL, km REAL NOT NULL, owner TEXT, since INTEGER)`,
    );
    sql.exec(
      `CREATE TABLE IF NOT EXISTS front_wins (day INTEGER NOT NULL, part TEXT NOT NULL, side TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, part, side))`,
    );
    sql.exec(
      `CREATE TABLE IF NOT EXISTS front_weeks (week INTEGER PRIMARY KEY, allies INTEGER NOT NULL, germany INTEGER NOT NULL, winner TEXT NOT NULL)`,
    );
  }

  /** The line as this week has it; the first to ask in a new week closes the one before. */
  private line(week: number): FrontLine {
    const rows = this.sql
        .exec<{ part: string; week: number; km: number; owner: string | null; since: number | null }>(
          `SELECT part, week, km, owner, since FROM front_line`,
        )
        .toArray(),
      kept = freshLine();
    for (const { part, km, owner, since } of rows)
      if (isFrontPart(part)) kept[part] = { km, ...(isFrontSide(owner) ? { owner } : {}), ...(since === null ? {} : { since }) };
    const old = rows[0]?.week;
    if (old === undefined || old >= week) return kept;
    const { parts, winner } = frontScore(kept);
    this.sql.exec(
      `INSERT OR REPLACE INTO front_weeks (week, allies, germany, winner) VALUES (?, ?, ?, ?)`,
      old,
      parts.allies,
      parts.germany,
      winner,
    );
    this.sql.exec(`DELETE FROM front_line`);
    return freshLine();
  }

  /** Each side's wins in each part, from this day on. */
  private wins(from: number): PartCounts {
    const counts = noWins();
    for (const { part, side, n } of this.sql
      .exec<{ part: string; side: string; n: number }>(
        `SELECT part, side, SUM(n) AS n FROM front_wins WHERE day >= ? GROUP BY part, side`,
        from,
      )
      .toArray())
      if (isFrontPart(part) && isFrontSide(side)) counts[part][side] = n;
    return counts;
  }

  read(now: number): FrontReply {
    const week = frontWeek(now),
      line = this.line(week),
      push = bigPush(now),
      fought = this.wins(frontDay(weekStarts(week))),
      total = (side: FrontSide) => frontParts.reduce((n, part) => n + fought[part][side], 0);
    const past = this.sql
      .exec<{ week: number; allies: number; germany: number; winner: string }>(
        `SELECT week, allies, germany, winner FROM front_weeks ORDER BY week DESC LIMIT ?`,
        pastShown,
      )
      .toArray()
      .map(({ week, allies, germany, winner }) => ({ week, parts: { allies, germany }, winner: winner as PastWeek["winner"] }));
    return {
      v: frontVersion,
      at: now,
      week,
      line,
      push,
      worth: worthAll(this.wins(frontDay(now) - countedDays + 1), push),
      wins: Object.fromEntries(frontSides.map((side) => [side, total(side)])) as FrontReply["wins"],
      past,
    };
  }

  /** A battle won: the line moves, and the answer says how far. */
  win(part: FrontPart, side: FrontSide, now: number): FrontWinReply {
    const week = frontWeek(now),
      day = frontDay(now),
      km = winWorth(part, side, this.wins(day - countedDays + 1), bigPush(now)),
      after = pushed(this.line(week)[part], side, km, now);
    this.sql.exec(
      `INSERT OR REPLACE INTO front_line (part, week, km, owner, since) VALUES (?, ?, ?, ?, ?)`,
      part,
      week,
      after.part.km,
      after.part.owner ?? null,
      after.part.since ?? null,
    );
    this.sql.exec(
      `INSERT INTO front_wins (day, part, side, n) VALUES (?, ?, ?, 1) ON CONFLICT (day, part, side) DO UPDATE SET n = n + 1`,
      day,
      part,
      side,
    );
    this.sql.exec(`DELETE FROM front_wins WHERE day < ?`, day - 2 * countedDays);
    return { ...this.read(now), won: { part, side, km: after.moved } };
  }
}
