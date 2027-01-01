// Field reports: what real players' browsers hit. Script errors, pages that
// crashed (told by the next visit, src/open-pages.ts), and a
// summary of how smoothly each battle ran (hitches over 100 ms, frame time
// percentiles), go to the Worker (worker/field-reports.ts), which keeps them
// in Workers Analytics Engine for three months. `npm run field-reports` reads
// them back, and so does the owner's private health page (worker/health.ts).
//
// Nothing personal is sent: no identifiers, no addresses, no cookies, no
// stored ids. The GPU name, core count and screen scale say what kind of
// machine it was. Error text is cut to file names (never full URLs) and a
// few hundred characters. Nothing here throws into the game or waits on it.

import { browserScriptError } from "./browser-script-error";
import { isTestBuild } from "./test-run";

/** Frames longer than these (ms) count as a hitch in that band. */
export const hitchBands = [100, 250, 500, 1000] as const;
export const maxErrorReports = 5;
export const maxReportBytes = 4096;
/** Battles shorter than this (s of play) are not reported: a misclick or a quick look. */
export const minBattleSeconds = 20;

export interface FieldContext {
  build: string;
  /** "site", "crazygames", "itch" or another host's short name. */
  platform: string;
  map: string;
  mode: string;
  quality: string;
  gpu: string;
  coop: boolean;
  teamSize: number;
  dpr: number;
  cores: number;
  /** navigator.deviceMemory in GB, 0 when the browser doesn't say. */
  memory: number;
}

export interface ErrorReport {
  kind: "error";
  context: FieldContext;
  message: string;
  /** file:line:column of the throw, file names only. */
  where: string;
  stack: string;
  /** Seconds into the battle, or -1 on the landing page. */
  at: number;
  /** How many times this same error happened before it was sent. */
  count: number;
}

export interface BattleReport {
  kind: "battle";
  context: FieldContext;
  /** Seconds played (not paused, tab visible). */
  seconds: number;
  frames: number;
  /** Hitches per band in hitchBands (each frame counts in its highest band only). */
  hitches: number[];
  worstMs: number;
  /** The worst frame: seconds of play before it, and how much of it (ms) was the game's own work and how much its drawing. The rest was the browser's. */
  worstAt?: number;
  worstWorkMs?: number;
  worstDrawMs?: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  /** Page opened to the first drawn frame (the landing's battlefield), ms; 0 when not measured. */
  pageReadyMs: number;
}

/** A page that crashed or was closed while it hung, reported by the next one (src/open-pages.ts). */
export interface LostReport {
  kind: "lost";
  context: FieldContext;
  /** Whether it was still getting ready or in a battle. */
  stage: "loading" | "ready" | "battle";
  /** Seconds into the battle when it was last heard from, or -1. */
  seconds: number;
}
export const lostStages: readonly string[] = ["loading", "ready", "battle"] satisfies LostReport["stage"][];

export type FieldReport = ErrorReport | BattleReport | LostReport;

const text = (v: unknown, max: number) => typeof v === "string" && v.length <= max;
const num = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

function contextProblem(c: unknown): string | null {
  if (!c || typeof c !== "object") return "No context";
  const x = c as Record<string, unknown>;
  for (const key of ["build", "platform", "map", "mode", "quality"] as const) if (!text(x[key], 64)) return `Bad ${key}`;
  if (!text(x.gpu, 160)) return "Bad gpu";
  if (typeof x.coop !== "boolean") return "Bad coop";
  if (!num(x.teamSize, 0, 256)) return "Bad teamSize";
  if (!num(x.dpr, 0, 16)) return "Bad dpr";
  if (!num(x.cores, 0, 1024)) return "Bad cores";
  if (!num(x.memory, 0, 1024)) return "Bad memory";
  return null;
}

/** Why the Worker refuses a report, or null when it may be kept. */
export function reportProblem(r: unknown): string | null {
  if (!r || typeof r !== "object") return "Not a report";
  const x = r as Record<string, unknown>;
  const context = contextProblem(x.context);
  if (context) return context;
  if (x.kind === "error") {
    if (!text(x.message, 300) || !x.message) return "Bad message";
    if (!text(x.where, 160)) return "Bad where";
    if (!text(x.stack, 1200)) return "Bad stack";
    if (!num(x.at, -1, 86_400)) return "Bad at";
    if (!num(x.count, 1, 1e6)) return "Bad count";
    return null;
  }
  if (x.kind === "battle") {
    if (!num(x.seconds, minBattleSeconds, 86_400)) return "Bad seconds";
    if (!num(x.frames, 1, 1e8)) return "Bad frames";
    if (!Array.isArray(x.hitches) || x.hitches.length !== hitchBands.length || !x.hitches.every((h) => num(h, 0, 1e7)))
      return "Bad hitches";
    for (const key of ["worstMs", "p50Ms", "p95Ms", "p99Ms", "pageReadyMs"] as const) if (!num(x[key], 0, 3_600_000)) return `Bad ${key}`;
    // A page opened before these were sent leaves them out.
    for (const key of ["worstAt", "worstWorkMs", "worstDrawMs"] as const)
      if (x[key] !== undefined && !num(x[key], 0, 3_600_000)) return `Bad ${key}`;
    return null;
  }
  if (x.kind === "lost") {
    if (!lostStages.includes(x.stage as string)) return "Bad stage";
    if (!num(x.seconds, -1, 86_400)) return "Bad seconds";
    return null;
  }
  return "Unknown kind";
}

// A URL in error text becomes its file name: no hosts, paths or query strings.
const urlPattern = /\b(?:https?|blob|chrome-extension|moz-extension|safari-web-extension):\/\/[^\s)'"]*/g;
export function scrub(s: string, max: number): string {
  return s
    .replace(urlPattern, (url) => {
      // A line and column after a query string still belong to the file.
      const position = /[?#]/.test(url) ? (url.match(/(?::\d+){1,2}$/)?.[0] ?? "") : "";
      const path = url.split(/[?#]/)[0];
      return (path.slice(path.lastIndexOf("/") + 1) || "(page)") + position;
    })
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** The first frames of a stack, file names only. */
export function scrubStack(stack: string | undefined): string {
  if (!stack) return "";
  return stack
    .split("\n")
    .map((line) => scrub(line, 200))
    .filter(Boolean)
    .slice(0, 8)
    .join("\n")
    .slice(0, 1200);
}

/** What the page itself spent on a frame, ms. */
export interface FrameSpent {
  work: number;
  draw: number;
}

/** Frame times while playing: hitch bands and percentiles from 1 ms bins. */
export class HitchMeter {
  frames = 0;
  playedMs = 0;
  worstMs = 0;
  /** Of the worst frame: ms played before it, and what the page spent on it. */
  worst = { at: 0, work: 0, draw: 0 };
  readonly hitches = hitchBands.map(() => 0);
  private bins = new Uint32Array(1001);
  add(ms: number, spent?: FrameSpent) {
    if (!Number.isFinite(ms) || ms <= 0) return;
    // A tab left in the background for minutes is not a hitch the player saw.
    if (ms > 30_000) return;
    this.frames++;
    if (ms > this.worstMs) {
      this.worstMs = ms;
      this.worst = { at: this.playedMs, work: spent?.work ?? 0, draw: spent?.draw ?? 0 };
    }
    this.playedMs += ms;
    this.bins[Math.min(1000, Math.floor(ms))]++;
    for (let i = hitchBands.length - 1; i >= 0; i--)
      if (ms > hitchBands[i]) {
        this.hitches[i]++;
        break;
      }
  }
  percentile(p: number) {
    let n = 0;
    const want = Math.ceil(this.frames * p);
    for (let i = 0; i < this.bins.length; i++) {
      n += this.bins[i];
      if (n >= want && n > 0) return i === 1000 ? this.worstMs : Math.min(this.worstMs, i + 1);
    }
    return 0;
  }
}

/** Whether this page sends reports: the live site and portals, never local, previews or automated browsers. */
export function fieldReportsAllowed(env: {
  endpoint: string | undefined;
  hostname: string;
  pathname: string;
  search: string;
  webdriver: boolean;
  build: string;
}): boolean {
  if (!env.endpoint || env.webdriver || isTestBuild(env.build)) return false;
  if (env.hostname === "localhost" || env.hostname === "127.0.0.1" || env.hostname === "[::1]") return false;
  if (env.pathname.includes("/pr-preview/")) return false;
  const params = new URLSearchParams(env.search);
  return (
    !["autoplay", "demo", "playtest", "renderReview", "coopReview", "perf", "netprofile"].some((name) => params.has(name)) &&
    params.get("reports") !== "0"
  );
}

/** The host the game runs on, for grouping reports; never the full address. */
export function platformOf(hostname: string, referrer: string): string {
  const ref = (() => {
    try {
      return referrer ? new URL(referrer).hostname : "";
    } catch {
      return "";
    }
  })();
  const host = `${hostname} ${ref}`;
  if (/crazygames/.test(host)) return "crazygames";
  if (/itch\.(io|zone)/.test(host)) return "itch";
  if (/poki/.test(host)) return "poki";
  if (/github\.io/.test(hostname)) return "pages";
  return "site";
}

type Send = (body: string) => void;

/**
 * Collects errors and battle smoothness and sends them. Each error signature
 * is sent once per page (later repeats only raise its count in the next
 * report of another error, which is fine: the first one is what matters), at
 * most maxErrorReports per page.
 */
export class FieldReporter {
  private sentErrors = new Set<string>();
  private errorCounts = new Map<string, number>();
  private errorsSent = 0;
  private meter?: HitchMeter;
  private battleContext?: FieldContext;
  private pageReadyMs = 0;
  private battleStartedAt = 0;
  /** Told of each error that is sent. */
  heard: (message: string) => void = () => {};
  constructor(
    private send: Send | undefined,
    private context: () => FieldContext,
    private clock: () => number = () => performance.now(),
  ) {}

  get enabled() {
    return !!this.send;
  }

  /** Listens for uncaught errors and rejections on the page. */
  install(target: Pick<Window, "addEventListener">) {
    if (!this.send) return;
    target.addEventListener("error", (e: Event) => {
      const event = e as ErrorEvent;
      // Resource load failures (an image, a script tag) come without a message.
      if (!event.message && !event.error) return;
      if (browserScriptError(event)) return;
      this.error(
        event.error ?? event.message,
        "window",
        event.filename ? `${scrub(event.filename, 80)}:${event.lineno}:${event.colno}` : "",
      );
    });
    target.addEventListener("unhandledrejection", (e: Event) => this.error((e as PromiseRejectionEvent).reason, "promise"));
  }

  /** Reports one caught or uncaught error. Never throws. */
  error(error: unknown, origin: string, where = "") {
    try {
      if (!this.send) return;
      const err = error instanceof Error ? error : undefined;
      const raw = err ? `${err.name}: ${err.message}` : typeof error === "string" ? error : safeString(error);
      const message = scrub(`${origin === "window" ? "" : `[${origin}] `}${raw}`, 300) || "(no message)";
      const stack = scrubStack(err?.stack);
      const firstFrame = stack.split("\n").find((l) => /:\d+:\d+/.test(l)) ?? "";
      const at = where || (firstFrame.match(/([^\s(]+:\d+:\d+)\)?$/)?.[1] ?? "");
      const signature = `${message}|${at}`;
      this.errorCounts.set(signature, (this.errorCounts.get(signature) ?? 0) + 1);
      if (this.sentErrors.has(signature) || this.errorsSent >= maxErrorReports) return;
      this.sentErrors.add(signature);
      this.errorsSent++;
      const report: ErrorReport = {
        kind: "error",
        context: this.battleContext ?? this.context(),
        message,
        where: at.slice(0, 160),
        stack,
        at: this.meter ? Math.min(86_400, Math.round((this.clock() - this.battleStartedAt) / 1000)) : -1,
        count: this.errorCounts.get(signature)!,
      };
      this.post(report);
      this.heard(message);
    } catch {
      /* reporting must never break the game */
    }
  }

  /** A battle starts: its context is taken now. */
  beginBattle() {
    this.endBattle();
    if (!this.send) return;
    try {
      this.battleContext = this.context();
      this.meter = new HitchMeter();
      this.battleStartedAt = this.clock();
    } catch {
      this.meter = undefined;
    }
  }

  /** An earlier page of this browser went without a word. */
  lost(lost: Omit<LostReport, "kind">) {
    if (this.send) this.post({ kind: "lost", ...lost });
  }

  /** What this page is doing now, for the note it leaves (src/open-pages.ts). */
  doing(): Pick<LostReport, "stage" | "seconds"> & { context: FieldContext } {
    if (!this.meter) return { stage: this.pageReadyMs ? "ready" : "loading", seconds: -1, context: this.context() };
    const seconds = Math.min(86_400, Math.round((this.clock() - this.battleStartedAt) / 1000));
    return { stage: "battle", seconds, context: this.battleContext ?? this.context() };
  }

  /** How long the page took to draw its first frame (ms since it was opened); kept from the first call. */
  pageReady(ms: number) {
    if (!this.pageReadyMs && Number.isFinite(ms) && ms > 0) this.pageReadyMs = Math.min(3_600_000, Math.round(ms));
  }

  /** One drawn frame, and what the page spent on it; only frames of play (not paused, tab visible) count. */
  frame(ms: number, playing: boolean, spent?: FrameSpent) {
    if (playing) this.meter?.add(ms, spent);
  }

  /** The battle ends (final whistle, back to the landing, page closed): its summary goes out. */
  endBattle() {
    const meter = this.meter,
      context = this.battleContext;
    this.meter = undefined;
    this.battleContext = undefined;
    if (!meter || !context || !this.send) return;
    const seconds = Math.round(meter.playedMs / 1000);
    if (seconds < minBattleSeconds) return;
    const report: BattleReport = {
      kind: "battle",
      context,
      seconds,
      frames: meter.frames,
      hitches: [...meter.hitches],
      worstMs: Math.round(meter.worstMs),
      worstAt: Math.round(meter.worst.at / 1000),
      worstWorkMs: Math.round(meter.worst.work),
      worstDrawMs: Math.round(meter.worst.draw),
      p50Ms: meter.percentile(0.5),
      p95Ms: meter.percentile(0.95),
      p99Ms: meter.percentile(0.99),
      pageReadyMs: this.pageReadyMs,
    };
    this.post(report);
  }

  private post(report: FieldReport) {
    const body = JSON.stringify(report);
    if (body.length > maxReportBytes || reportProblem(report)) return;
    this.send!(body);
  }
}

function safeString(v: unknown): string {
  try {
    return typeof v === "object" ? (JSON.stringify(v) ?? String(v)) : String(v);
  } catch {
    return "(unprintable)";
  }
}

/**
 * Posts a report: sendBeacon when the page is going away (it survives the
 * unload), else a keepalive fetch. Failures are dropped.
 */
export function beaconSender(endpoint: string, path = "/field-report"): Send {
  const url = new URL(path, endpoint).toString();
  return (body) => {
    try {
      const nav = globalThis.navigator as Navigator | undefined;
      if (nav?.sendBeacon?.(url, new Blob([body], { type: "text/plain" }))) return;
      void fetch(url, { method: "POST", headers: { "Content-Type": "text/plain" }, body, keepalive: true }).catch(() => undefined);
    } catch {
      /* dropped */
    }
  };
}
