// One thing that happened in a visit, as the page sends it (src/visits.ts) and
// the Worker checks and keeps it (worker/visits.ts).

import { fromPattern } from "./came-from";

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
  "notes", // What he did in the battle so far (BattleNotes, battleNumbers); the latest of a battle holds it all.
  "clicks", // How long the website and the menus took to answer since the last one (clickNumbers in src/click-waits.ts).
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

/** What a battle's "notes" carry, in order: which battle of the visit, how far into it he is, and what he did. */
export const battleNumbers = ["battle", "seconds", "shots", "hits", "kills", "deaths", "flags", "calls"] as const;
/** What he used; how often. */
export const battleGear = [
  "grenade",
  "smoke",
  "glasses",
  "blade",
  "rescue",
  "redeploy",
  "tank",
  "car",
  "gun",
  "mortar",
  "fieldGun",
] as const;
export type BattleGear = (typeof battleGear)[number];
/** Seconds into the battle, what happened, and for a death what of. */
export type BattleMoment = [number, "died" | "back" | "kill" | "flag" | "called", string?];
/** The text of a "notes", as JSON (src/battle-notes.ts). */
export interface BattleNotes {
  /** His class. */
  cls: string;
  /** Seconds in which he could have called artillery. */
  ready: number;
  /** Metres he moved. */
  walked: number;
  /** Seconds to his first kill and first flag, -1 for none. */
  kill: number;
  flag: number;
  /** What killed him, and how often. */
  by: Record<string, number>;
  gear: Partial<Record<BattleGear, number>>;
  /** The last things that happened. */
  last: BattleMoment[];
  /** How he is now: on his feet, wounded on the ground, dead, or the battle is over. */
  now: "up" | "down" | "dead" | "over";
  /** Where the page is: still open, out of sight in another tab or app, or closed by him. The latest saying "open" means the page stopped without a word. */
  page?: "open" | "away" | "closed";
  /** Enemy flags he picked up, in capture the flag; `flags` counts those brought home. */
  took?: number;
}

export interface VisitPlace {
  kind: VisitKind;
  map: string;
  mode: string;
  build: string;
  gpu: string;
  quality: string;
  /** Online, where the battle's server runs, as the room said (serverPattern). */
  server?: string;
}
/** A data centre and its country: "ord06 US". */
export const serverPattern = /^[a-z]{3}[0-9]{0,3}( [A-Z]{2})?$/;
export interface VisitEvent extends VisitPlace {
  v: 1;
  visit: string;
  step: VisitStep;
  /** Seconds between this happening and its being sent. */
  ago: number;
  /** "here" and "minute": seconds since this browser's last one, -1 when there was none. */
  since: number;
  /** The link that brought him (src/came-from.ts); pages from before 2026-12-30 don't say. */
  from?: string;
  /** The loading it belongs to, or that its battle came from: when it began, in seconds since 1970; 0 for none. */
  load: number;
  text: string;
  n: number[];
  /** "minute": the seconds it covers, 10 for a battle's first and fewer for a last one; pages from before 2026-12-31 don't say. */
  played?: number;
}

/** Ends the text of a "loading" when the page is out of sight. */
export const inBackground = " (tab in the background)";

export const maxVisitBytes = 2048;
/** The longest text of an event. */
export const textRoom = (step: unknown) => (step === "notes" ? 800 : 160);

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
    ["text", textRoom(x.step)],
  ] as const)
    if (typeof x[key] !== "string" || x[key].length > most) return `Bad ${key}`;
  if (x.from !== undefined && (typeof x.from !== "string" || !fromPattern.test(x.from))) return "Bad from";
  if (x.server !== undefined && (typeof x.server !== "string" || !serverPattern.test(x.server))) return "Bad server";
  if (x.played !== undefined && !num(x.played, 0, 3600)) return "Bad played";
  if (!num(x.ago, 0, 3600)) return "Bad ago";
  if (!num(x.since, -1, 1e9)) return "Bad since";
  if (!num(x.load, 0, 1e11)) return "Bad load";
  if (!Array.isArray(x.n) || x.n.length > 8 || !x.n.every((n) => num(n, -1, 1e7))) return "Bad numbers";
  return null;
}
