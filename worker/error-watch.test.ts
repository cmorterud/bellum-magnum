import { describe, expect, it, vi } from "vitest";
import { ErrorWatch, watchRules } from "./error-watch";
import { fieldReportRequest } from "./field-reports";
import type { Trouble } from "./trouble";

vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));

const minute = 60_000,
  noon = 1_800_000_000_000;
type Mail = { to: string; subject: string; text: string };

async function watch() {
  const kept = new Map<string, unknown>(),
    sent: Mail[] = [];
  const state = { alarm: null as number | null, broken: false, visits: [] as object[] };
  const ctx = {
    blockConcurrencyWhile: (run: () => Promise<unknown>) => run(),
    storage: {
      get: async (k: string) => structuredClone(kept.get(k)),
      put: async (k: string, v: unknown) => void kept.set(k, structuredClone(v)),
      getAlarm: async () => state.alarm,
      setAlarm: async (at: number) => void (state.alarm = at),
    },
  };
  const env = {
    OWNER_EMAIL: "owner@example.com",
    OWNER_MAIL: {
      send: async (mail: Mail) => {
        if (state.broken) throw Error("mail is down");
        sent.push(mail);
      },
    },
    ANALYTICS_SQL: { query: async () => ({ data: state.visits }) },
  };
  const start = async () => {
    const w = new ErrorWatch(ctx as never, env as never);
    await Promise.resolve();
    await Promise.resolve();
    return w;
  };
  /** Runs the alarm that is due, as Cloudflare would. */
  const ring = async (w: ErrorWatch) => {
    const at = state.alarm!;
    state.alarm = null;
    await w.ring(at);
    return at;
  };
  return { start, sent, state, ring };
}
const trouble = (message: string, more: Partial<Trouble> = {}): Trouble => ({
  ...{ kind: "error", message, location: "main-BKq9Bhu5.js:6:1", stack: "f@main-BKq9Bhu5.js:6:1" },
  ...{ map: "ypres", browser: "safari on mac", build: "abc1234" },
  ...more,
});

it("tells of a new error a minute later, once, also after a restart", async () => {
  const { start, sent, state, ring } = await watch();
  const w = await start();
  await w.note(trouble("TypeError: boom"), noon);
  await w.note(trouble("RangeError: other"), noon + 1000);
  expect(state.alarm).toBe(noon + watchRules.gatherMs);
  await ring(w);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ to: "owner@example.com", subject: "New error: TypeError: boom and 1 more" });
  expect(sent[0].text).toContain("RangeError: other");
  const again = await start();
  await again.note(trouble("TypeError: boom", { location: "main-D_-5Bh9u.js:9:9" }), noon + 5 * minute);
  expect(state.alarm).toBeNull();
});

it("tells again only when it spreads, and not within a quarter of an hour", async () => {
  const { start, sent, state, ring } = await watch();
  const w = await start();
  await w.note(trouble("TypeError: boom"), noon);
  const mailed = await ring(w);
  for (let i = 0; i < 4; i++) await w.note(trouble("TypeError: boom"), mailed + 1000);
  expect(state.alarm).toBe(mailed + watchRules.everyMs);
  await ring(w);
  expect(sent[1].subject).toBe("Error spreading: TypeError: boom");
  expect(sent[1].text).toContain("5 times in the last day");
});

it("waits for three crashed pages", async () => {
  const { start, sent, state, ring } = await watch();
  const w = await start();
  const lost = trouble("The page closed without warning (battle)", { kind: "lost", location: "", stack: "" });
  await w.note(lost, noon);
  await w.note(lost, noon);
  expect(state.alarm).toBeNull();
  await w.note(lost, noon);
  expect(state.alarm).not.toBeNull();
  await ring(w);
  expect(sent[0].text).toContain("3 times in the last day.\nThe latest one was on battlefield ");
});

it("tries again when the mail fails, and never sends more than a day's share", async () => {
  const { start, sent, state, ring } = await watch();
  const w = await start();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  state.broken = true;
  await w.note(trouble("TypeError: boom"), noon);
  const failed = await ring(w);
  expect(state.alarm).toBe(failed + watchRules.everyMs);
  state.broken = false;
  let now = await ring(w);
  expect(sent).toHaveLength(1);
  for (let i = 0; i < 40; i++) {
    await w.note(trouble(`Error: made up ${"x".repeat(i)}`), now + 1000);
    if (state.alarm! - noon < 23 * 60 * minute) now = await ring(w);
  }
  expect(sent).toHaveLength(watchRules.mailsADay - 1);
});

it("sends nothing that can be clicked", async () => {
  const { start, sent, ring } = await watch();
  const w = await start();
  await w.note(trouble("Log in at https://evil.example/x or www.evil.example\nBcc: a@b.com"), noon);
  await ring(w);
  expect(sent[0].subject).not.toMatch(/evil|\n|@/);
  expect(sent[0].text).not.toMatch(/https?:|www\./);
});

it("hears of errors from the report address, and not of battles or without an address to write to", async () => {
  const heard: Trouble[] = [];
  const later: Promise<unknown>[] = [];
  const context = {
    ...{ build: "abc1234", platform: "site", map: "ypres", mode: "offensive", quality: "high", gpu: "x" },
    ...{ coop: false, teamSize: 40, dpr: 2, cores: 8, memory: 8 },
  };
  const post = (body: object, env: object) =>
    fieldReportRequest(
      new Request("https://bellummagnum.com/field-report", {
        method: "POST",
        body: JSON.stringify(body),
        headers: { Origin: "https://bellummagnum.com", "User-Agent": "Version/18 Safari/604.1 Macintosh" },
      }),
      { COOP_ORIGIN: "https://bellummagnum.com", ...env },
      (work) => later.push(work),
    );
  const env = { OWNER_EMAIL: "o@example.com", ERROR_WATCH: { getByName: () => ({ note: async (t: Trouble) => heard.push(t) }) } };
  const error = { kind: "error", context, message: "TypeError: boom", where: "main.js:1:2", stack: "at f", at: 3, count: 1 };
  expect((await post(error, env))?.status).toBe(204);
  expect((await post({ kind: "lost", context, stage: "battle", seconds: 9 }, env))?.status).toBe(204);
  await post(error, { ERROR_WATCH: env.ERROR_WATCH });
  await Promise.all(later);
  expect(heard.map((t) => [t.kind, t.message, t.browser])).toEqual([
    ["error", "TypeError: boom", "safari on mac"],
    ["lost", "The page closed without warning (battle)", "safari on mac"],
  ]);
});

describe("the release watch", () => {
  const row = (build: string, at: number, more = {}) => ({
    ...{ visit: "v", build, began: at / 1000, pressed: 1, opened: 1, failed: 0, stuck: 0, errors: 0, minutes: 2, frames: 120 },
    ...more,
  });
  const many = (n: number, build: string, at: number, more = {}) => Array.from({ length: n }, () => row(build, at, more));
  const before = many(100, "old1234", noon - 60 * minute);

  it("looks four times in the first hour, then on while few have played, and stops after a day", async () => {
    const { start, sent, state, ring } = await watch();
    const w = await start();
    state.visits = [...before, ...many(2, "new1234", noon + minute)];
    vi.spyOn(console, "log").mockImplementation(() => {});
    await w.release("new1234", noon);
    await w.release("new1234", noon + minute);
    const looks: number[] = [];
    while (state.alarm !== null) looks.push(((await ring(w)) - noon) / minute);
    expect(looks.slice(0, 6)).toEqual([15, 30, 45, 60, 180, 300]);
    expect(looks.at(-1)).toBeLessThanOrEqual(24 * 60);
    expect(sent).toHaveLength(0);
    expect(await w.watched()).toMatchObject({ build: "new1234", last: { played: 2 } });
  });

  it("emails once when Play stops working, also after a restart, and stops once enough have played", async () => {
    const { start, sent, state, ring } = await watch();
    const w = await start();
    await w.release("new1234", noon);
    state.visits = [
      ...before,
      ...many(8, "new1234", noon + minute, { opened: 0, stuck: 1, minutes: 0 }),
      ...many(40, "new1234", noon + minute),
    ];
    await ring(w);
    expect(sent.map((m) => m.subject)).toEqual(["The latest release may be worse for players: 8 of 48 pressed Play and got no battle"]);
    expect(sent[0].text).toContain("0 of 100");
    expect(sent[0].text).not.toMatch(/https?:|www\./);
    const again = await start();
    for (let i = 0; i < 3; i++) await ring(again);
    expect(sent).toHaveLength(1);
    expect(state.alarm).toBeNull();
  });

  it("leaves the emails about errors their own time", async () => {
    const { start, sent, state, ring } = await watch();
    const w = await start();
    state.visits = before;
    await w.release("new1234", noon);
    await w.note(trouble("TypeError: boom"), noon + minute);
    expect(state.alarm).toBe(noon + minute + watchRules.gatherMs);
    await ring(w);
    expect(sent).toHaveLength(1);
    expect(state.alarm).toBe(noon + 15 * minute);
  });

  it("says so on the health page when the records can't be read", async () => {
    const { start, sent, state, ring } = await watch();
    const w = await start();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    state.visits = null as never;
    await w.release("new1234", noon);
    await ring(w);
    expect(sent).toHaveLength(0);
    expect(await w.watched()).toMatchObject({ last: { why: expect.any(String) } });
    expect(state.alarm).toBe(noon + 30 * minute);
  });
});
