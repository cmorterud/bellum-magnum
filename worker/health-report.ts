import { type Release, releaseCheck } from "./release-watch";
import { isTestMachine } from "../src/test-run";
import { chipName } from "./chip-name";
import { areaName, serverName } from "./health-places";
import { planCheck, serverCheck, type PlanUse, type ServerHours } from "./plan-use";
import { battleStory, type BattleSummary, type MapBattles } from "./battle-stories";
import { pattern } from "../src/error-pattern";
import { inBackground } from "../src/visit-events";
import type { PlayingReply } from "../src/playing-now";
import type { KeptAnswer } from "./survey";
import type { Whereabouts } from "./battles/server-place";

// Turns what was recorded (worker/health-queries.ts) into what the owner's
// page shows: each visit's story, how each loading ended, and a verdict.
// Pure, so the rules are tested without Cloudflare.

export interface EventRow {
  visit: string;
  step: string;
  build: string;
  kind: string;
  map: string;
  mode: string;
  browser: string;
  os: string;
  text: string;
  gpu: string;
  quality: string;
  /** Where he was and where his battle's server ran (worker/health-places.ts); rows from before 2027-01-01 don't say. */
  area?: string;
  server?: string;
  at: number;
  n0: number;
  n1: number;
  n2: number;
  n3: number;
  n4: number;
  n5: number;
  n6: number;
  n7: number;
  /** Seconds a "minute" covers, 0 where the page didn't say. */
  played?: number;
}
export interface LoadRow {
  visit: string;
  load: number;
  step: string;
  kind: string;
  map: string;
  browser: string;
  os: string;
  text: string;
  at: number;
  waited: number;
  gpu?: string;
}
export interface MapRow {
  map: string;
  minutes: number;
  visits: number;
  fps: number;
  /** What `fps` comes from (mapPaces): the database isn't asked to divide. An answer kept from before has none. */
  pictures?: number;
  seconds?: number;
  hitches: number;
  freezes: number;
  frozen: number;
  online: number;
  uneven: number;
  pings: number;
  ping: number;
  day_minutes: number;
  day_frozen: number;
  day_online: number;
  day_uneven: number;
}
export interface ErrorRow {
  kind: string;
  message: string;
  place: string;
  build: string;
  map: string;
  browser: string;
  os: string;
  reports: number;
  today: number;
  /** Of `reports`, those from the release that is live; the site's own rules (csp) don't say. */
  current?: number;
  /** Seconds since 1970. */
  last: number;
}

export interface PlaceRow {
  at: number;
  map: string;
  /** What worker/battles/server-place.ts wrote. */
  line: string;
}
export interface ServerWhere {
  at: number;
  map: string;
  /** Data centres, as airports' codes: the server's, that of the object its players' lines pass through, and where they came in (the first is who it was started for). */
  server: string;
  object: string;
  entries: string[];
  pings: number[];
  /** The servers started for it, each with the first player's way to its object and from there to it: "ord06 12+1 ms". */
  tried: string[];
}
/** The battles on servers of their own, the latest first. */
export function serverPlaces(rows: PlaceRow[]): ServerWhere[] {
  return rows.flatMap(({ at, map, line }) => {
    try {
      const { server, object, entries = [], pings = [], tried = [] } = JSON.parse(line) as Whereabouts;
      return [{ at, map, server: server?.location ?? "", object: object ?? "", entries, pings, tried }];
    } catch {
      return [];
    }
  });
}

/** A page still at it says so at least this often: once a minute, and a little for the road. */
const quietSeconds = 150;
/** Giving up sooner than this says nothing about the loading. */
export const patientSeconds = 15;
/** A loading that takes this long has gone wrong, whether or not it ends. */
export const longLoadSeconds = 60;

export type LoadEnd = "opened" | "loading" | "failed" | "closed" | "silent";
export interface Load {
  at: number;
  end: LoadEnd;
  /** Seconds from the press to the battle, or for as long as we know he waited. */
  waited: number;
  /** The page said how long it took. */
  timed: boolean;
  stage: string;
  kind: string;
  map: string;
  browser: string;
  os: string;
  visit: string;
}

/** How each Play press ended, newest first. */
/** The rows without the visits of our own test machines, which only some of their rows give away. */
export function withoutTests<T extends { visit: string; os: string; gpu?: string }>(rows: T[]): T[] {
  const tests = new Set(rows.filter((r) => isTestMachine(r.os, r.gpu ?? "")).map((r) => r.visit));
  return rows.filter((r) => !tests.has(r.visit));
}
/** Of a Play press that opens another page: the new page's loading begins within this many seconds and is the one that counts. */
const handOverSeconds = 5;
/** `played`: loadings whose battle was heard from. */
export function loadList(rows: LoadRow[], now: number, played: { visit: string; load: number }[] = []): Load[] {
  const heard = new Set(played.map((p) => `${p.visit}:${p.load}`));
  const loads = new Map<string, LoadRow[]>();
  for (const row of rows) {
    const key = `${row.visit}:${row.load}`;
    (loads.get(key) ?? loads.set(key, []).get(key)!).push(row);
  }
  const list = [...loads.values()]
    .map((steps): Load => {
      steps.sort((a, b) => a.at - b.at || a.waited - b.waited);
      const last = steps.at(-1)!,
        of = (...names: string[]) => steps.find((s) => names.includes(s.step));
      const told = of("battle", "screen") ?? of("ready"),
        opened = !!told || heard.has(`${last.visit}:${last.load}`),
        failed = of("failed"),
        left = of("left"),
        quiet = now - last.at > quietSeconds;
      const end: LoadEnd = opened
        ? "opened"
        : failed
          ? "failed"
          : left || (quiet && last.text.endsWith(inBackground))
            ? "closed"
            : quiet
              ? "silent"
              : "loading";
      const longest = Math.max(...steps.map((s) => s.waited)) / 1000;
      return {
        at: last.load,
        end,
        // Only what the page itself said: events show up to a minute or more late,
        // so silence since the press may be a battle that opened long ago.
        waited: told ? (of("ready") ?? told).waited / 1000 : longest,
        timed: !!told,
        stage: (failed ?? [...steps].reverse().find((s) => s.text))?.text ?? "",
        kind: last.kind,
        map: last.map,
        browser: last.browser,
        os: last.os,
        visit: last.visit,
      };
    })
    .sort((a, b) => b.at - a.at);
  const handedOver = (l: Load) =>
    // Silent, the first page's goodbye got lost, as about one event in twenty does.
    (l.end === "closed" || l.end === "silent") &&
    l.waited < handOverSeconds &&
    list.some((next) => next !== l && next.visit === l.visit && next.at >= l.at && next.at <= l.at + l.waited + handOverSeconds);
  return list.filter((l) => !handedOver(l));
}

/** Whether this is the loading that goes on for ever, or as good as. */
export const loadIsBad = (l: Load) =>
  l.end === "failed" ||
  l.end === "silent" ||
  (l.end === "closed" && l.waited >= patientSeconds) ||
  (l.end === "loading" && Math.round(l.waited) >= longLoadSeconds);

export interface LoadSummary {
  presses: number;
  opened: number;
  /** Closed within a few seconds: a change of mind, not a fault. */
  changedMind: number;
  loading: number;
  median: number | null;
  slowest: Load | null;
  bad: Load[];
}
export function loadSummary(loads: Load[]): LoadSummary {
  const opened = loads.filter((l) => l.end === "opened" && l.timed).sort((a, b) => a.waited - b.waited),
    bad = loads.filter(loadIsBad);
  return {
    presses: loads.length,
    opened: loads.filter((l) => l.end === "opened").length,
    changedMind: loads.filter((l) => l.end === "closed" && !loadIsBad(l)).length,
    loading: loads.filter((l) => l.end === "loading" && !loadIsBad(l)).length,
    median: opened.length ? opened[Math.floor((opened.length - 1) / 2)].waited : null,
    slowest: opened.at(-1) ?? null,
    bad: bad.slice(0, 20),
  };
}

export interface Visit {
  id: string;
  from: number;
  seen: number;
  state: "playing" | "loading" | "here" | "gone";
  kind: string;
  map: string;
  browser: string;
  os: string;
  gpu: string;
  quality: string;
  build: string;
  minutes: number;
  fps: number | null;
  freezes: number;
  worstMs: number;
  /** Roughly where he is, "" when unknown. */
  area: string;
  /** His latest online battle: its map, where its server ran ("" when unknown) and how the connection was. `earlier`: he is no longer in it. */
  online: { map: string; server: string; ping: number | null; uneven: number | null; earlier: boolean } | null;
  errors: number;
  events: { at: number; step: string; text: string; map: string; kind: string; n: number[]; story?: string[] }[];
}
const mostVisits = 25,
  mostStory = 60;
const mean = (of: number[]) => (of.length ? of.reduce((a, b) => a + b, 0) / of.length : null);

/** Pictures a second over all he played: a battle's first "minute" is only ten seconds, and one freeze in it is much of that. */
function pace(minutes: EventRow[]) {
  const seconds = (e: EventRow) => e.played || 60,
    all = minutes.reduce((sum, e) => sum + seconds(e), 0);
  return all ? minutes.reduce((sum, e) => sum + e.n0 * seconds(e), 0) / all : null;
}

/** Each map's pictures a second over all the time played there. */
export const mapPaces = (maps: MapRow[] | null) => maps && maps.map((m) => (m.seconds ? { ...m, fps: m.pictures! / m.seconds } : m));

/** One battle's events say the same of these. */
const sameBattle = (a: EventRow, b: EventRow) => a.kind === b.kind && a.map === b.map && (a.server ?? "") === (b.server ?? "");
/** His latest online battle. Its ping says nothing of one he plays alone afterwards. */
function onlineBattle(events: EventRow[], last: EventRow): Visit["online"] {
  const battle = [...events].reverse().find((e) => (e.kind === "coop" || e.kind === "public") && (e.server || e.step === "minute"));
  if (!battle) return null;
  const minutes = events.filter((e) => e.step === "minute" && sameBattle(e, battle));
  return {
    map: battle.map,
    server: serverName(battle.server),
    ping: mean(minutes.filter((e) => e.n5 > 0).map((e) => e.n5)),
    uneven: mean(minutes.filter((e) => e.n6 >= 0).map((e) => e.n6)),
    earlier: !sameBattle(last, battle),
  };
}

/** One entry a visit, the latest heard from first, each with what happened in it. */
export function visitList(rows: EventRow[], now: number): Visit[] {
  const visits = new Map<string, EventRow[]>();
  for (const row of rows) (visits.get(row.visit) ?? visits.set(row.visit, []).get(row.visit)!).push(row);
  return [...visits]
    .map(([id, events]): Visit => {
      // A page's last minute, its notes and its goodbye go out in the same second.
      const late = (e: EventRow) => ["notes", "clicks", "left"].indexOf(e.step);
      events.sort((a, b) => a.at - b.at || late(a) - late(b));
      // Each note of a battle holds what the ones before it did.
      const notes = new Map(events.filter((e) => e.step === "notes").map((e) => [e.n0, e]));
      events = events.filter((e) => e.step !== "notes" || notes.get(e.n0) === e);
      // Where he is now, notes and clicks aside: they go with something else.
      const last = events.filter((e) => e.step !== "notes" && e.step !== "clicks").at(-1) ?? events.at(-1)!,
        minutes = events.filter((e) => e.step === "minute"),
        known = (key: "gpu" | "quality" | "map" | "area") => [...events].reverse().find((e) => e[key])?.[key] ?? "";
      const quiet = now - last.at > quietSeconds;
      const state =
        last.step === "left" || (quiet && last.step !== "here" && last.step !== "phone" && last.step !== "screen" && last.step !== "end")
          ? "gone"
          : now - last.at > 30 * 60
            ? "gone"
            : ["minute", "battle"].includes(last.step)
              ? "playing"
              : ["press", "link", "loading", "ready"].includes(last.step)
                ? "loading"
                : "here";
      return {
        id,
        from: events[0].at,
        seen: last.at,
        state,
        kind: last.kind,
        map: known("map"),
        browser: last.browser,
        os: last.os,
        // Rows from before 2026-12-30 hold the driver too.
        gpu: chipName(known("gpu")),
        quality: known("quality"),
        build: last.build,
        minutes: minutes.length,
        fps: pace(minutes),
        freezes: minutes.reduce((sum, e) => sum + e.n4, 0),
        worstMs: Math.max(0, ...minutes.map((e) => e.n2)),
        area: areaName(known("area")),
        online: onlineBattle(events, last),
        errors: events.filter((e) => e.step === "error" || e.step === "failed").length,
        events: events.slice(-mostStory).map((e) => ({
          at: e.at,
          step: e.step,
          text: e.text,
          map: e.map,
          kind: e.kind,
          n: [e.n0, e.n1, e.n2, e.n3, e.n4, e.n5, e.n6, e.n7],
          ...(e.step === "notes"
            ? {
                text: "",
                story: battleStory({
                  text: e.text,
                  seconds: e.n1,
                  shots: e.n2,
                  hits: e.n3,
                  kills: e.n4,
                  deaths: e.n5,
                  flags: e.n6,
                  calls: e.n7,
                }),
              }
            : {}),
        })),
      };
    })
    .sort((a, b) => b.seen - a.seen)
    .slice(0, mostVisits);
}

/** The same error under other line numbers and shortened names is one problem; the latest report speaks for it. */
export function sameErrors(rows: ErrorRow[]): ErrorRow[] {
  const problems = new Map<string, ErrorRow>();
  for (const row of [...rows].sort((a, b) => b.last - a.last)) {
    const key = pattern(row.kind, row.message, row.place),
      known = problems.get(key);
    problems.set(
      key,
      known
        ? {
            ...known,
            reports: known.reports + row.reports,
            today: known.today + row.today,
            current: (known.current ?? 0) + (row.current ?? 0),
          }
        : row,
    );
  }
  return [...problems.values()];
}

export interface ClickRow {
  site: number;
  siteSlow: number;
  siteVerySlow: number;
  menu: number;
  menuSlow: number;
  menuVerySlow: number;
  /** Whether the last click before he left was slow, 1 or 0; -1 when he clicked nothing in his last 30 seconds or the page never said that it closed. */
  ended: number;
}
export interface SlowClick {
  what: string;
  /** In how many reports it was the slowest. */
  times: number;
  worst: number;
}
export interface ClickSummary {
  visits: number;
  /** Visits that had a slow click. */
  slowVisits: number;
  site: { all: number; slow: number; verySlow: number };
  menu: { all: number; slow: number; verySlow: number };
  /** Visits that closed within 30 seconds of a click, and those whose last click was slow. */
  left: number;
  leftSlow: number;
  worst: SlowClick[];
}
/** How long the website and menus took to answer. Slow clicks drive people away if they are more common among the last ones than among all. */
export function clickSummary(rows: ClickRow[], worst: SlowClick[] = []): ClickSummary {
  const sum = (key: keyof ClickRow) => rows.reduce((n, r) => n + r[key], 0),
    ended = rows.filter((r) => r.ended >= 0);
  return {
    visits: rows.length,
    slowVisits: rows.filter((r) => r.siteSlow + r.menuSlow > 0).length,
    site: { all: sum("site"), slow: sum("siteSlow"), verySlow: sum("siteVerySlow") },
    menu: { all: sum("menu"), slow: sum("menuSlow"), verySlow: sum("menuVerySlow") },
    left: ended.length,
    leftSlow: ended.filter((r) => r.ended > 0).length,
    worst,
  };
}

export type Level = "good" | "quiet" | "look" | "bad" | "unknown";
export interface Check {
  id: "records" | "loads" | "lag" | "online" | "errors" | "plan" | "servers" | "release";
  level: Level;
  text: string;
}
export interface LinkRow {
  link: string;
  visits: number;
  /** Of those, on a phone or tablet. */
  phones: number;
  played: number;
  minutes: number;
}
export interface HealthReply {
  at: number;
  /** The build the server runs, "" when it doesn't say. */
  build: string;
  now: PlayingReply | null;
  people: Record<"played" | "opened", Record<"hour" | "day" | "week", number>> | null;
  /** Visits on a phone or tablet, told that the game needs a computer: all, those that tapped Play, took the link or opened the phone version, and those that did the last two. */
  phones: Record<"day" | "week", { all: number; wanted: number; links: number; tried: number }> | null;
  /** What each link brought in the last linkDays, the busiest first. */
  links: LinkRow[] | null;
  /** Visits of the last 24 hours that were our own tests, left out of all the rest: all, those that played and those that pressed Play. */
  tests: { visits: number; played: number; pressed: number } | null;
  /** `fresh`: those who had never played before. Days since the reader's 13 days ago, and hours up to this one, that had anybody. */
  days: { at: number; people: number; fresh: number }[] | null;
  hours: { at: number; people: number }[] | null;
  visits: Visit[] | null;
  loads: LoadSummary | null;
  maps: MapRow[] | null;
  /** How the website and the menus answered in the last week. */
  clicks: ClickSummary | null;
  battles: BattleSummary | null;
  /** The same week of battles, map by map. */
  battleMaps: MapBattles[] | null;
  errors: ErrorRow[] | null;
  plan: PlanUse | null;
  servers: ServerHours | null;
  places: ServerWhere[] | null;
  /** How the latest release does with players; undefined when it can't be read. */
  release?: Release | null;
  /** What players answered after a battle, the latest first. */
  answers: { count: number; latest: KeptAnswer[] } | null;
  /** Cloudflare refuses some of the questions: what it said, and when the oldest answer still shown came. */
  refused: { why: string; oldest: number | null } | null;
  checks: Check[];
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const unknown = (id: Check["id"], what: string): Check => ({ id, level: "unknown", text: `${what} can't be read just now.` });

/** What went well and what did not in the last 24 hours, and what online play has used this month. What can't be read never counts as fine. */
export function healthChecks(
  r: Pick<HealthReply, "loads" | "maps" | "errors" | "plan" | "servers"> & Partial<Pick<HealthReply, "refused" | "release">>,
  nowMs = 0,
): Check[] {
  const checks: Check[] = [];
  if (r.refused) {
    const { why, oldest } = r.refused;
    checks.push({
      id: "records",
      level: "unknown",
      text: `Cloudflare refuses some questions about the records just now. ${oldest === null ? "" : `Some of what is shown is ${plural(Math.max(1, Math.round((nowMs - oldest) / 60_000)), "minute")} old. `}The page asks again by itself. It said: ${why}`,
    });
  }
  if (r.release !== undefined) checks.push({ id: "release", ...releaseCheck(r.release) });
  if (!r.loads) checks.push(unknown("loads", "How games load"));
  else if (!r.loads.presses) checks.push({ id: "loads", level: "quiet", text: "Nobody has pressed Play in the last 24 hours." });
  else {
    const { presses, bad } = r.loads;
    checks.push({
      id: "loads",
      level: !bad.length ? "good" : bad.length >= 2 && bad.length / presses >= 0.2 ? "bad" : "look",
      text: bad.length
        ? `${bad.length} of ${plural(presses, "Play press", "Play presses")} never opened a battle.`
        : `Every Play press opened the game (${presses}).`,
    });
  }
  const sum = (key: "day_minutes" | "day_frozen" | "day_online" | "day_uneven") => r.maps!.reduce((n, m) => n + m[key], 0);
  if (!r.maps) checks.push(unknown("lag", "How smoothly it runs"), unknown("online", "Online play"));
  else {
    const minutes = sum("day_minutes"),
      frozen = sum("day_frozen"),
      online = sum("day_online"),
      uneven = online ? sum("day_uneven") / online : 0;
    checks.push(
      minutes
        ? {
            id: "lag",
            level: frozen / minutes > 0.1 ? "bad" : frozen / minutes > 0.03 ? "look" : "good",
            text: frozen
              ? `The game froze for a second or more in ${frozen} of ${plural(minutes, "minute")} played.`
              : `No freezes in ${plural(minutes, "minute")} played.`,
          }
        : { id: "lag", level: "quiet", text: "Nobody has played in the last 24 hours." },
      online
        ? {
            id: "online",
            level: uneven > 20 ? "bad" : uneven > 5 ? "look" : "good",
            text: `Online play felt uneven ${Math.round(uneven)}% of the time (${plural(online, "minute")}).`,
          }
        : { id: "online", level: "quiet", text: "Nobody has played online in the last 24 hours." },
    );
  }
  if (!r.errors) checks.push(unknown("errors", "Error reports"));
  else {
    const today = r.errors.filter((e) => e.today > 0 && e.kind !== "csp"),
      reports = today.reduce((n, e) => n + e.today, 0),
      worst = today.filter((e) => e.kind === "lost" || e.kind === "server").reduce((n, e) => n + e.today, 0);
    checks.push({
      id: "errors",
      level: worst >= 3 || reports >= 10 ? "bad" : reports ? "look" : "good",
      text: reports ? `${plural(reports, "error report")}, ${plural(today.length, "different problem")}.` : "No errors reported.",
    });
  }
  checks.push(
    r.plan ? { id: "plan", ...planCheck(r.plan) } : unknown("plan", "What online play has used of the Cloudflare plan"),
    r.servers ? { id: "servers", ...serverCheck(r.servers) } : unknown("servers", "The battle servers' hours"),
  );
  return checks;
}
