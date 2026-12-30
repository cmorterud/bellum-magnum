import { describe, expect, it } from "vitest";
import {
  FieldReporter,
  HitchMeter,
  fieldReportsAllowed,
  maxErrorReports,
  platformOf,
  reportProblem,
  scrub,
  scrubStack,
  type FieldContext,
} from "./field-reports";

const context: FieldContext = {
  build: "abc1234",
  platform: "site",
  map: "ypres",
  mode: "offensive",
  quality: "high",
  gpu: "ANGLE (Apple, Apple M3, OpenGL 4.1)",
  coop: false,
  teamSize: 50,
  dpr: 2,
  cores: 8,
  memory: 8,
};

function reporter(clock = { t: 0 }) {
  const sent: unknown[] = [];
  const r = new FieldReporter(
    (body) => sent.push(JSON.parse(body)),
    () => context,
    () => clock.t,
  );
  return { r, sent, clock };
}

describe("field reports", () => {
  it("cuts URLs in error text down to file names", () => {
    expect(scrub("failed at https://bellummagnum.com/assets/main-abc.js?x=1:10:5 now", 300)).toBe("failed at main-abc.js:10:5 now");
    expect(scrub("blob:https://x.com/1234-5678 broke", 300)).toBe("blob:1234-5678 broke");
    expect(scrubStack("Error: x\n    at f (https://a.b/c/d.js:1:2)\n    at g (https://a.b/e.js:3:4)")).toBe(
      "Error: x\nat f (d.js:1:2)\nat g (e.js:3:4)",
    );
  });

  it("sends each error once and at most a handful per page", () => {
    const { r, sent } = reporter();
    const boom = new Error("boom");
    r.error(boom, "frame");
    r.error(boom, "frame");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ kind: "error", message: "[frame] Error: boom", at: -1, count: 1 });
    for (let i = 0; i < 20; i++) r.error(new Error(`other ${i}`), "frame");
    expect(sent).toHaveLength(maxErrorReports);
    for (const report of sent) expect(reportProblem(report)).toBeNull();
  });

  it("never throws on odd rejection values", () => {
    const { r, sent } = reporter();
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => r.error(circular, "promise")).not.toThrow();
    expect(() => r.error(undefined, "promise")).not.toThrow();
    expect(sent.length).toBeGreaterThan(0);
  });

  it("summarises a battle's hitches and skips very short battles", () => {
    const { r, sent, clock } = reporter();
    r.pageReady(4200);
    r.beginBattle();
    for (let i = 0; i < 100; i++) r.frame(16, true);
    r.endBattle();
    expect(sent).toHaveLength(0);

    r.beginBattle();
    for (let i = 0; i < 1800; i++) r.frame(16.7, true);
    r.frame(120, true);
    r.frame(600, true);
    r.frame(2000, false); // paused: not counted
    r.frame(1300, true, { work: 900, draw: 250 });
    clock.t = 60_000;
    r.endBattle();
    expect(sent).toHaveLength(1);
    const report = sent[0] as Record<string, unknown>;
    expect(report).toMatchObject({ kind: "battle", hitches: [1, 0, 1, 1], worstMs: 1300, p50Ms: 17, pageReadyMs: 4200 });
    // Half a minute of play before the worst frame, and whose doing it was.
    expect(report).toMatchObject({ worstAt: 31, worstWorkMs: 900, worstDrawMs: 250 });
    expect(reportProblem(report)).toBeNull();
    // A page opened before a deploy still sends the old report.
    const { worstAt: _at, worstWorkMs: _work, worstDrawMs: _draw, ...older } = report;
    expect(reportProblem(older)).toBeNull();
    expect(reportProblem({ ...report, worstWorkMs: "900" })).toBe("Bad worstWorkMs");
    r.endBattle();
    expect(sent).toHaveLength(1);
  });

  it("counts a hitch only in its highest band and ignores tabs left asleep", () => {
    const m = new HitchMeter();
    m.add(101);
    m.add(251);
    m.add(999);
    m.add(45_000);
    expect(m.hitches).toEqual([1, 1, 1, 0]);
    expect(m.frames).toBe(3);
  });

  it("does nothing without a sender", () => {
    const r = new FieldReporter(undefined, () => context);
    expect(r.enabled).toBe(false);
    r.error(new Error("x"), "frame");
    r.beginBattle();
    r.frame(16, true);
    r.endBattle();
  });

  it("only reports from the live site and portals", () => {
    const live = {
      endpoint: "https://bellummagnum.com",
      hostname: "bellummagnum.com",
      pathname: "/",
      search: "",
      webdriver: false,
      build: "abc1234",
    };
    expect(fieldReportsAllowed(live)).toBe(true);
    expect(fieldReportsAllowed({ ...live, search: "?coop=sq-abc" })).toBe(true);
    expect(fieldReportsAllowed({ ...live, webdriver: true })).toBe(false);
    expect(fieldReportsAllowed({ ...live, build: "abc1234+ · local" })).toBe(false);
    expect(fieldReportsAllowed({ ...live, build: "abc1234 · PR 12" })).toBe(false);
    expect(fieldReportsAllowed({ ...live, hostname: "127.0.0.1" })).toBe(false);
    expect(fieldReportsAllowed({ ...live, pathname: "/pr-preview/pr-12/" })).toBe(false);
    expect(fieldReportsAllowed({ ...live, search: "?playtest" })).toBe(false);
    expect(fieldReportsAllowed({ ...live, search: "?reports=0" })).toBe(false);
    expect(fieldReportsAllowed({ ...live, endpoint: undefined })).toBe(false);
  });

  it("names the host without keeping the address", () => {
    expect(platformOf("bellummagnum.com", "")).toBe("site");
    expect(platformOf("games.crazygames.com", "")).toBe("crazygames");
    expect(platformOf("bellummagnum.com", "https://www.crazygames.com/game/x")).toBe("crazygames");
    expect(platformOf("html-classic.itch.zone", "")).toBe("itch");
    expect(platformOf("x.com", "not a url")).toBe("site");
  });

  it("refuses malformed reports", () => {
    expect(reportProblem(null)).not.toBeNull();
    expect(reportProblem({ kind: "error", context })).not.toBeNull();
    expect(reportProblem({ kind: "battle", context: { ...context, gpu: 5 } })).not.toBeNull();
    expect(reportProblem({ kind: "nope", context })).toBe("Unknown kind");
  });
});
