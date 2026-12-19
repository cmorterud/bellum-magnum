// The War Office: one running tally of the whole war, across every player's
// battles (bots included). Each battle counts what happens in it and sends
// the counts about once a minute to the co-op Worker (worker/war-office.ts),
// which adds them up. The landing briefing shows the totals ticking upward.
//
// This module holds the rules both sides agree on, so the browser refuses
// what the Worker would refuse before sending.

export const tallyKeys = ["shells", "rounds", "fallen", "wounded", "ground"] as const;
export type TallyKey = (typeof tallyKeys)[number];
export type TallyCounts = Record<TallyKey, number>;

export const tallyLabels: Record<TallyKey, { name: string; one: string }> = {
  shells: { name: "Shells landed", one: "shell landed" },
  rounds: { name: "Rounds fired", one: "round fired" },
  fallen: { name: "Soldiers fallen", one: "soldier fallen" },
  wounded: { name: "Wounded carried back", one: "wounded man carried back" },
  ground: { name: "Positions taken", one: "position taken" },
};

/** Bump when a batch's shape changes; the Worker refuses other versions. */
export const tallyVersion = 1;
/** How often a battle sends what it has counted. */
export const reportEveryMs = 60_000;

// The most one battle can plausibly add in one batch (a minute of play, with
// slack for a late flush and busier fights). A 64-a-side Spring Offensive
// with tanks and zero hour measured at most ~1,100 rounds, ~130 shells and
// ~125 fallen in a minute (2026-12-06). Anything above these comes from an
// edited client.
export const batchCaps: TallyCounts = { shells: 800, rounds: 8_000, fallen: 600, wounded: 300, ground: 20 };
/** A batch may cover at most this long; the game flushes every minute. */
export const maxBatchSeconds = 150;

export const emptyCounts = (): TallyCounts => ({ shells: 0, rounds: 0, fallen: 0, wounded: 0, ground: 0 });
export const countsTotal = (c: TallyCounts) => tallyKeys.reduce((sum, key) => sum + c[key], 0);

export function addCounts(into: TallyCounts, from: Partial<TallyCounts>): TallyCounts {
  for (const key of tallyKeys) into[key] += from[key] ?? 0;
  return into;
}

/** Event fields the tally reads. Kept loose so newer events (stretchers) count without a change here. */
export interface TallyEvent {
  type: string;
  phase?: string;
  action?: string;
  ambient?: boolean;
}

/** Adds one simulation event to the counts. */
export function tallyEvent(counts: TallyCounts, e: TallyEvent): void {
  switch (e.type) {
    case "fire":
      counts.rounds++;
      break;
    case "artilleryImpact":
      if (!e.ambient) counts.shells++;
      break;
    case "gasShellImpact":
    case "shrapnelBurst":
    case "smokeShellImpact":
      counts.shells++;
      break;
    case "mortar":
      if (e.phase === "impact") counts.shells++;
      break;
    case "death":
      counts.fallen++;
      break;
    // A downed soldier patched up by a comrade, or a stretcher party
    // reaching the aid post (the wounds feature).
    case "revived":
      counts.wounded++;
      break;
    case "stretcher":
      if (e.phase === "evacuated") counts.wounded++;
      break;
    case "capture":
      counts.ground++;
      break;
    case "flag":
      if (e.action === "capture") counts.ground++;
      break;
  }
}

export interface TallyBatch {
  v: number;
  seconds: number;
  counts: TallyCounts;
}

/** Why the Worker would refuse a batch, or null when it would add it. */
export function batchProblem(b: unknown): string | null {
  if (!b || typeof b !== "object") return "Not a batch";
  const { v, seconds, counts } = b as Partial<TallyBatch>;
  if (v !== tallyVersion) return "Old game version";
  if (!Number.isInteger(seconds) || seconds! < 1 || seconds! > maxBatchSeconds) return "A batch covers 1 to 150 seconds";
  if (!counts || typeof counts !== "object") return "No counts";
  if (Object.keys(counts).some((key) => !(tallyKeys as readonly string[]).includes(key))) return "Unknown count";
  for (const key of tallyKeys) {
    const n = counts[key];
    if (!Number.isInteger(n) || n < 0) return `${key} must be a whole number`;
    if (n > batchCaps[key]) return `${key} is more than one battle can add`;
  }
  if (countsTotal(counts) === 0) return "Nothing to add";
  return null;
}

/** Counts per address over a rolling window; used by the Worker. */
export class RateLimit {
  private readonly seen = new Map<string, number[]>();
  constructor(
    readonly limit: number,
    readonly windowMs: number,
  ) {}
  /** True when the request is allowed, recording it. */
  take(key: string, now: number): boolean {
    const recent = (this.seen.get(key) ?? []).filter((at) => now - at < this.windowMs);
    if (recent.length >= this.limit) {
      this.seen.set(key, recent);
      return false;
    }
    recent.push(now);
    this.seen.set(key, recent);
    if (this.seen.size > 5_000) {
      for (const [k, times] of this.seen) if (!times.some((at) => now - at < this.windowMs)) this.seen.delete(k);
    }
    return true;
  }
}

export interface WarOfficeReply {
  totals: TallyCounts;
  /** Recent growth per second, for ticking the numbers between fetches. */
  perSecond: TallyCounts;
  /** Server time of the totals, ms. */
  at: number;
}

/** A shields.io endpoint badge: https://shields.io/badges/endpoint-badge */
export interface ShieldsBadge {
  schemaVersion: 1;
  label: string;
  message: string;
  color: string;
  isError?: boolean;
  cacheSeconds: number;
}

/** 1234 -> "1,234", 12345 -> "12.3K", 1234567 -> "1.2M". */
export function compactFigure(n: number): string {
  const v = Math.max(0, Math.floor(Number.isFinite(n) ? n : 0));
  if (v < 10_000) return v.toLocaleString("en-GB");
  const [div, unit] = v >= 1e9 ? [1e9, "B"] : v >= 1e6 ? [1e6, "M"] : [1e3, "K"];
  const scaled = v / div;
  // Round down so the badge never claims more than has happened.
  const shown = scaled >= 100 ? Math.floor(scaled).toString() : (Math.floor(scaled * 10) / 10).toFixed(1).replace(/\.0$/, "");
  return shown + unit;
}

/** The README badge for one War Office counter; without totals it says so instead of failing. */
export function tallyBadge(totals: TallyCounts | undefined, key: TallyKey = "shells"): ShieldsBadge {
  const label = tallyLabels[key].name;
  if (!totals) return { schemaVersion: 1, label, message: "unavailable", color: "lightgrey", isError: true, cacheSeconds: 300 };
  return { schemaVersion: 1, label, message: compactFigure(totals[key]), color: "8a6d3b", cacheSeconds: 300 };
}

export const isTallyKey = (s: string | null): s is TallyKey => s !== null && (tallyKeys as readonly string[]).includes(s);

/** Recent growth per second from per-minute buckets (oldest first, the last may be partial). */
export function ratesFrom(minutes: { minute: number; counts: TallyCounts }[], nowMs: number, spanMinutes = 10): TallyCounts {
  const rate = emptyCounts();
  const current = Math.floor(nowMs / 60_000);
  const whole = minutes.filter((m) => m.minute < current && m.minute >= current - spanMinutes);
  if (!whole.length) return rate;
  for (const m of whole) addCounts(rate, m.counts);
  for (const key of tallyKeys) rate[key] = rate[key] / (spanMinutes * 60);
  return rate;
}

// Which browsers report. Mirrors src/analytics.ts: never automated browsers,
// localhost, PR previews, or the review/autoplay URLs CI and captures use.
// Training is left out by the caller, and co-op battles are counted by the
// co-op room on the Worker, not by its guests.
export interface ReportEnv {
  endpoint: string | undefined;
  hostname: string;
  pathname: string;
  search: string;
  webdriver: boolean;
}
const reviewParams = ["autoplay", "demo", "playtest", "renderReview", "coopReview", "perf", "coop"];
export function reportingAllowed(env: ReportEnv): boolean {
  if (!env.endpoint || env.webdriver) return false;
  if (env.hostname === "localhost" || env.hostname === "127.0.0.1" || env.hostname === "[::1]") return false;
  if (env.pathname.includes("/pr-preview/")) return false;
  const params = new URLSearchParams(env.search);
  return !reviewParams.some((name) => params.has(name));
}

// Which browsers fetch the board. Automated and review browsers never do: CI
// render checks run with no network beyond the page, so a fetch there is a
// browser error that fails the check, and live numbers don't belong in
// recorded screenshots. People on localhost and PR previews still see it.
export function boardAllowed(env: Pick<ReportEnv, "endpoint" | "search" | "webdriver">): boolean {
  if (!env.endpoint || env.webdriver) return false;
  const params = new URLSearchParams(env.search);
  return !reviewParams.some((name) => name !== "coop" && params.has(name));
}

/** Is this a reply the board can show? Anything else counts as the server being unreachable. */
export function replyProblem(r: unknown): string | null {
  if (!r || typeof r !== "object") return "Not a reply";
  const { totals, perSecond } = r as Partial<WarOfficeReply>;
  for (const counts of [totals, perSecond]) {
    if (!counts || typeof counts !== "object") return "Missing counts";
    for (const key of tallyKeys)
      if (typeof counts[key] !== "number" || !Number.isFinite(counts[key]) || counts[key] < 0) return `Bad ${key}`;
  }
  return null;
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const downKey = "sector-control-war-office-down";
/**
 * Waits longer after each failure (30 s, 1, 2, 4… up to 30 minutes) and
 * remembers it for the browser tab, so an unreachable War Office (offline,
 * blocked, down) costs a page at most one failed request per wait.
 */
export class Backoff {
  private failures = 0;
  private until = 0;
  constructor(
    private storage?: Store,
    readonly firstMs = 30_000,
    readonly maxMs = 30 * 60_000,
  ) {
    try {
      const saved = JSON.parse(storage?.getItem(downKey) ?? "null") as { until: number; failures: number } | null;
      if (saved && Number.isFinite(saved.until) && Number.isInteger(saved.failures))
        ({ until: this.until, failures: this.failures } = saved);
    } catch {
      /* Storage can be blocked or hold anything. */
    }
  }
  /** Wall clock, since the wait is shared across page loads. */
  ready(now = Date.now()) {
    return now >= this.until;
  }
  fail(now = Date.now()) {
    this.failures++;
    this.until = now + Math.min(this.maxMs, this.firstMs * 2 ** (this.failures - 1));
    try {
      this.storage?.setItem(downKey, JSON.stringify({ until: this.until, failures: this.failures }));
    } catch {
      /* ignore */
    }
  }
  succeed() {
    if (!this.failures) return;
    this.failures = 0;
    this.until = 0;
    try {
      this.storage?.removeItem(downKey);
    } catch {
      /* ignore */
    }
  }
}

const sessionStore = (): Store | undefined => {
  try {
    return globalThis.sessionStorage;
  } catch {
    return undefined;
  }
};

/**
 * Talks to the War Office. Nothing here throws into the game or waits on the
 * network: a server that is unreachable, slow, erroring or answering
 * nonsense only hides the board and drops reports until the backoff passes.
 */
export class TallyClient {
  private readonly endpoint: URL | undefined;
  constructor(
    base: string | undefined,
    private fetcher: typeof fetch = (...a) => fetch(...a),
    readonly backoff = new Backoff(sessionStore()),
    readonly timeoutMs = 8_000,
  ) {
    try {
      this.endpoint = base ? new URL("/war-office", base) : undefined;
    } catch {
      this.endpoint = undefined;
    }
  }
  get available() {
    return !!this.endpoint;
  }
  /** The totals, or undefined when the War Office can't be reached now. Never rejects. */
  async totals(): Promise<WarOfficeReply | undefined> {
    if (!this.endpoint || !this.backoff.ready()) return undefined;
    const abort = typeof AbortController === "function" ? new AbortController() : undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A hung connection gives up after timeoutMs, even if the fetch ignores the abort.
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        abort?.abort();
        reject(Error("War Office timed out"));
      }, this.timeoutMs);
    });
    try {
      const response = await Promise.race([
        this.fetcher(this.endpoint, { headers: { Accept: "application/json" }, signal: abort?.signal }),
        timeout,
      ]);
      if (!response.ok) throw Error(`War Office error ${response.status}`);
      const reply: unknown = await response.json();
      if (replyProblem(reply)) throw Error("Unreadable War Office reply");
      this.backoff.succeed();
      return reply as WarOfficeReply;
    } catch {
      this.backoff.fail();
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  }
  /**
   * Sends a batch, or drops it while the War Office is unreachable. text/plain
   * keeps it a simple request: no CORS preflight, half the Worker calls.
   */
  send(batch: TallyBatch): void {
    try {
      if (!this.endpoint || batchProblem(batch) || !this.backoff.ready()) return;
      const sent = this.fetcher(this.endpoint, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify(batch),
        keepalive: true,
      });
      void Promise.resolve(sent)
        .then(
          (response) => {
            // 422 is a batch the server judged, not an outage; 429 and 5xx mean wait.
            if (response.ok || response.status === 422) this.backoff.succeed();
            else this.backoff.fail();
          },
          () => this.backoff.fail(),
        )
        .catch(() => undefined);
    } catch {
      this.backoff.fail();
    }
  }
}

const clampToCaps = (c: TallyCounts): TallyCounts => {
  const out = emptyCounts();
  for (const key of tallyKeys) out[key] = Math.min(c[key], batchCaps[key]);
  return out;
};

/** Counts one battle and hands batches to `send` about once a minute. */
export class TallyReporter {
  /** Everything this battle has counted, for the debrief. */
  readonly battle = emptyCounts();
  private pending = emptyCounts();
  private since: number;
  constructor(
    private sendBatch: (b: TallyBatch) => void,
    now: number,
  ) {
    this.since = now;
  }
  observe(events: readonly TallyEvent[]) {
    try {
      for (const e of events) {
        tallyEvent(this.pending, e);
        tallyEvent(this.battle, e);
      }
    } catch {
      /* The tally must never disturb the game. */
    }
  }
  /** Call each frame or so; sends when a minute has passed. */
  tick(now: number) {
    if (now - this.since >= reportEveryMs) this.flush(now);
  }
  /** Sends whatever is pending now (match end, leaving the page). */
  flush(now: number) {
    const seconds = Math.max(1, Math.min(maxBatchSeconds, Math.round((now - this.since) / 1000)));
    this.since = now;
    if (countsTotal(this.pending) === 0) return;
    const counts = clampToCaps(this.pending);
    this.pending = emptyCounts();
    try {
      this.sendBatch({ v: tallyVersion, seconds, counts });
    } catch {
      /* Dropped: the tally is best effort. */
    }
  }
  /** Restarts the clock without sending (after a pause), so a paused minute can't bunch up. */
  resume(now: number) {
    if (now - this.since > reportEveryMs) this.flush(now);
    this.since = now;
  }
}

/**
 * The number a board shows between fetches: the last totals plus the recent
 * rate, never going backward. A fresh fetch below what is shown holds the
 * figure until the real total passes it.
 */
export class TallyTicker {
  private base = emptyCounts();
  private rate = emptyCounts();
  private baseAt = 0;
  private shown = emptyCounts();
  private known = false;
  get ready() {
    return this.known;
  }
  update(reply: WarOfficeReply, now: number) {
    this.base = { ...reply.totals };
    this.rate = { ...reply.perSecond };
    this.baseAt = now;
    if (!this.known) this.shown = { ...reply.totals };
    this.known = true;
  }
  /** Whole numbers to show at `now`. */
  values(now: number): TallyCounts {
    const elapsed = Math.max(0, Math.min(180, (now - this.baseAt) / 1000));
    for (const key of tallyKeys) {
      const projected = Math.floor(this.base[key] + this.rate[key] * elapsed);
      this.shown[key] = Math.max(this.shown[key], projected);
    }
    return { ...this.shown };
  }
}
