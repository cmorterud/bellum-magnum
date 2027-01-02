import { monthStart } from "./plan-use";

// What the owner's health page asks of the Analytics Engine datasets, through
// the Worker's SQL binding (docs/HEALTH.md). COUNT, SUM and AVG already allow
// for sampling; MAX and MIN are refused on these tables, so
// APPROX_MAX, and both arms of a CASE must be one type (0.0 beside a double).
// Column order: worker/visits.ts visitPoint, worker/field-reports.ts dataPoint.
export const visits = "events.analyticsEngine.visits";
const reports = "events.analyticsEngine.field_reports";

// Our own tests (src/test-run.ts), from before the Worker turned them away or
// with the released game. An event from before the game was up doesn't name the
// chip, so the lists of events leave a test machine's whole visit out later
// (withoutTests in worker/health-report.ts).
const released = "blob2 NOT LIKE '% local'";
export const players = `${released} AND (blob7 != 'linux' OR blob9 NOT LIKE '%SwiftShader%')`;

export type Ask = { query: string; params: Record<string, string | number> };
export const recentHours = 6;
/** How far back links are counted: a clip is watched for weeks. */
export const linkDays = 30;
export const mostEvents = 1200;
export const mostLoadRows = 1000;

const iso = (seconds: number) => new Date(seconds * 1000).toISOString();
const day = 86_400;
/** Somebody is counted at the first thing he did since `start`: his browser's last time was before it. */
const people = (step: string, start: string, end = "") =>
  `COUNT(DISTINCT CASE WHEN blob1 = '${step}' AND double1 >= ${start} AND double2 < ${start}${end} THEN index1 END)`;

/** Visits on a phone or tablet: all, those that wanted to play, those that took the link for a computer, and those that opened the phone version. */
const phones = (window: "day" | "week") =>
  Object.entries({ phones: "", wanted: " AND blob8 IN ('play', 'link', 'try')", links: " AND blob8 = 'link'", tried: " AND blob8 = 'try'" })
    .map(
      ([name, only]) => `COUNT(DISTINCT CASE WHEN blob1 = 'phone' AND double1 >= $${window}${only} THEN index1 END) AS ${name}_${window}`,
    )
    .join(", ");

const eventColumns =
  "index1 AS visit, blob1 AS step, blob2 AS build, blob3 AS kind, blob4 AS map, blob5 AS mode, blob6 AS browser, blob7 AS os, blob8 AS text, blob9 AS gpu, blob10 AS quality, blob12 AS area, blob13 AS server, double1 AS at, double5 AS n0, double6 AS n1, double7 AS n2, double8 AS n3, double9 AS n4, double10 AS n5, double11 AS n6, double12 AS n7, double13 AS played";

/** The longest stretch that /health/events gives at once, and the most events of it. */
export const mostEventHours = 24;
export const mostPastEvents = 5000;
/** Every event between two times in seconds, for reading whole visits from before the page's own last hours. */
export function pastEvents(from: number, to: number): Ask {
  return {
    query: `SELECT ${eventColumns}, double2 AS before, double3 AS load, blob11 AS link FROM ${visits} WHERE timestamp >= $from AND timestamp < $to AND ${released} ORDER BY timestamp DESC LIMIT ${mostPastEvents}`,
    params: { from: iso(from), to: iso(to) },
  };
}

/** Until the release of this night, presses in a battle built behind the website were told as clicks in a menu. */
const clicksRight = Date.UTC(2027, 0, 3, 7) / 1000;

/** `now` and `midnight` in seconds; midnight is the reader's. `build`: the release that is live. */
export function healthQueries(now: number, midnight: number, build = "") {
  const live = /^[0-9a-f]{7}/.exec(build)?.[0],
    current = live ? `SUM(CASE WHEN blob2 LIKE '${live}%' THEN 1 ELSE 0 END) AS current` : "0 AS current";
  const since = { hour: now - 3600, day: now - day, week: now - 7 * day };
  const dayOf = `FLOOR((double1 - ${midnight}) / 86400)`,
    hourOf = "FLOOR(double1 / 3600)";
  return {
    people: {
      query: `SELECT ${(["hour", "day", "week"] as const)
        .flatMap((w) => [`${people("minute", `$${w}`)} AS played_${w}`, `${people("here", `$${w}`)} AS opened_${w}`])
        .join(
          ", ",
        )}, ${phones("day")}, ${phones("week")} FROM ${visits} WHERE timestamp >= $from AND ${players} AND blob1 IN ('minute', 'here', 'phone')`,
      params: { ...since, from: iso(since.week) },
    },
    days: {
      query: `SELECT ${dayOf} AS slot, COUNT(DISTINCT index1) AS people, COUNT(DISTINCT CASE WHEN double2 = 0 THEN index1 END) AS fresh FROM ${visits} WHERE timestamp >= $from AND ${players} AND blob1 = 'minute' AND double2 < ${midnight} + ${dayOf} * 86400 GROUP BY slot ORDER BY slot LIMIT 20`,
      params: { from: iso(midnight - 13 * day) },
    },
    hours: {
      query: `SELECT ${hourOf} AS slot, COUNT(DISTINCT index1) AS people FROM ${visits} WHERE timestamp >= $from AND ${players} AND blob1 = 'minute' AND double2 < ${hourOf} * 3600 GROUP BY slot ORDER BY slot LIMIT 30`,
      params: { from: iso((Math.floor(now / 3600) - 23) * 3600) },
    },
    events: {
      query: `SELECT ${eventColumns} FROM ${visits} WHERE timestamp >= $from AND ${released} ORDER BY timestamp DESC LIMIT ${mostEvents}`,
      params: { from: iso(now - recentHours * 3600) },
    },
    loads: {
      query: `SELECT index1 AS visit, double3 AS load, blob1 AS step, blob3 AS kind, blob4 AS map, blob6 AS browser, blob7 AS os, blob8 AS text, blob9 AS gpu, double1 AS at, double5 AS waited FROM ${visits} WHERE timestamp >= $from AND ${released} AND double3 > 0 AND blob1 IN ('press', 'link', 'loading', 'ready', 'battle', 'screen', 'failed', 'left') AND (blob1 != 'left' OR blob8 != '') ORDER BY timestamp DESC LIMIT ${mostLoadRows}`,
      params: { from: iso(since.day) },
    },
    // Loadings whose battle was played or left, whatever became of their own last word: about one in twenty gets lost.
    played: {
      query: `SELECT index1 AS visit, double3 AS load, COUNT(*) AS events FROM ${visits} WHERE timestamp >= $from AND ${released} AND double3 > 0 AND (blob1 IN ('minute', 'notes', 'end') OR (blob1 = 'left' AND blob8 = '')) GROUP BY visit, load ORDER BY events DESC LIMIT ${mostLoadRows}`,
      params: { from: iso(since.day) },
    },
    // A row covers a minute, but for a battle's first and last ones; those from before double13 count as whole.
    maps: {
      query: `SELECT blob4 AS map, COUNT(*) AS minutes, COUNT(DISTINCT index1) AS visits, SUM(CASE WHEN double13 > 0 THEN double5 * double13 ELSE double5 * 60.0 END) AS pictures, SUM(CASE WHEN double13 > 0 THEN double13 ELSE 60.0 END) AS seconds, SUM(double8) AS hitches, SUM(double9) AS freezes, SUM(CASE WHEN double9 > 0 THEN 1 ELSE 0 END) AS frozen, SUM(CASE WHEN double11 >= 0 THEN 1 ELSE 0 END) AS online, SUM(CASE WHEN double11 >= 0 THEN double11 ELSE 0.0 END) AS uneven, SUM(CASE WHEN double10 > 0 THEN 1 ELSE 0 END) AS pings, SUM(CASE WHEN double10 > 0 THEN double10 ELSE 0.0 END) AS ping, SUM(CASE WHEN double1 >= ${since.day} THEN 1 ELSE 0 END) AS day_minutes, SUM(CASE WHEN double1 >= ${since.day} AND double9 > 0 THEN 1 ELSE 0 END) AS day_frozen, SUM(CASE WHEN double1 >= ${since.day} AND double11 >= 0 THEN 1 ELSE 0 END) AS day_online, SUM(CASE WHEN double1 >= ${since.day} AND double11 >= 0 THEN double11 ELSE 0.0 END) AS day_uneven FROM ${visits} WHERE timestamp >= $from AND ${players} AND blob1 = 'minute' GROUP BY map ORDER BY minutes DESC LIMIT 40`,
      params: { from: iso(since.week) },
    },
    // How much of the last day was our own tests, which the rest leaves out.
    tests: {
      query: `SELECT COUNT(DISTINCT index1) AS visits, COUNT(DISTINCT CASE WHEN blob1 = 'minute' THEN index1 END) AS played, COUNT(DISTINCT CASE WHEN double3 > 0 THEN index1 END) AS pressed FROM ${visits} WHERE timestamp >= $from AND (blob2 LIKE '% local' OR (blob7 = 'linux' AND blob9 LIKE '%SwiftShader%'))`,
      params: { from: iso(since.day) },
    },
    // Visits by the link that brought them (src/came-from.ts), and what came of them.
    links: {
      query: `SELECT blob11 AS link, COUNT(DISTINCT index1) AS visits, COUNT(DISTINCT CASE WHEN blob1 = 'phone' THEN index1 END) AS phones, COUNT(DISTINCT CASE WHEN blob1 = 'minute' THEN index1 END) AS played, SUM(CASE WHEN blob1 = 'minute' THEN 1 ELSE 0 END) AS minutes FROM ${visits} WHERE timestamp >= $from AND ${players} AND blob1 IN ('here', 'phone', 'minute') AND blob11 != '' GROUP BY link ORDER BY visits DESC LIMIT 20`,
      params: { from: iso(now - linkDays * day) },
    },
    // The latest note of each battle (src/battle-notes.ts), which holds all of it. Sorted by a total: the database refuses to sort by `battle`, a plain column under another name.
    battles: {
      query: `SELECT index1 AS visit, double5 AS battle, argMax(blob8, timestamp) AS text, argMax(double6, timestamp) AS seconds, argMax(double7, timestamp) AS shots, argMax(double8, timestamp) AS hits, argMax(double9, timestamp) AS kills, argMax(double10, timestamp) AS deaths, argMax(double11, timestamp) AS flags, argMax(double12, timestamp) AS calls, argMax(blob4, timestamp) AS map, argMax(blob7, timestamp) AS os, APPROX_MAX(timestamp) AS told FROM ${visits} WHERE timestamp >= $from AND ${players} AND blob1 = 'notes' GROUP BY visit, battle ORDER BY told DESC LIMIT 500`,
      params: { from: iso(since.week) },
    },
    // How long clicks waited (src/click-waits.ts), a line a visit. Its last word is the one that says how it ended.
    clicks: {
      query: `SELECT index1 AS visit, SUM(double5) AS site, SUM(double6) AS siteSlow, SUM(double7) AS siteVerySlow, SUM(double8) AS menu, SUM(double9) AS menuSlow, SUM(double10) AS menuVerySlow, argMax(double12, timestamp) AS ended, APPROX_MAX(timestamp) AS told FROM ${visits} WHERE timestamp >= $from AND ${players} AND blob1 = 'clicks' GROUP BY visit ORDER BY told DESC LIMIT ${mostLoadRows}`,
      params: { from: iso(Math.max(since.week, clicksRight)) },
    },
    // What kept people waiting longest in those.
    slowClicks: {
      query: `SELECT blob8 AS what, COUNT(*) AS times, APPROX_MAX(double11) AS worst FROM ${visits} WHERE timestamp >= $from AND ${players} AND blob1 = 'clicks' AND double11 > 0 AND blob8 != '' GROUP BY what ORDER BY times DESC LIMIT 10`,
      params: { from: iso(Math.max(since.week, clicksRight)) },
    },
    // Errors, crashed pages, server errors: one line a message.
    errors: {
      query: `SELECT index1 AS kind, blob11 AS message, argMax(blob12, timestamp) AS place, argMax(blob2, timestamp) AS build, argMax(blob4, timestamp) AS map, argMax(blob8, timestamp) AS browser, argMax(blob9, timestamp) AS os, COUNT(*) AS reports, ${current}, SUM(CASE WHEN timestamp >= NOW() - INTERVAL '1' DAY THEN 1 ELSE 0 END) AS today, APPROX_MAX(toUnixTimestamp(timestamp)) AS last FROM ${reports} WHERE timestamp >= $from AND ${released} AND (blob9 != 'linux' OR blob7 NOT LIKE '%SwiftShader%') AND index1 IN ('error', 'lost', 'server') GROUP BY kind, message ORDER BY last DESC LIMIT 100`,
      params: { from: iso(since.week) },
    },
    // Before the game's own code is there to report, and loadings that say they failed.
    pageErrors: {
      query: `SELECT blob1 AS kind, blob8 AS message, '' AS place, argMax(blob2, timestamp) AS build, argMax(blob4, timestamp) AS map, argMax(blob6, timestamp) AS browser, argMax(blob7, timestamp) AS os, COUNT(*) AS reports, ${current}, SUM(CASE WHEN timestamp >= NOW() - INTERVAL '1' DAY THEN 1 ELSE 0 END) AS today, APPROX_MAX(toUnixTimestamp(timestamp)) AS last FROM ${visits} WHERE timestamp >= $from AND ${players} AND (blob1 = 'failed' OR (blob1 = 'error' AND double5 = 1)) GROUP BY kind, message ORDER BY last DESC LIMIT 50`,
      params: { from: iso(since.week) },
    },
    blocked: {
      query: `SELECT 'csp' AS kind, blob2 AS directive, blob3 AS source, argMax(blob4, timestamp) AS place, argMax(blob6, timestamp) AS browser, argMax(blob7, timestamp) AS os, COUNT(*) AS reports, SUM(CASE WHEN timestamp >= NOW() - INTERVAL '1' DAY THEN 1 ELSE 0 END) AS today, APPROX_MAX(toUnixTimestamp(timestamp)) AS last FROM ${reports} WHERE timestamp >= $from AND index1 = 'csp' GROUP BY directive, source ORDER BY last DESC LIMIT 30`,
      params: { from: iso(since.week) },
    },
    // What online play has used of the month's plan (worker/plan-use.ts). A room leaves one line a minute.
    rooms: {
      query: `SELECT SUM(double3) AS player_minutes, COUNT(*) AS room_minutes FROM events.analyticsEngine.coop_room_stats WHERE timestamp >= $from AND blob1 = 'minute'`,
      params: { from: iso(monthStart(now)) },
    },
    // Where each battle's server ran and where its players came in (worker/battles/server-place.ts).
    places: {
      query: `SELECT toUnixTimestamp(timestamp) AS at, blob2 AS map, blob4 AS line FROM events.analyticsEngine.coop_room_stats WHERE timestamp >= $from AND blob1 = 'server' ORDER BY timestamp DESC LIMIT 60`,
      params: { from: iso(since.week) },
    },
    objects: {
      query: `SELECT COUNT(*) AS requests FROM events.durableObjectsInvocations WHERE timestamp >= $from`,
      params: { from: iso(monthStart(now)) },
    },
  } satisfies Record<string, Ask>;
}

export type HealthQuestion = keyof ReturnType<typeof healthQueries>;
