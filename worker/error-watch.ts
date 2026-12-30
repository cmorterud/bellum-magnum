import { DurableObject } from "cloudflare:workers";
import { jumpAt, newsAt, pattern, unlinked, type TroubleKind } from "../src/error-pattern";
import type { ErrorWatchEnv, Trouble } from "./trouble";

// Emails the owner within minutes of an error nobody had met before, or one
// that jumps. GitHub's issue (tools/error-alerts.mjs) tells the same, but its
// timed runs can be hours apart. One object remembers what was told.
const minute = 60_000,
  day = 24 * 60 * minute;
export const watchRules = {
  /** After the first news, for others that come with it. */
  gatherMs: minute,
  /** Between two emails. */
  everyMs: 15 * minute,
  /** Anyone can send made-up reports: they can't fill an inbox or the day's allowance of writes. */
  mailsADay: 12,
  notesADay: 5_000,
  /** An error unheard of for this long is new again. */
  forgetMs: 30 * day,
  remembered: 200,
  /** Told in full in one email. */
  shown: 8,
};

type Known = Trouble & {
  /** This day's reports, counted from `from`. */
  from: number;
  reports: number;
  last: number;
  /** The most reports a day it was told at; 0 before that. */
  told: number;
  /** Waits for the next email, and why. */
  news?: "new" | "jump";
};
type Kept = { known: Record<string, Known>; mailed: number[] };

export class ErrorWatch extends DurableObject<ErrorWatchEnv> {
  private kept: Kept = { known: {}, mailed: [] };
  private notes = { day: 0, count: 0 };

  constructor(ctx: DurableObjectState, env: ErrorWatchEnv) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      this.kept = (await ctx.storage.get<Kept>("kept")) ?? this.kept;
    });
  }

  async note(trouble: Trouble, now = Date.now()): Promise<void> {
    const today = Math.floor(now / day);
    if (this.notes.day !== today) this.notes = { day: today, count: 0 };
    if (++this.notes.count > watchRules.notesADay) return;
    const { known } = this.kept;
    const id = pattern(trouble.kind, trouble.message, trouble.location);
    let k = known[id];
    if (!k || now - k.last > watchRules.forgetMs) k = known[id] = { ...trouble, from: now, reports: 0, last: now, told: 0 };
    if (now - k.from >= day) Object.assign(k, { from: now, reports: 0 });
    // The latest report's particulars: its build is the one to look at.
    Object.assign(k, trouble, { reports: k.reports + 1, last: now });
    if (k.reports >= (k.told ? jumpAt(k.told) : newsAt(k.kind, k.message))) {
      k.news ??= k.told ? "jump" : "new";
      k.told = k.reports;
      if ((await this.ctx.storage.getAlarm()) === null)
        await this.ctx.storage.setAlarm(Math.max(now + watchRules.gatherMs, (this.kept.mailed.at(-1) ?? 0) + watchRules.everyMs));
    }
    await this.save();
  }

  async alarm(): Promise<void> {
    await this.tell(Date.now());
  }

  async tell(now: number): Promise<void> {
    const news = Object.values(this.kept.known).filter((k) => k.news);
    const to = this.env.OWNER_EMAIL?.trim();
    if (!news.length || !to || !this.env.OWNER_MAIL) return;
    const mailed = this.kept.mailed.filter((at) => now - at < day);
    if (mailed.length >= watchRules.mailsADay) {
      await this.ctx.storage.setAlarm(mailed[0] + day);
      return;
    }
    // Counted before it is sent: a mail service that fails is asked again as seldom.
    this.kept.mailed = [...mailed, now];
    try {
      await this.env.OWNER_MAIL.send({ from: { email: "alerts@bellummagnum.com", name: "Bellum Magnum" }, to, ...letter(news) });
      for (const k of news) delete k.news;
    } catch (error) {
      // The code only: the message may name the address.
      console.warn("Error email not sent", (error as { code?: unknown } | null)?.code ?? "");
      await this.ctx.storage.setAlarm(now + watchRules.everyMs);
    }
    await this.save();
  }

  private async save() {
    const entries = Object.entries(this.kept.known);
    if (entries.length > watchRules.remembered)
      this.kept.known = Object.fromEntries(entries.sort((a, b) => b[1].last - a[1].last).slice(0, watchRules.remembered));
    await this.ctx.storage.put("kept", this.kept);
  }
}

const place: Record<TroubleKind, string> = {
  error: "In a player's browser",
  lost: "A page that crashed",
  server: "On the server",
};

export function letter(news: readonly Known[]): { subject: string; text: string } {
  const first = news[0],
    more = news.length > 1 ? ` and ${news.length - 1} more` : "";
  const parts = news.slice(0, watchRules.shown).map((k) =>
    [
      `${k.news === "jump" ? "Much more often than before" : "New"}: ${unlinked(k.message, 200)}`,
      `${place[k.kind]}, ${k.reports} time${k.reports === 1 ? "" : "s"} in the last day.`,
      // Only the last of them: the others may be another battlefield, browser and build.
      `${k.reports > 1 ? "The latest one was on battlefield" : "Battlefield:"} ${unlinked(k.map, 40) || "none"}, browser: ${unlinked(k.browser, 40) || "none"}, build: ${unlinked(k.build, 40) || "unknown"}.`,
      ...k.stack
        .split("\n")
        .slice(0, 6)
        .filter(Boolean)
        .map((line) => `  ${unlinked(line, 160)}`),
    ].join("\n"),
  );
  if (news.length > watchRules.shown) parts.push(`And ${news.length - watchRules.shown} more.`);
  return {
    subject: `${first.news === "jump" ? "Error spreading" : first.kind === "lost" ? "Pages are crashing" : "New error"}: ${unlinked(first.message, 80)}${more}`,
    text: `${parts.join("\n\n")}\n\nEverything reported: https://github.com/cmorterud/bellum-magnum/actions/workflows/field-reports.yml\nYou get at most one of these every 15 minutes, and none for an error you were already told of unless it spreads.`,
  };
}
