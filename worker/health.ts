import { battlesByMap, battleSummary, type BattleRow } from "./battle-stories";
import type { BattlePlaceEnv } from "./battle-place";
import { healthPage } from "./health-page";
import { answers, type Kept } from "./health-kept";
import { healthQueries, type HealthQuestion, mostEventHours, pastEvents } from "./health-queries";
import {
  clickSummary,
  healthChecks,
  loadList,
  loadSummary,
  mapPaces,
  sameErrors,
  visitList,
  withoutTests,
  type ClickRow,
  type ErrorRow,
  type EventRow,
  type HealthReply,
  type LoadRow,
  type LinkRow,
  type MapRow,
  type PlaceRow,
  type SlowClick,
  serverPlaces,
} from "./health-report";
import { ownerAllowed } from "./owner-only";
import type { PlayingEnv } from "./playing-now";
import type { SurveyEnv } from "./survey";
import type { ErrorWatchEnv } from "./trouble";

// The owner's page at /health, its numbers at /health/data and older events at
// /health/events, for the owner alone (worker/owner-only.ts, docs/HEALTH.md).
export interface HealthEnv
  extends Pick<PlayingEnv, "PLAYING_NOW">,
    Pick<BattlePlaceEnv, "BATTLES">,
    Pick<SurveyEnv, "PLAYER_ANSWERS">,
    Pick<ErrorWatchEnv, "ERROR_WATCH"> {
  ANALYTICS_SQL?: AnalyticsSQLBinding;
  BUILD?: string;
}
// Only finished answers are kept: Cloudflare lets no request wait for another's
// work, which never ends when the page that asked is closed first.
const memory = new Map<string, Kept>();

export async function healthRequest(request: Request, env: HealthEnv, allowed = ownerAllowed): Promise<Response | null> {
  const url = new URL(request.url);
  const data = url.pathname === "/health/data",
    past = url.pathname === "/health/events",
    forget = url.pathname === "/health/forget-answer";
  if (!data && !past && !forget && url.pathname !== "/health" && url.pathname !== "/health/") return null;
  if (!(await allowed(request))) return new Response("This page is private.", { status: 403, headers: { "Cache-Control": "no-store" } });
  if (request.method !== (forget ? "POST" : "GET")) return new Response("Method not allowed", { status: 405 });
  const headers = { "Cache-Control": "no-store" };
  if (forget) {
    try {
      await env.PLAYER_ANSWERS!.getByName("answers").forget(url.searchParams.get("id") ?? "");
      return new Response(null, { status: 204, headers });
    } catch {
      return new Response("Not deleted", { status: 503, headers });
    }
  }
  if (past) return pastEventsReply(url.searchParams, env, headers);
  if (!data) return healthPage();
  const now = Date.now(),
    asked = Math.round(Number(url.searchParams.get("since")) / 1000),
    midnight = asked > now / 1000 - 26 * 3600 && asked <= now / 1000 ? asked : Math.round(now / 1000) - 86_400;
  return Response.json(await healthReport(env, now, midnight, memory), { headers });
}

/** The events of one stretch of time, `from` and `to` in seconds, asked once: the database may leave rows out, so the reader asks again and puts the answers together. */
async function pastEventsReply(asked: URLSearchParams, env: HealthEnv, headers: HeadersInit): Promise<Response> {
  const from = Math.round(Number(asked.get("from"))),
    to = Math.round(Number(asked.get("to")));
  if (!(from > 0 && to > from && to - from <= mostEventHours * 3600))
    return new Response(`Give from and to in seconds, at most ${mostEventHours} hours apart`, { status: 400, headers });
  try {
    const { query, params } = pastEvents(from, to);
    return Response.json((await env.ANALYTICS_SQL!.query({ query, params })).data, { headers });
  } catch (error) {
    console.warn(`health: past events: ${String(error).slice(0, 200)}`);
    return new Response("Can't be read just now", { status: 503, headers });
  }
}

type Slot = { slot: number; people: number };

/** Each part on its own: one that can't be read is null and the rest still shows. */
export async function healthReport(
  env: HealthEnv,
  nowMs: number,
  midnight: number,
  memory = new Map<string, Kept>(),
): Promise<HealthReply> {
  const now = Math.round(nowMs / 1000);
  const [playing, servers, said, release, told] = await Promise.all([
    Promise.resolve()
      .then(() => env.PLAYING_NOW.getByName("now").report(midnight * 1000))
      .catch(() => null),
    Promise.resolve()
      .then(() => env.BATTLES!.hours())
      .catch(() => null),
    Promise.resolve()
      .then(() => env.PLAYER_ANSWERS!.getByName("answers").report())
      .catch(() => null),
    Promise.resolve()
      .then(() => env.ERROR_WATCH!.getByName("errors").watched())
      .catch(() => undefined),
    answers(env.ANALYTICS_SQL, healthQueries(now, midnight, env.BUILD), midnight, nowMs, memory, env.PLAYING_NOW?.getByName("now")),
  ]);
  const rows = <T>(question: HealthQuestion) => told[question].rows as T[] | null;
  /** When an answer came: a loading in an old one hasn't gone on ever since. */
  const asOf = (question: HealthQuestion) => Math.round(told[question].at / 1000);
  const people = rows<Record<string, number>>("people"),
    days = rows<Slot & { fresh?: number }>("days"),
    hours = rows<Slot>("hours"),
    events = rows<EventRow>("events"),
    loadRows = rows<LoadRow>("loads"),
    maps = mapPaces(rows<MapRow>("maps")),
    links = rows<LinkRow>("links"),
    clicks = rows<ClickRow & Record<string, unknown>>("clicks"),
    tests = rows<NonNullable<HealthReply["tests"]>>("tests"),
    battles = rows<BattleRow & Record<string, unknown>>("battles"),
    errors = rows<ErrorRow>("errors"),
    pageErrors = rows<ErrorRow>("pageErrors"),
    blocked = rows<ErrorRow & { directive: string; source: string }>("blocked"),
    rooms = rows<{ player_minutes: number; room_minutes: number }>("rooms"),
    places = rows<PlaceRow>("places"),
    objects = rows<{ requests: number }>("objects");
  const refusals = Object.values(told).filter((k) => k.refused),
    old = refusals.filter((k) => k.rows);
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
    days: days && days.map((d) => ({ at: midnight + d.slot * 86_400, people: d.people, fresh: d.fresh ?? 0 })),
    hours: hours && hours.map((h) => ({ at: h.slot * 3600, people: h.people })),
    visits: events && visitList(withoutTests(events), asOf("events")),
    loads: loadRows && loadSummary(loadList(withoutTests(loadRows), asOf("loads"), rows<{ visit: string; load: number }>("played") ?? [])),
    maps,
    clicks: clicks && clickSummary(clicks, rows<SlowClick & Record<string, unknown>>("slowClicks") ?? []),
    links,
    tests: tests && (tests[0] ?? { visits: 0, played: 0, pressed: 0 }),
    battles: battles && battleSummary(battles),
    battleMaps: battles && battlesByMap(battles),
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
    places: places && serverPlaces(places),
    release,
    answers: said,
    refused: refusals.length ? { why: refusals[0].refused!.why, oldest: old.length ? Math.min(...old.map((k) => k.at)) : null } : null,
  };
  return { ...parts, checks: healthChecks(parts, nowMs) };
}
