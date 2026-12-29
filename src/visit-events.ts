// One thing that happened in a visit, as the page sends it (src/visits.ts) and
// the Worker checks and keeps it (worker/visits.ts).

export const visitPath = "/visit";
export const visitSteps = [
  "here", // The page is open and somebody is at it.
  "press", // Play pressed: the loading cover is up.
  "link", // The same, from a link or a refresh.
  "phone", // No mouse here: he is told it needs a computer (phoneSteps).
  "loading", // Still loading; the text says at what.
  "ready", // Loaded, and waiting for a click.
  "battle", // The battle is on screen.
  "screen", // A lobby or a briefing is, instead.
  "failed", // The cover says that it went wrong.
  "minute", // A minute of play with somebody at the controls (minuteNumbers).
  "end", // The battle is over: kills and deaths.
  "error", // A script error: a number (onPage) when no field report tells of it too.
  "left", // The page is closed.
] as const;
/** What a "phone" says: he saw the notice, tapped Play all the same, took the link for his computer, or opened the phone version. */
export const phoneSteps = ["told", "play", "link", "try"] as const;
export type VisitStep = (typeof visitSteps)[number];
export const visitKinds = ["site", "alone", "practice", "coop", "public"] as const;
export type VisitKind = (typeof visitKinds)[number];

/** What a "minute" carries, in order; ping, uneven and gap are -1 when playing alone. */
export const minuteNumbers = ["fps", "p95Ms", "worstMs", "hitches", "freezes", "ping", "unevenPct", "gapMs"] as const;

export interface VisitPlace {
  kind: VisitKind;
  map: string;
  mode: string;
  build: string;
  gpu: string;
  quality: string;
}
export interface VisitEvent extends VisitPlace {
  v: 1;
  visit: string;
  step: VisitStep;
  /** Seconds between this happening and its being sent. */
  ago: number;
  /** "here" and "minute": seconds since this browser's last one, -1 when there was none. */
  since: number;
  /** The loading it belongs to: when it began, in seconds since 1970; 0 for none. */
  load: number;
  text: string;
  n: number[];
}

export const maxVisitBytes = 1024;

const num = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
/** Why the Worker refuses an event, or null when it may be kept. */
export function visitProblem(e: unknown): string | null {
  if (!e || typeof e !== "object") return "Not an event";
  const x = e as Record<string, unknown>;
  if (x.v !== 1) return "Old game version";
  if (typeof x.visit !== "string" || !/^[0-9a-f]{16}$/.test(x.visit)) return "Bad visit";
  if (!(visitSteps as readonly unknown[]).includes(x.step)) return "Bad step";
  if (!(visitKinds as readonly unknown[]).includes(x.kind)) return "Bad kind";
  for (const key of ["map", "mode"] as const) if (typeof x[key] !== "string" || !/^[a-z0-9-]{0,40}$/.test(x[key])) return `Bad ${key}`;
  for (const [key, most] of [
    ["build", 64],
    ["gpu", 160],
    ["quality", 32],
    ["text", 160],
  ] as const)
    if (typeof x[key] !== "string" || x[key].length > most) return `Bad ${key}`;
  if (!num(x.ago, 0, 3600)) return "Bad ago";
  if (!num(x.since, -1, 1e9)) return "Bad since";
  if (!num(x.load, 0, 1e11)) return "Bad load";
  if (!Array.isArray(x.n) || x.n.length > 8 || !x.n.every((n) => num(n, -1, 1e7))) return "Bad numbers";
  return null;
}
