import type { Level } from "./health-report";

// What online play has used of the $5 Workers plan this month, and what going
// over costs, for the owner's page (docs/HEALTH.md). Prices: Cloudflare's docs,
// "Durable Objects: Pricing" and "Containers: Pricing", 2026-12-29.

/** Requests to Durable Objects, a month and then by the million begun. */
const requests = { included: 1_000_000, dollars: 0.15 },
  /** Their time in memory, in GB-seconds, likewise. An object is charged as 128 MB. */
  memory = { included: 400_000, dollars: 12.5 },
  roomMinute = 60 * 0.128,
  /** About what a player online uses in a minute: 60 inputs a second, 20 to a request. */
  playerMinute = 180;
// A battle server is charged by the hour, and the plan covers about this many
// of a two-player battle's (docs/BATTLE_SERVERS.md).
const serverHoursIncluded = 25;
/** The plan was the free one before this, whose use isn't charged. */
const paidFrom = Date.UTC(2026, 11, 29) / 1000;
// Cloudflare's own counts may answer for no longer than this at once.
const longest = 30 * 86_400;

/** Where this month's count begins, in seconds: midnight UTC on the 1st, as for the battle servers' hours. */
export function monthStart(now: number) {
  const date = new Date(now * 1000);
  return Math.max(Date.UTC(date.getUTCFullYear(), date.getUTCMonth()) / 1000, paidFrom, now - longest);
}

/** This month: Cloudflare's count of requests, and the minutes of players and of rooms. */
export interface PlanUse {
  requests: number;
  playerMinutes: number;
  roomMinutes: number;
}
/** How long battle servers have run this month, and our own limit (worker/battles/server-book.ts). */
export interface ServerHours {
  hours: number;
  limit: number;
}
type Finding = { level: Level; text: string };

export function planCheck(use: PlanUse): Finding {
  const asked = use.requests + use.playerMinutes * playerMinute,
    held = use.roomMinutes * roomMinute,
    share = Math.max(asked / requests.included, held / memory.included);
  if (share <= 1)
    return {
      level: "good",
      text: `Online play has used about ${Math.round(share * 100)}% of what the $5 Cloudflare plan includes this month. Going over costs about 15 cents for every 90 hours of play.`,
    };
  const over = (used: number, { included, dollars }: typeof requests) => Math.ceil(Math.max(0, used - included) / 1e6) * dollars;
  return {
    level: "look",
    text: `Online play has used more than the $5 Cloudflare plan includes this month: about $${(over(asked, requests) + over(held, memory)).toFixed(2)} extra so far.`,
  };
}

export function serverCheck({ hours, limit }: ServerHours): Finding {
  const used = `Battle servers have run ${hours.toFixed(hours < 10 ? 1 : 0)} of the ${limit} hours we allow them this month.`;
  if (hours >= limit) return { level: "look", text: `${used} New battles run without one until next month, and may be less smooth.` };
  return {
    level: hours > limit * 0.8 ? "look" : "good",
    text: `${used} The plan covers about the first ${serverHoursIncluded}, then an hour costs 3 to 8 cents.`,
  };
}
