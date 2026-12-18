import { describe, expect, it } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
// The classic, narrower Ypres layout, where the lines fire on each other from the start.
import { classicTrenchMap as trenchMap } from "./classic-trench-map";
import {
  RateLimit,
  TallyClient,
  TallyReporter,
  TallyTicker,
  batchCaps,
  batchProblem,
  emptyCounts,
  ratesFrom,
  boardAllowed,
  compactFigure,
  isTallyKey,
  reportingAllowed,
  tallyBadge,
  tallyEvent,
  tallyVersion,
  type TallyBatch,
} from "./war-tally";
import { warOfficeHTML } from "./war-office-board";

const batch = (counts: Partial<TallyBatch["counts"]>, seconds = 60): TallyBatch => ({
  v: tallyVersion,
  seconds,
  counts: { ...emptyCounts(), ...counts },
});

describe("War Office tally", () => {
  it("counts shots, shells, the fallen, the wounded and ground from events", () => {
    const c = emptyCounts();
    for (const e of [
      { type: "fire" },
      { type: "fire" },
      { type: "artilleryImpact" },
      { type: "artilleryImpact", ambient: true },
      { type: "gasShellImpact" },
      { type: "mortar", phase: "launch" },
      { type: "mortar", phase: "impact" },
      { type: "death" },
      { type: "revived" },
      { type: "stretcher", phase: "lifted" },
      { type: "stretcher", phase: "evacuated" },
      { type: "capture" },
      { type: "flag", action: "take" },
      { type: "flag", action: "capture" },
      { type: "damage" },
    ])
      tallyEvent(c, e);
    expect(c).toEqual({ rounds: 2, shells: 3, fallen: 1, wounded: 2, ground: 2 });
  });

  it("counts a real battle's bots, and stays inside one batch's caps for a minute of it", () => {
    const g = new Game(new WorldCollision(trenchMap), true, 30 * 600, 7, undefined, { map: trenchMap, teamSize: 12, zeroHour: false });
    const sent: TallyBatch[] = [];
    let clock = 0;
    const reporter = new TallyReporter((b) => sent.push(b), clock);
    for (let tick = 0; tick < 30 * 60; tick++) {
      g.step(idle());
      reporter.observe(g.events);
      clock += 1000 / 30;
      reporter.tick(clock);
    }
    reporter.flush(clock + 1);
    expect(reporter.battle.rounds).toBeGreaterThan(20);
    expect(sent.length).toBeGreaterThan(0);
    for (const b of sent) expect(batchProblem(b)).toBeNull();
    for (const key of Object.keys(batchCaps) as (keyof typeof batchCaps)[]) expect(reporter.battle[key]).toBeLessThan(batchCaps[key]);
  });

  it("refuses edited or empty batches", () => {
    expect(batchProblem(batch({ rounds: 300, fallen: 4 }))).toBeNull();
    expect(batchProblem(batch({ rounds: batchCaps.rounds + 1 }))).toMatch(/more than one battle/);
    expect(batchProblem(batch({ rounds: -1 }))).toMatch(/whole number/);
    expect(batchProblem(batch({ rounds: 1.5 }))).toMatch(/whole number/);
    expect(batchProblem(batch({}))).toMatch(/Nothing/);
    expect(batchProblem(batch({ rounds: 1 }, 0))).toMatch(/seconds/);
    expect(batchProblem({ ...batch({ rounds: 1 }), v: 0 })).toMatch(/version/);
    expect(batchProblem({ ...batch({ rounds: 1 }), counts: { ...emptyCounts(), rounds: 1, gold: 5 } })).toMatch(/Unknown/);
    expect(batchProblem("rounds=1")).toBe("Not a batch");
  });

  it("sends once a minute, clamped to the caps, and nothing when nothing happened", () => {
    const sent: TallyBatch[] = [];
    const r = new TallyReporter((b) => sent.push(b), 0);
    r.tick(59_000);
    r.observe(Array.from({ length: batchCaps.rounds + 50 }, () => ({ type: "fire" })));
    r.tick(59_999);
    expect(sent).toHaveLength(0);
    r.tick(60_000);
    expect(sent).toEqual([batch({ rounds: batchCaps.rounds })]);
    r.tick(130_000);
    expect(sent).toHaveLength(1);
    expect(r.battle.rounds).toBe(batchCaps.rounds + 50);
  });

  it("limits each address over a rolling window", () => {
    const limit = new RateLimit(2, 60_000);
    expect(limit.take("a", 0)).toBe(true);
    expect(limit.take("a", 1)).toBe(true);
    expect(limit.take("a", 2)).toBe(false);
    expect(limit.take("b", 2)).toBe(true);
    expect(limit.take("a", 60_001)).toBe(true);
  });

  it("works out a rate from whole recent minutes only", () => {
    const now = 100 * 60_000 + 5_000;
    const rate = ratesFrom(
      [
        { minute: 80, counts: { ...emptyCounts(), rounds: 99_999 } },
        { minute: 98, counts: { ...emptyCounts(), rounds: 3_000 } },
        { minute: 99, counts: { ...emptyCounts(), rounds: 3_000 } },
        { minute: 100, counts: { ...emptyCounts(), rounds: 50_000 } },
      ],
      now,
    );
    expect(rate.rounds).toBeCloseTo(6_000 / 600);
  });

  it("ticks between fetches and never runs backward", () => {
    const t = new TallyTicker();
    t.update({ totals: { ...emptyCounts(), rounds: 1000 }, perSecond: { ...emptyCounts(), rounds: 10 }, at: 0 }, 0);
    expect(t.values(0).rounds).toBe(1000);
    expect(t.values(30_000).rounds).toBe(1300);
    t.update({ totals: { ...emptyCounts(), rounds: 1200 }, perSecond: { ...emptyCounts(), rounds: 10 }, at: 0 }, 30_000);
    expect(t.values(30_000).rounds).toBe(1300);
    expect(t.values(40_000).rounds).toBe(1300);
    expect(t.values(50_000).rounds).toBe(1400);
  });

  it("reports only from the live site's real battles", () => {
    const live = {
      endpoint: "https://coop.example",
      hostname: "codymorterud.com",
      pathname: "/sector-control/",
      search: "?map=verdun",
      webdriver: false,
    };
    expect(reportingAllowed(live)).toBe(true);
    expect(reportingAllowed({ ...live, endpoint: undefined })).toBe(false);
    expect(reportingAllowed({ ...live, webdriver: true })).toBe(false);
    expect(reportingAllowed({ ...live, hostname: "localhost" })).toBe(false);
    expect(reportingAllowed({ ...live, pathname: "/sector-control/pr-preview/pr-9/" })).toBe(false);
    for (const p of ["autoplay", "demo", "playtest", "renderReview", "coopReview", "perf", "coop=room"])
      expect(reportingAllowed({ ...live, search: `?map=verdun&${p}` })).toBe(false);
  });

  it("shows the board everywhere but automated and review browsers", () => {
    const live = { endpoint: "https://coop.example", search: "?map=verdun", webdriver: false };
    expect(boardAllowed(live)).toBe(true);
    expect(boardAllowed({ ...live, search: "?coop=room" })).toBe(true);
    expect(boardAllowed({ ...live, endpoint: undefined })).toBe(false);
    expect(boardAllowed({ ...live, webdriver: true })).toBe(false);
    for (const p of ["autoplay", "demo", "playtest", "renderReview", "coopReview", "perf"])
      expect(boardAllowed({ ...live, search: `?map=verdun&${p}` })).toBe(false);
  });

  it("posts batches as simple requests and reads totals", async () => {
    const calls: [string, RequestInit | undefined][] = [];
    const reply = { totals: emptyCounts(), perSecond: emptyCounts(), at: 1 };
    const client = new TallyClient("https://coop.example", async (url, init) => {
      calls.push([String(url), init]);
      return Response.json(reply);
    });
    client.send(batch({ shells: 3 }));
    client.send(batch({ shells: batchCaps.shells + 1 }));
    expect(await client.totals()).toEqual(reply);
    expect(calls).toHaveLength(2);
    expect(calls[0][0]).toBe("https://coop.example/war-office");
    expect(calls[0][1]?.method).toBe("POST");
    expect((calls[0][1]?.headers as Record<string, string>)["Content-Type"]).toBe("text/plain");
    expect(new TallyClient(undefined).available).toBe(false);
  });

  it("tells a debrief what the battle added", () => {
    const html = warOfficeHTML({ ...emptyCounts(), rounds: 1234, fallen: 1 });
    expect(html).toContain("Your battle added <b>1,234</b> rounds fired · <b>1</b> soldier fallen.");
    expect(warOfficeHTML()).not.toContain("Your battle added");
  });
});

describe("War Office README badge", () => {
  it("shortens big figures without rounding up", () => {
    expect(compactFigure(0)).toBe("0");
    expect(compactFigure(9_999)).toBe("9,999");
    expect(compactFigure(12_345)).toBe("12.3K");
    expect(compactFigure(1_000_000)).toBe("1M");
    expect(compactFigure(1_299_999)).toBe("1.2M");
    expect(compactFigure(999_999)).toBe("999K");
    expect(compactFigure(2_500_000_000)).toBe("2.5B");
    expect(compactFigure(Number.NaN)).toBe("0");
  });
  it("builds shields endpoint JSON, and says unavailable without totals", () => {
    expect(tallyBadge({ ...emptyCounts(), shells: 1_234_567 })).toEqual({
      schemaVersion: 1,
      label: "Shells landed",
      message: "1.2M",
      color: "8a6d3b",
      cacheSeconds: 300,
    });
    expect(tallyBadge({ ...emptyCounts(), rounds: 42 }, "rounds").message).toBe("42");
    const down = tallyBadge(undefined);
    expect(down).toMatchObject({ label: "Shells landed", message: "unavailable", isError: true });
    expect(isTallyKey("fallen")).toBe(true);
    expect(isTallyKey("constructor")).toBe(false);
    expect(isTallyKey(null)).toBe(false);
  });
});
