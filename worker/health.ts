import { battleSummary, type BattleRow } from "./battle-stories";
import type { BattlePlaceEnv } from "./battle-place";
import { healthPage } from "./health-page";
import { healthQueries, type Ask } from "./health-queries";
import {
  healthChecks,
  loadList,
  loadSummary,
  sameErrors,
  visitList,
  type ErrorRow,
  type EventRow,
  type HealthReply,
  type LoadRow,
  type MapRow,
} from "./health-report";
import { ownerAllowed } from "./owner-only";
import type { PlayingEnv } from "./playing-now";

// The owner's page at /health and its numbers at /health/data, opened with the
// same private link as /playing (worker/owner-only.ts, docs/HEALTH.md).
export interface HealthEnv extends Pick<PlayingEnv, "PLAYING_NOW">, Pick<BattlePlaceEnv, "BATTLES"> {
  ANALYTICS_SQL?: AnalyticsSQLBinding;
  BUILD?: string;
}
const keepMs = 30_000;
// Only a finished answer is kept: Cloudflare lets no request wait for another's
// work, which never ends when the page that asked is closed first.
let kept: { midnight: number; reply: HealthReply } | undefined;

export async function healthRequest(request: Request, env: HealthEnv, allowed = ownerAllowed): Promise<Response | null> {
  const url = new URL(request.url);
  const data = url.pathname === "/health/data";
  if (!data && url.pathname !== "/health" && url.pathname !== "/health/") return null;
  if (!(await allowed(request))) return new Response("This page is private.", { status: 403, headers: { "Cache-Control": "no-store" } });
  if (request.method !== "GET") return new Response("Method not allowed", { status: 405 });
  if (!data) return healthPage();
  const headers = { "Cache-Control": "no-store" };
  const now = Date.now(),
    asked = Math.round(Number(url.searchParams.get("since")) / 1000),
    midnight = asked > now / 1000 - 26 * 3600 && asked <= now / 1000 ? asked : Math.round(now / 1000) - 86_400;
  if (kept?.midnight !== midnight || now - kept.reply.at > keepMs) {
    const reply = await healthReport(env, now, midnight);
    // Another request may have finished a later one meanwhile: either will do.
    kept = { midnight, reply };
    return Response.json(reply, { headers });
  }
  return Response.json(kept.reply, { headers });
}

// Cloudflare's database answers about half the time from a copy that lacks rows,
// or has none, or counts too many, and doesn't say so (measured 2026-12-29:
// 36 Play presses in 9 of 20 answers, 0 to 11 in the others). So each question
// is asked a few times, and more often while the answers differ.
const tries = 3,
  moreTries = 4;
/** How much is in an answer, to tell two apart. Averages and the approximate "last" are left out, as they waver by themselves. */
const amount = (rows: Record<string, unknown>[]) =>
  Math.round(
    rows.reduce(
      (sum, row) =>
        sum + Object.entries(row).reduce((s, [key, v]) => s + (typeof v === "number" && key !== "last" && key !== "fps" ? v : 0), 0),
      0,
    ),
  );
/** The answer given most often, an empty one only when there is no other; of two as common, the fuller. */
export function likeliest<T extends Record<string, unknown>>(answers: T[][]): T[] | undefined {
  const kinds = new Map<string, { rows: T[]; amount: number; times: number }>();
  for (const rows of answers) {
    const much = amount(rows),
      key = `${rows.length}:${much}`,
      kind = kinds.get(key);
    if (kind) kind.times++;
    else kinds.set(key, { rows, amount: much, times: 1 });
  }
  return [...kinds.values()].sort(
    (a, b) => Number(b.amount > 0) - Number(a.amount > 0) || b.times - a.times || b.rows.length - a.rows.length || b.amount - a.amount,
  )[0]?.rows;
}

type Slot = { slot: number; people: number };
const list = (row: Record<string, unknown>) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v ?? 0]));

/** Each part on its own: one that can't be read is null and the rest still shows. */
export async function healthReport(env: HealthEnv, nowMs: number, midnight: number): Promise<HealthReply> {
  const now = Math.round(nowMs / 1000),
    asks = healthQueries(now, midnight);
  const ask = async <T>({ query, params }: Ask): Promise<T[] | null> => {
    const answers: Record<string, unknown>[][] = [];
    const again = (times: number) =>
      Promise.all(
        Array.from({ length: times }, async () => {
          try {
            answers.push((await env.ANALYTICS_SQL!.query<Record<string, unknown>>({ query, params })).data.map(list));
          } catch (error) {
            console.warn(`health: ${String(error).slice(0, 300)}`);
          }
        }),
      );
    await again(tries);
    const sizes = new Set(answers.map(amount));
    // None at all is a fault that asking again won't mend.
    if (answers.length && (answers.length < tries || sizes.size > 1 || sizes.has(0))) await again(moreTries);
    return (likeliest(answers) as T[] | undefined) ?? null;
  };
  const [playing, people, days, hours, events, loadRows, maps, battles, errors, pageErrors, blocked, rooms, objects, servers] =
    await Promise.all([
      Promise.resolve()
        .then(() => env.PLAYING_NOW.getByName("now").report(midnight * 1000))
        .catch(() => null),
      ask<Record<string, number>>(asks.people),
      ask<Slot>(asks.days),
      ask<Slot>(asks.hours),
      ask<EventRow>(asks.events),
      ask<LoadRow>(asks.loads),
      ask<MapRow>(asks.maps),
      ask<BattleRow & Record<string, unknown>>(asks.battles),
      ask<ErrorRow>(asks.errors),
      ask<ErrorRow>(asks.pageErrors),
      ask<ErrorRow & { directive: string; source: string }>(asks.blocked),
      ask<{ player_minutes: number; room_minutes: number }>(asks.rooms),
      ask<{ requests: number }>(asks.objects),
      Promise.resolve()
        .then(() => env.BATTLES!.hours())
        .catch(() => null),
    ]);
  const count = (what: "played" | "opened") => ({
    hour: people?.[0]?.[`${what}_hour`] ?? 0,
    day: people?.[0]?.[`${what}_day`] ?? 0,
    week: people?.[0]?.[`${what}_week`] ?? 0,
  });
  const phones = (window: "day" | "week") => ({
    all: people?.[0]?.[`phones_${window}`] ?? 0,
    wanted: people?.[0]?.[`wanted_${window}`] ?? 0,
    links: people?.[0]?.[`links_${window}`] ?? 0,
    tried: people?.[0]?.[`tried_${window}`] ?? 0,
  });
  const parts = {
    at: nowMs,
    build: env.BUILD ?? "",
    now: playing,
    people: people && { played: count("played"), opened: count("opened") },
    phones: people && { day: phones("day"), week: phones("week") },
    days: days && days.map((d) => ({ at: midnight + d.slot * 86_400, people: d.people })),
    hours: hours && hours.map((h) => ({ at: h.slot * 3600, people: h.people })),
    visits: events && visitList(events, now),
    loads: loadRows && loadSummary(loadList(loadRows, now)),
    maps,
    battles: battles && battleSummary(battles),
    errors: errors &&
      pageErrors &&
      blocked && [
        ...sameErrors(errors),
        ...pageErrors,
        ...blocked.map(({ directive, source, ...row }) => ({ ...row, build: "", map: "", message: `${directive} blocked ${source}` })),
      ],
    plan: rooms &&
      objects && {
        requests: objects[0]?.requests ?? 0,
        playerMinutes: rooms[0]?.player_minutes ?? 0,
        roomMinutes: rooms[0]?.room_minutes ?? 0,
      },
    servers,
  };
  return { ...parts, checks: healthChecks(parts) };
}
