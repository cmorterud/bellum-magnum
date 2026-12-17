// The War Office is decoration: when it can't be reached, is slow, errors or
// answers nonsense, the game carries on and nothing throws.
import { describe, expect, it } from "vitest";
import { Backoff, TallyClient, TallyReporter, emptyCounts, tallyVersion, type TallyBatch } from "./war-tally";

const batch: TallyBatch = { v: tallyVersion, seconds: 60, counts: { ...emptyCounts(), rounds: 40 } };
const good = { totals: { ...emptyCounts(), rounds: 9 }, perSecond: emptyCounts(), at: 1 };
const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  };
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function client(answer: () => Promise<Response> | Response, timeoutMs = 8_000) {
  const calls: string[] = [];
  const c = new TallyClient(
    "https://coop.example",
    (async (_url: unknown, init?: RequestInit) => {
      calls.push(init?.method ?? "GET");
      return answer();
    }) as typeof fetch,
    new Backoff(),
    timeoutMs,
  );
  return { c, calls };
}

describe("War Office out of reach", () => {
  for (const [name, answer] of [
    ["is unreachable (DNS, offline, CORS, blocked)", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["answers 500", () => new Response("boom", { status: 500 })],
    ["refuses the origin with 403", () => new Response("Origin not allowed", { status: 403 })],
    ["answers 404", () => new Response("", { status: 404 })],
    ["answers HTML instead of JSON", () => new Response("<html>captive portal</html>", { status: 200 })],
    ["answers JSON of the wrong shape", () => Response.json({ totals: { rounds: "lots" } })],
    ["answers negative or infinite numbers", () => Response.json({ ...good, totals: { ...good.totals, shells: -5 } })],
    [
      "throws while fetching",
      () => {
        throw Error("fetch blew up");
      },
    ],
  ] as [string, () => Promise<Response> | Response][]) {
    it(`shows nothing and backs off when it ${name}`, async () => {
      const { c, calls } = client(answer);
      await expect(c.totals()).resolves.toBeUndefined();
      await expect(c.totals()).resolves.toBeUndefined();
      expect(calls).toHaveLength(1);
      expect(c.backoff.ready()).toBe(false);
      c.send(batch);
      expect(calls).toHaveLength(1);
    });
  }

  it("gives up on a server that never answers", async () => {
    let aborted = false;
    const c = new TallyClient(
      "https://coop.example",
      ((_u: unknown, init?: RequestInit) => {
        init?.signal?.addEventListener("abort", () => {
          aborted = true;
        });
        return new Promise<Response>(() => undefined);
      }) as typeof fetch,
      new Backoff(),
      30,
    );
    const started = Date.now();
    await expect(c.totals()).resolves.toBeUndefined();
    expect(Date.now() - started).toBeLessThan(2_000);
    expect(aborted).toBe(true);
  });

  it("drops reports quietly when sending fails, and waits before the next", async () => {
    const { c, calls } = client(() => Promise.reject(new TypeError("Failed to fetch")));
    expect(() => c.send(batch)).not.toThrow();
    await settle();
    expect(c.backoff.ready()).toBe(false);
    c.send(batch);
    expect(calls).toEqual(["POST"]);
  });

  it("backs off on 429 and 5xx, but not on a refused batch", async () => {
    for (const [status, waits] of [
      [429, true],
      [503, true],
      [422, false],
      [204, false],
    ] as const) {
      const { c } = client(() => new Response(null, { status }));
      c.send(batch);
      await settle();
      await settle();
      expect(c.backoff.ready(), String(status)).toBe(!waits);
    }
  });

  it("survives a fetch that throws synchronously and a missing or broken URL", async () => {
    const thrower = new TallyClient(
      "https://coop.example",
      (() => {
        throw Error("no fetch here");
      }) as typeof fetch,
      new Backoff(),
    );
    expect(() => thrower.send(batch)).not.toThrow();
    await expect(thrower.totals()).resolves.toBeUndefined();
    for (const base of [undefined, "", "not a url"]) {
      const c = new TallyClient(base, (() => {
        throw Error("must not be called");
      }) as typeof fetch);
      expect(c.available).toBe(false);
      await expect(c.totals()).resolves.toBeUndefined();
      expect(() => c.send(batch)).not.toThrow();
    }
  });

  it("recovers once the War Office answers again", async () => {
    let up = false;
    const backoff = new Backoff(undefined, 0);
    const c = new TallyClient(
      "https://coop.example",
      (async () => (up ? Response.json(good) : new Response("", { status: 502 }))) as typeof fetch,
      backoff,
    );
    await expect(c.totals()).resolves.toBeUndefined();
    up = true;
    await expect(c.totals()).resolves.toEqual(good);
  });

  it("keeps counting the battle when a report can't be sent", () => {
    const r = new TallyReporter(() => {
      throw Error("network gone");
    }, 0);
    r.observe([{ type: "fire" }, { type: "death" }]);
    expect(() => r.tick(60_000)).not.toThrow();
    expect(() => r.flush(61_000)).not.toThrow();
    expect(() => r.observe([null as never, { type: "fire" }])).not.toThrow();
    expect(r.battle.fallen).toBe(1);
  });
});

describe("Backoff", () => {
  it("doubles from 30 s up to 30 minutes and resets on success", () => {
    const b = new Backoff();
    const waits: number[] = [];
    for (let i = 0; i < 9; i++) {
      b.fail(0);
      let t = 0;
      while (!b.ready(t)) t += 1_000;
      waits.push(t / 1000);
    }
    expect(waits).toEqual([30, 60, 120, 240, 480, 960, 1800, 1800, 1800]);
    b.succeed();
    expect(b.ready(0)).toBe(true);
  });

  it("remembers an outage across page loads in the tab, and ignores junk storage", () => {
    const store = memory();
    new Backoff(store).fail(1_000);
    expect(new Backoff(store).ready(1_000)).toBe(false);
    expect(new Backoff(store).ready(1_000 + 30_000)).toBe(true);
    new Backoff(store).succeed();
    store.setItem("sector-control-war-office-down", "{not json");
    expect(new Backoff(store).ready(0)).toBe(true);
    const blocked = {
      getItem: () => {
        throw Error("SecurityError");
      },
      setItem: () => {
        throw Error("SecurityError");
      },
      removeItem: () => {
        throw Error("SecurityError");
      },
    };
    const b = new Backoff(blocked);
    expect(() => {
      b.fail(0);
      b.succeed();
    }).not.toThrow();
  });
});
