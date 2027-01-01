import { describe, expect, it, vi } from "vitest";
import { clickNumbers } from "../src/click-waits";
import { minuteNumbers, type VisitEvent } from "../src/visit-events";
import { healthReport, healthRequest, type HealthEnv } from "./health";
import { likeliest, type Kept, type Shelf } from "./health-kept";
import { playerArea, serverName } from "./health-places";
import { healthQueries } from "./health-queries";
import {
  healthChecks,
  clickSummary,
  loadIsBad,
  loadList,
  loadSummary,
  type MapRow,
  mapPaces,
  sameErrors,
  visitList,
  withoutTests,
  type EventRow,
  type LoadRow,
} from "./health-report";
import { visitPoint, visitRequest, type VisitsEnv } from "./visits";

vi.mock("cloudflare:workers", () => ({ DurableObject: class {} }));

const now = 1_800_000_000;
const event = (more: Partial<VisitEvent> = {}): VisitEvent => ({
  v: 1,
  visit: "0123456789abcdef",
  step: "minute",
  kind: "alone",
  map: "verdun",
  mode: "offensive",
  build: "abc1234",
  gpu: "",
  quality: "high",
  ago: 0,
  since: -1,
  load: 0,
  text: "",
  n: [],
  ...more,
});
const post = (body: string, headers = {}) =>
  new Request("https://bellummagnum.com/visit", { method: "POST", body, headers: { Origin: "https://bellummagnum.com", ...headers } });

describe("/visit", () => {
  const kept: AnalyticsEngineDataPoint[] = [];
  const env = {
    COOP_ORIGIN: "https://bellummagnum.com",
    VISITS: { writeDataPoint: (p: AnalyticsEngineDataPoint) => void kept.push(p) },
  } as VisitsEnv;
  it("keeps a good event and refuses the rest", async () => {
    expect((await visitRequest(post(JSON.stringify(event())), env))!.status).toBe(204);
    expect(kept).toHaveLength(1);
    expect((await visitRequest(post(JSON.stringify(event({ map: "<b>" }))), env))!.status).toBe(422);
    expect((await visitRequest(post(JSON.stringify(event({ server: "<b>" }))), env))!.status).toBe(422);
    expect((await visitRequest(post("{"), env))!.status).toBe(400);
    expect((await visitRequest(post("x".repeat(3000)), env))!.status).toBe(413);
    expect((await visitRequest(post("{}", { Origin: "https://elsewhere.example" }), env))!.status).toBe(403);
    expect(kept).toHaveLength(1);
    expect(await visitRequest(new Request("https://bellummagnum.com/other"), env)).toBeNull();
  });
  it("leaves nothing of our own tests, and no trace of them in the numbers", async () => {
    const before = kept.length;
    expect((await visitRequest(post(JSON.stringify(event({ build: "abc1234+ · local" }))), env))!.status).toBe(204);
    expect((await visitRequest(post(JSON.stringify(event()), { "User-Agent": "X11; Linux HeadlessChrome/140" }), env))!.status).toBe(204);
    expect(kept).toHaveLength(before);
    const asks = healthQueries(now, now - 3600);
    for (const name of ["people", "days", "hours", "events", "loads", "maps", "links", "battles", "errors", "pageErrors"] as const)
      expect(asks[name].query, name).toContain("blob2 NOT LIKE '% local'");
    // Only the later row names the chip.
    const test = { visit: "t", os: "linux", gpu: "" },
      windows = { visit: "w", os: "windows", gpu: "SwiftShader Device (0x0000C0DE)" };
    expect(withoutTests([test, { ...test, gpu: "SwiftShader Device (0x0000C0DE)" }, windows])).toEqual([windows]);
  });
  it("puts each value where the questions look for it", () => {
    const n = minuteNumbers.map((_, i) => i + 1);
    const point = visitPoint(event({ ago: 5, since: 300, load: 7, n }), "chrome", "windows", now * 1000);
    expect(point.doubles).toEqual([now - 5, now - 305, 7, 5, ...n, 0]);
    // Its place doesn't move when an event has fewer numbers.
    expect(visitPoint(event({ n: [60], played: 10 }), "chrome", "windows", now * 1000).doubles![12]).toBe(10);
    expect(point.blobs!.length).toBeLessThanOrEqual(20);
    const { maps, events } = healthQueries(now, now - 3600);
    const double = (name: (typeof minuteNumbers)[number]) => `double${5 + minuteNumbers.indexOf(name)}`;
    expect(maps.query).toContain(`THEN ${double("fps")} * double13 ELSE ${double("fps")} * 60.0 END) AS pictures`);
    expect(events.query).toContain("double13 AS played");
    expect(maps.query).toContain(`SUM(${double("freezes")}) AS freezes`);
    expect(maps.query).toContain(`THEN ${double("unevenPct")} ELSE 0.0 END) AS uneven`);
    expect(maps.query).toContain(`THEN ${double("ping")} ELSE 0.0 END) AS ping`);
    expect(events.query).toContain("double5 AS n0");
    const { clicks, slowClicks } = healthQueries(now, now - 3600),
      click = (name: (typeof clickNumbers)[number]) => `double${5 + clickNumbers.indexOf(name)}`;
    for (const name of clickNumbers.slice(0, 6)) expect(clicks.query).toContain(`SUM(${click(name)}) AS ${name}`);
    expect(clicks.query).toContain(`argMax(${click("last")}, timestamp) AS ended`);
    expect(slowClicks.query).toContain(`APPROX_MAX(${click("worstMs")}) AS worst`);
  });
  it("keeps which link brought him, and still takes an open page that doesn't say", async () => {
    expect(visitPoint(event({ from: "ig-40-soldiers" }), "chrome", "android", now * 1000).blobs![10]).toBe("ig-40-soldiers");
    expect(visitPoint(event(), "chrome", "android", now * 1000).blobs![10]).toBe("");
    expect(healthQueries(now, now - 3600).links.query).toContain("blob11 AS link");
    expect((await visitRequest(post(JSON.stringify(event({ from: "<b>" }))), env))!.status).toBe(422);
  });
  // Cloudflare refuses the whole question then: "column `battle` not found".
  it("never sorts a grouped answer by a plain column under another name", () => {
    for (const [name, { query }] of Object.entries(healthQueries(now, now - 3600))) {
      const sorted = query.includes(" GROUP BY ") && /ORDER BY (\w+)/.exec(query)?.[1];
      if (sorted) expect(query, name).not.toMatch(new RegExp(`\\b(blob|double|index)\\d+ AS ${sorted}\\b`));
    }
  });
});

const load = (step: string, at: number, waited = 0, more: Partial<LoadRow> = {}): LoadRow => ({
  visit: "a",
  load: now - 600,
  step,
  kind: "alone",
  map: "verdun",
  browser: "safari",
  os: "ios",
  text: "",
  at: now - 600 + at,
  waited: waited * 1000,
  ...more,
});

describe("loads", () => {
  const end = (...rows: LoadRow[]) => loadList(rows, now)[0];
  it("tells how each Play press ended", () => {
    expect(end(load("press", 0), load("battle", 9, 9))).toMatchObject({ end: "opened", waited: 9 });
    expect(end(load("link", 0), load("ready", 4, 4), load("battle", 60, 4))).toMatchObject({ end: "opened", waited: 4 });
    expect(end(load("press", 0), load("loading", 30, 30, { text: "Waiting for the soldiers" }), load("left", 42, 42))).toMatchObject({
      end: "closed",
      waited: 42,
      stage: "Waiting for the soldiers",
    });
    expect(end(load("press", 0), load("loading", 30, 30))).toMatchObject({ end: "silent", waited: 30 });
    expect(end(load("press", 0), load("loading", 540, 540))).toMatchObject({ end: "loading", waited: 540 });
    expect(end(load("press", 0), load("failed", 5, 5, { text: "No connection" }), load("left", 9, 9))).toMatchObject({
      end: "failed",
      stage: "No connection",
    });
  });
  it("doesn't call a loading long when its news is only late", () => {
    // Opened after 17 s, but 72 s after the press only the word at 10 s had come.
    const at = (seconds: number, ...said: number[]) =>
      loadList([load("press", 0), ...said.map((s) => load("loading", s, s))], now - 600 + seconds)[0];
    expect(at(72, 10)).toMatchObject({ end: "loading", waited: 10 });
    expect(loadIsBad(at(72, 10))).toBe(false);
    expect(loadIsBad(at(75, 10, 20, 30, 60))).toBe(true);
    expect(loadIsBad(at(75, 10, 20, 30, 59.99))).toBe(true);
    expect(at(200, 10).end).toBe("silent");
  });
  it("counts a battle as opened when he was heard playing it, though its own word got lost", () => {
    const rows = [load("press", 0), load("loading", 10, 10), load("battle", 5, 5, { visit: "b" })];
    expect(loadSummary(loadList(rows, now)).bad).toMatchObject([{ visit: "a", end: "silent" }]);
    const all = loadSummary(loadList(rows, now, [{ visit: "a", load: now - 600 }]));
    // How long it took isn't known, so it stays out of the usual time.
    expect(all).toMatchObject({ presses: 2, opened: 2, median: 5, bad: [] });
  });
  it("takes a page put in the background for closed, unless it came back", () => {
    const away = load("loading", 12, 12, { text: "Adding the soldiers (tab in the background)" });
    expect(end(load("press", 0), away)).toMatchObject({ end: "closed", waited: 12 });
    expect(end(load("press", 0), away, load("loading", 14, 14, { text: "Adding the soldiers" })).end).toBe("silent");
    expect(end(load("press", 0), away, load("ready", 30, 30)).end).toBe("opened");
  });
  it("counts a press that opens another page once", () => {
    const next = (at: number) => ({ load: now - 600 + at }),
      press = [load("press", 0), load("left", 0.2, 0.2, { text: "Fetching the game" })];
    expect(loadSummary(loadList([...press, load("link", 1, 0, next(1)), load("battle", 9, 8, next(1))], now))).toMatchObject({
      presses: 1,
      opened: 1,
      changedMind: 0,
    });
    expect(loadSummary(loadList([...press, load("link", 90, 0, next(90)), load("battle", 99, 8, next(90))], now)).presses).toBe(2);
    expect(loadSummary(loadList([...press, load("battle", 9, 8, { ...next(1), visit: "b" })], now)).presses).toBe(2);
    // The first page's goodbye never arrived.
    expect(loadSummary(loadList([press[0], load("link", 1, 0, next(1)), load("battle", 9, 8, next(1))], now))).toMatchObject({
      presses: 1,
      bad: [],
    });
  });
  it("doesn't blame the game for a change of mind", () => {
    expect(loadIsBad(end(load("press", 0), load("left", 3, 3)))).toBe(false);
    expect(loadIsBad(end(load("press", 0), load("left", 40, 40)))).toBe(true);
    const all = loadSummary(loadList([load("press", 0), load("left", 3, 3), load("press", 0, 0, { load: now - 50, at: now - 50 })], now));
    expect(all).toMatchObject({ presses: 2, opened: 0, changedMind: 1, loading: 1, bad: [], median: null });
  });
});

const row = (step: string, at: number, more: Partial<EventRow> = {}): EventRow => ({
  ...{
    visit: "a",
    step,
    build: "abc1234",
    kind: "alone",
    map: "verdun",
    mode: "",
    browser: "safari",
    os: "ios",
    text: "",
    gpu: "",
    quality: "",
  },
  ...{ at: now + at, n0: 0, n1: 0, n2: 0, n3: 0, n4: 0, n5: -1, n6: -1, n7: -1 },
  ...more,
});

it("tells each visit's story in order and whether it is still going", () => {
  const visits = visitList(
    [
      row("minute", -20, { n0: 60, n4: 1, n2: 1200, n5: 40, n6: 10 }),
      row("battle", -90),
      row("press", -100),
      row("left", -400, { visit: "b" }),
      row("minute", -400, { visit: "b", n0: 30 }),
      row("minute", -500, { visit: "c" }),
      row("loading", -20, { visit: "d" }),
    ],
    now,
  );
  expect(visits.map((v) => [v.id, v.state])).toEqual([
    ["a", "playing"],
    ["d", "loading"],
    ["b", "gone"],
    ["c", "gone"],
  ]);
  expect(visits[0].events.map((e) => e.step)).toEqual(["press", "battle", "minute"]);
  expect(visits[0]).toMatchObject({ fps: 60, freezes: 1, worstMs: 1200, online: null });
  expect(visits[2].events.at(-1)!.step).toBe("left");
});

it("holds slow clicks before leaving against slow clicks at all", () => {
  const of = (menu: number, menuSlow: number, ended: number) => ({
    site: 10,
    siteSlow: 0,
    siteVerySlow: 0,
    menu,
    menuSlow,
    menuVerySlow: 0,
    ended,
  });
  expect(clickSummary([of(20, 2, 1), of(5, 0, 0), of(5, 0, -1)])).toMatchObject({
    visits: 3,
    slowVisits: 1,
    site: { all: 30, slow: 0 },
    menu: { all: 30, slow: 2 },
    left: 2,
    leftSlow: 1,
  });
  // They come after the battle's last word, and don't bring back somebody who left.
  const [visit] = visitList([row("left", -5), row("clicks", -5), row("minute", -5)], now);
  expect([visit.state, ...visit.events.map((e) => e.step)]).toEqual(["gone", "minute", "clicks", "left"]);
});

it("says where a player and his server are, and when a ping is from an earlier battle", () => {
  const online = { kind: "public", map: "trenches", area: "US east", server: "ord06 US" },
    minutes = [row("minute", -300, { ...online, n5: 130, n6: 2 }), row("minute", -240, { ...online, n5: 140, n6: 4 })];
  const battle = { map: "trenches", server: "Chicago (ORD)", ping: 135, uneven: 3 };
  expect(visitList(minutes, now)[0]).toMatchObject({ area: "United States, east", online: { ...battle, earlier: false } });
  // Alone afterwards there is no server, and that ping isn't this battle's.
  expect(visitList([...minutes, row("minute", -20)], now)[0].online).toEqual({ ...battle, earlier: true });
  // Another battle online, which hasn't measured anything yet.
  const next = row("battle", -20, { ...online, server: "fra03 DE" });
  expect(visitList([...minutes, next], now)[0].online).toMatchObject({ server: "Frankfurt (FRA)", ping: null, earlier: false });
  // Rows from before say neither.
  expect(visitList([row("minute", -20, { kind: "coop", n5: 40, n6: 0 })], now)[0]).toMatchObject({
    area: "",
    online: { server: "", ping: 40 },
  });
});

it("keeps a country, a third of the widest two, and nothing closer", () => {
  const cf = { country: "US", city: "Springfield", region: "Illinois", latitude: "39.8", longitude: "-89.6", postalCode: "62701" };
  expect(playerArea(cf)).toBe("US middle");
  expect(["-122.4", "-71.1", undefined].map((longitude) => playerArea({ ...cf, longitude }))).toEqual(["US west", "US east", "US"]);
  expect(playerArea({ ...cf, country: "FR", longitude: "2.3" })).toBe("FR");
  for (const none of [undefined, {}, { country: "XX" }, { country: "T1" }]) expect(playerArea(none)).toBe("");
  const point = visitPoint(event({ server: "ord06 US" }), "chrome", "mac", now * 1000, playerArea(cf));
  expect(point.blobs!.slice(11)).toEqual(["US middle", "ord06 US"]);
  expect(healthQueries(now, now - 3600).events.query).toContain("blob12 AS area, blob13 AS server");
  expect(serverName("xyz01 NL")).toBe("XYZ, Netherlands");
});

it("weighs a visit's and a map's pace by the time played", () => {
  // An RTX 4060 (30 December 2026): one freeze in the first ten seconds, then a minute at 60.
  const minutes = [row("minute", -80, { n0: 35.6, played: 10 }), row("minute", -20, { n0: 59.8, played: 60 })];
  expect(visitList(minutes, now)[0].fps).toBeCloseTo(56.3, 1);
  // A page from before doesn't say.
  expect(visitList([row("minute", -80, { n0: 30 }), row("minute", -20, { n0: 60 })], now)[0].fps).toBe(45);
  expect(visitList([row("battle", -80)], now)[0].fps).toBeNull();
  const of = { map: "verdun", fps: 48 } as MapRow;
  expect(mapPaces([{ ...of, pictures: 4200, seconds: 70 }, of])!.map((m) => m.fps)).toEqual([60, 48]);
  expect(mapPaces(null)).toBeNull();
});

it("counts the same error once, whatever build it came from", () => {
  const error = { kind: "error", build: "", map: "", browser: "", os: "", reports: 2, today: 1 };
  const rows = [
    { ...error, message: "[frame] TypeError: ab.topSlope", place: "x@main-BKq9Bhu5.js:6:68616", last: 5 },
    { ...error, message: "TypeError: c.topSlope", place: "y@main-BgckR7I5.js:7:11", last: 9 },
    { ...error, message: "RangeError", place: "main-BgckR7I5.js:7:11", last: 7 },
  ];
  expect(sameErrors(rows).map((e) => [e.last, e.reports, e.today])).toEqual([
    [9, 4, 2],
    [7, 2, 1],
  ]);
});

it("counts the reports that come from the release that is live", () => {
  const ask = (build?: string) => healthQueries(now, now - 3600, build).errors.query;
  expect(ask("5bda14d")).toContain("SUM(CASE WHEN blob2 LIKE '5bda14d%' THEN 1 ELSE 0 END) AS current");
  for (const none of [undefined, "", "' OR 1"]) expect(ask(none)).toContain("0 AS current");
  const row = { kind: "lost", message: "The page closed", place: "", build: "124d243", map: "", browser: "", os: "", reports: 2, today: 1 };
  expect(
    sameErrors([
      { ...row, last: 1, current: 1 },
      { ...row, last: 2, current: 2 },
    ])[0].current,
  ).toBe(3);
});

describe("the page", () => {
  const ask = (path: string, env: Partial<HealthEnv>, allowed = true) =>
    healthRequest(new Request(`https://bellummagnum.com${path}`), env as HealthEnv, async () => allowed);
  it("is private", async () => {
    for (const path of ["/health", "/health/", "/health/data", "/health/events?from=1&to=2"])
      expect((await ask(path, {}, false))!.status).toBe(403);
    expect((await healthRequest(new Request("https://bellummagnum.com/health?key=guess"), {} as HealthEnv))!.status).toBe(403);
    expect(await ask("/healthy", {})).toBeNull();
    const page = (await ask("/health", {}))!;
    expect(page.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
    // The script runs: a mistake in its string shows only in a browser otherwise.
    const script = (await page.text()).match(/<script nonce="[^"]+">([\s\S]*)<\/script>/)![1];
    expect(() => new Function(script)).not.toThrow();
  });
  it("gives older events a day at a time", async () => {
    const query = vi.fn(async (_: { query: string; params?: Record<string, unknown> }) => ({
      data: [{ visit: "a" }],
      rows: 1,
      statistics: {},
    }));
    const env = { ANALYTICS_SQL: { query } } as unknown as HealthEnv;
    for (const bad of ["", "?from=5&to=5", `?from=${now}&to=${now + 90_000}`, "?from=x&to=9"])
      expect((await ask(`/health/events${bad}`, env))!.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
    const reply = (await ask(`/health/events?from=${now}&to=${now + 86_400}`, env))!;
    expect(await reply.json()).toEqual([{ visit: "a" }]);
    expect(reply.headers.get("Cache-Control")).toBe("no-store");
    expect(query.mock.calls[0][0].params).toEqual({ from: "2027-01-15T08:00:00.000Z", to: "2027-01-16T08:00:00.000Z" });
    expect((await ask("/health/events?from=1&to=2", {}))!.status).toBe(503);
  });
  it("never calls it fine when the records can't be read", async () => {
    const reply = await healthReport({} as HealthEnv, now * 1000, now - 3600);
    expect(reply).toMatchObject({ now: null, people: null, loads: null, maps: null, errors: null });
    expect(new Set(reply.checks.map((c) => c.level))).toEqual(new Set(["unknown"]));
  });
  it("answers although an earlier request was closed before its numbers came", async () => {
    vi.useFakeTimers({ now: now * 1000 });
    let asks = 0;
    const never = { ANALYTICS_SQL: { query: () => (asks++, new Promise(() => {})) } } as unknown as HealthEnv;
    const env = { ANALYTICS_SQL: { query: async () => (asks++, { data: [], rows: 0, statistics: {} }) } } as unknown as HealthEnv;
    const path = `/health/data?since=${(now - 3600) * 1000}`;
    void ask(path, never);
    await vi.advanceTimersByTimeAsync(1000);
    expect((await ask(path, env))!.status).toBe(200);
    // And that answer is kept for the next one.
    const before = asks;
    expect((await ask(path, env))!.status).toBe(200);
    expect(asks).toBe(before);
    vi.useRealTimers();
  });
  it("takes the usual answer when the database gives some with rows missing or counted twice", async () => {
    const answer = (...n: number[]) => n.map((minutes) => ({ map: "verdun", minutes, fps: minutes / 3 }));
    expect(likeliest([answer(), answer(5), answer(5, 3), answer(5, 3), answer()])).toEqual(answer(5, 3));
    expect(likeliest([answer(), answer(), answer(), answer(4)])).toEqual(answer(4));
    expect(likeliest([answer(12), answer(33), answer(33), answer(60)])).toEqual(answer(33));
    // One row of nothing but zeros is an empty answer too.
    expect(likeliest([answer(0), answer(0), answer(7)])).toEqual(answer(7));
    expect(likeliest([answer(), answer()])).toEqual([]);
    expect(likeliest([])).toBeUndefined();
    let asks = 0;
    const query = async ({ query }: { query: string }) => {
      const data = query.includes("double3 > 0") && ++asks > 3 ? [load("press", 0), load("battle", 9, 9)] : [];
      return { data, rows: data.length, statistics: {} };
    };
    const env = { ANALYTICS_SQL: { query } } as unknown as HealthEnv;
    expect((await healthReport(env, now * 1000, now - 3600)).loads).toMatchObject({ presses: 1, opened: 1 });
  });
  describe("when Cloudflare refuses questions", () => {
    const minute = 60_000,
      start = now * 1000;
    function database() {
      const db = { asks: 0, refuses: false };
      const query = async ({ query }: { query: string }) => {
        db.asks++;
        if (db.refuses) throw new Error("rate limiter budget depleted");
        const data = query.includes("double3 > 0") ? [load("press", 0), load("battle", 9, 9)] : [{ people: 1 }];
        return { data, rows: data.length, statistics: {} };
      };
      return { db, env: { ANALYTICS_SQL: { query } } as unknown as HealthEnv };
    }
    it("asks each question no more often than its answer changes", async () => {
      const { db, env } = database(),
        memory = new Map<string, Kept>();
      // An hour of a page that looks every 30 seconds.
      for (let t = 0; t < 60 * minute; t += minute / 2) await healthReport(env, start + t, now - 3600, memory);
      // Within what Cloudflare's other analytics API allows in five minutes: 300.
      expect(db.asks / 12).toBeLessThan(100);
    });
    it("shows the last good answers and says how old they are and why", async () => {
      const { db, env } = database(),
        memory = new Map<string, Kept>();
      expect((await healthReport(env, start, now - 3600, memory)).refused).toBeNull();
      db.refuses = true;
      const reply = await healthReport(env, start + 20 * minute, now - 3600, memory);
      expect(reply.loads).toMatchObject({ presses: 1, opened: 1 });
      expect(reply.refused).toEqual({ why: "Error: rate limiter budget depleted", oldest: start });
      const said = reply.checks.find((c) => c.id === "records")!;
      expect(said).toMatchObject({ level: "unknown" });
      expect(said.text).toContain("20 minutes old");
      db.refuses = false;
      expect((await healthReport(env, start + 22 * minute, now - 3600, memory)).refused).toBeNull();
    });
    it("asks less and less while it is refused", async () => {
      const { db, env } = database(),
        memory = new Map<string, Kept>();
      db.refuses = true;
      const during = async (from: number, to: number) => {
        const before = db.asks;
        for (let t = from; t < to; t += minute / 2) await healthReport(env, start + t, now - 3600, memory);
        return db.asks - before;
      };
      // Three tries of each of the 18 questions, at 0, 1, 3, 7, 15 and 30 minutes, then every 15.
      expect(await during(0, 30 * minute)).toBe(5 * 54);
      expect(await during(30 * minute, 60 * minute)).toBe(2 * 54);
    });
    it("shares the answers between copies of the Worker, and does without when the store fails", async () => {
      const { db, env } = database(),
        store = new Map<string, Kept>();
      const shelf: Shelf = { healthKept: async () => [...store.values()], keepHealth: async (k) => void store.set(k.name, k) };
      const shared = { ...env, PLAYING_NOW: { getByName: () => ({ ...shelf, report: async () => null }) } } as unknown as HealthEnv;
      await healthReport(shared, start, now - 3600);
      const before = db.asks;
      expect((await healthReport(shared, start + 1000, now - 3600)).loads).toMatchObject({ presses: 1 });
      expect(db.asks).toBe(before);
      const broken = {
        ...env,
        PLAYING_NOW: {
          getByName: () => ({
            healthKept: () => Promise.reject(new Error("old code")),
            keepHealth: () => Promise.reject(new Error("old code")),
          }),
        },
      };
      expect((await healthReport(broken as unknown as HealthEnv, start, now - 3600)).loads).toMatchObject({ presses: 1 });
    });
  });
  it("tells new players of each day from those who came back, and what each link brought", async () => {
    const link = { link: "ig-40-soldiers", visits: 9, phones: 7, played: 2, minutes: 31 };
    const query = async ({ query }: { query: string }) => {
      const data = query.includes(" AS fresh") ? [{ slot: 0, people: 5, fresh: 3 }] : query.includes(" AS link") ? [link] : [];
      return { data, rows: data.length, statistics: {} };
    };
    const reply = await healthReport({ ANALYTICS_SQL: { query } } as unknown as HealthEnv, now * 1000, now - 3600);
    expect(reply.days).toEqual([{ at: now - 3600, people: 5, fresh: 3 }]);
    expect(reply.links).toEqual([link]);
  });
  it("asks the battle servers for their hours", async () => {
    const env = {
      ANALYTICS_SQL: { query: async () => ({ data: [], rows: 0, statistics: {} }) },
      BATTLES: { hours: async () => ({ hours: 3, limit: 100 }) },
    } as unknown as HealthEnv;
    const { servers, checks } = await healthReport(env, now * 1000, now - 3600);
    expect(servers).toEqual({ hours: 3, limit: 100 });
    expect(checks.find((c) => c.id === "servers")?.level).toBe("good");
  });
  it("shows the graphics chip's name, also of a visit from when the driver was kept", () => {
    const row = { ...load("minute", now), gpu: "ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 (0x00002882) Direct3D11 vs_5_0 ps_5_0, D3D11)" };
    expect(visitList([row as unknown as EventRow], now)[0].gpu).toBe("NVIDIA GeForce RTX 4060");
  });
  it("keeps the chip's name and not its driver", () => {
    const point = visitPoint(
      event({ gpu: "ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)" }),
      "safari",
      "mac",
      now * 1000,
    );
    expect(point.blobs![8]).toBe("Apple M3");
  });
  it("tells each battle once, by its latest note", () => {
    const note = (at: number, seconds: number): EventRow =>
      ({
        ...load("notes", at, 0, { text: '{"cls":"medic","now":"dead","last":[[9,"died","gas"]]}' }),
        ...{ build: "", mode: "", gpu: "", quality: "", n0: 7, n1: seconds, n2: 5, n3: 0, n4: 0, n5: 1, n6: 0, n7: 0 },
      }) as EventRow;
    const left = { ...note(600, 0), step: "left", text: "" };
    const [visit] = visitList([left, note(600, 90), note(540, 30)], now);
    expect(visit.state).toBe("gone");
    expect(visit.events.map((e) => e.step)).toEqual(["notes", "left"]);
    expect(visit.events[0].story!.join(" ")).toMatch(
      /^In 1:30 of battle as a medic: 5 shots.*died to gas at 0:09, and was waiting to come back\.$/,
    );
  });
  it("is quiet when nobody has played yet", async () => {
    const env = { ANALYTICS_SQL: { query: async () => ({ data: [], rows: 0, statistics: {} }) } } as unknown as HealthEnv;
    const { checks, people, phones } = await healthReport(env, now * 1000, now - 3600);
    expect(phones!.week).toEqual({ all: 0, wanted: 0, links: 0, tried: 0 });
    expect(people!.played).toEqual({ hour: 0, day: 0, week: 0 });
    expect(checks.map((c) => c.level)).toEqual(["quiet", "quiet", "quiet", "good", "good", "unknown"]);
  });
  it("raises the alarm when Play presses never open a battle", () => {
    const rows = [1, 2, 3].flatMap((i) => [load("press", 0, 0, { visit: `v${i}` }), load("left", 50, 50, { visit: `v${i}` })]);
    const [check] = healthChecks({
      loads: loadSummary(loadList(rows, now)),
      maps: [],
      errors: [],
      plan: null,
      servers: null,
    });
    expect(check).toMatchObject({ level: "bad", text: "3 of 3 Play presses never opened a battle." });
  });
});
