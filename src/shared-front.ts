// The shared front: one line, moved by everybody's wins. A battle won, alone
// or online, pushes the winner's enemy back in the part of the front it was
// fought in. The line starts again every Monday. It never changes a battle.
//
// The rules both sides agree on: the server (worker/front-book.ts) keeps the
// line, and the page shows it (src/front-words.ts, src/site/front-view.ts).
// A battlefield says which part it belongs to on its card (src/maps/).

/**
 * Whether players have it. Until then only an address with ?front shows it:
 * ?front asks the server, ?front=demo makes up a week in the browser.
 */
export const frontForEverybody: boolean = false;
/** What an address asks for: "live", "demo" or nothing. */
export function frontShown(search: string, everybody = frontForEverybody): "live" | "demo" | undefined {
  const asked = new URLSearchParams(search).get("front");
  return asked === "demo" ? "demo" : asked !== null || everybody ? "live" : undefined;
}
export const frontPath = "/shared-front";

/** The parts of the line, from the sea to Switzerland, and the fronts in the East. */
export const frontParts = ["flanders", "artois", "somme", "champagne", "verdun", "vosges", "east"] as const;
export type FrontPart = (typeof frontParts)[number];
export type FrontSide = "allies" | "germany";
export const frontSides = ["allies", "germany"] as const;
export const isFrontPart = (v: unknown): v is FrontPart => (frontParts as readonly unknown[]).includes(v);
export const isFrontSide = (v: unknown): v is FrontSide => v === "allies" || v === "germany";
export const otherSide = (side: FrontSide): FrontSide => (side === "allies" ? "germany" : "allies");

export const frontRules = {
  /** Ground gained that takes a part. It stays taken until the line is back where the week began. */
  takeKm: 20,
  /** As far as the line goes. */
  mostKm: 40,
  /** What a win is worth at `usualWins` a week, before the rest is counted in. */
  winKm: 2,
  usualWins: 340,
  /** Few players or many, a week has about as many turns: the fewer wins, the more each moves, up to this. */
  mostWinKm: 3,
  fewestWins: 40,
  /** The side that wins less often in a part gains more there with each win, within these. */
  least: 0.4,
  most: 4,
  /** How many wins' worth of the whole front's habits a part is taken to have before its own count. */
  habit: 16,
  /** The day's big push. */
  push: 2,
  /** No one win moves the line further: half of what takes a part. */
  topKm: 10,
} as const;

const dayMs = 86_400_000;
/** Days since 1970, by UTC. */
export const frontDay = (now: number) => Math.floor(now / dayMs);
/** Weeks since the Monday after 1970 began, by UTC. 1970-01-05 was a Monday. */
export const frontWeek = (now: number) => Math.floor((frontDay(now) - 4) / 7);
export const weekStarts = (week: number) => (week * 7 + 4) * dayMs;
/** 0 on Monday to 6 on Sunday. */
export const weekday = (now: number) => frontDay(now) - (frontWeek(now) * 7 + 4);

/** The part where ground counts double today. Every part has its day once a week, in another order each week. */
export function bigPush(now: number): FrontPart {
  const week = frontWeek(now),
    order = [...frontParts];
  let seed = (week * 2654435761) >>> 0;
  for (let i = order.length - 1; i > 0; i--) {
    seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    const j = seed % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order[weekday(now)];
}

export type SideCounts = Record<FrontSide, number>;
export type PartCounts = Record<FrontPart, SideCounts>;
export const noWins = (): PartCounts =>
  Object.fromEntries(frontParts.map((part) => [part, { allies: 0, germany: 0 }])) as unknown as PartCounts;

/** How far a win would push the line, in km. `recent` are the last seven days' wins. */
export function winWorth(part: FrontPart, side: FrontSide, recent: PartCounts, push: FrontPart): number {
  const r = frontRules,
    sum = (pick: (c: SideCounts) => number) => frontParts.reduce((n, p) => n + pick(recent[p]), 0),
    all = sum((c) => c.allies + c.germany),
    share = (sum((c) => c[side]) + 1) / (all + 2),
    here = recent[part],
    balance = (here.allies + here.germany + r.habit) / (2 * (here[side] + r.habit * share)),
    pace = Math.min(r.mostWinKm, r.winKm * Math.sqrt(r.usualWins / Math.max(r.fewestWins, all)));
  return Math.min(r.topKm, pace * Math.min(r.most, Math.max(r.least, balance)) * (part === push ? r.push : 1));
}

/** One part of the line: `km` is how far the Allies have pushed it, below zero how far Germany has. */
export interface PartState {
  km: number;
  /** Who has taken it, and since when (ms). */
  owner?: FrontSide;
  since?: number;
}
export type FrontLine = Record<FrontPart, PartState>;
export const freshLine = (): FrontLine => Object.fromEntries(frontParts.map((part) => [part, { km: 0 }])) as unknown as FrontLine;

/** The part after a side gains `km` there, and how far the line really moved. */
export function pushed(part: PartState, side: FrontSide, km: number, now: number): { part: PartState; moved: number } {
  const sign = side === "allies" ? 1 : -1,
    to = Math.max(-frontRules.mostKm, Math.min(frontRules.mostKm, part.km + sign * km)),
    ahead = sign * to;
  const owner = ahead >= frontRules.takeKm ? side : part.owner && part.owner !== side && ahead >= 0 ? undefined : part.owner;
  return {
    part: owner === part.owner ? { ...part, km: to } : { km: to, ...(owner ? { owner } : {}), since: now },
    moved: Math.abs(to - part.km),
  };
}

export interface FrontScore {
  /** Parts each side holds. */
  parts: SideCounts;
  winner: FrontSide | "draw";
}
/** Who is winning: the side with more parts, or, where they have as many, with more ground. */
export function frontScore(line: FrontLine): FrontScore {
  const held = (side: FrontSide) => frontParts.filter((p) => line[p].owner === side).length,
    parts = { allies: held("allies"), germany: held("germany") },
    km = frontParts.reduce((sum, p) => sum + line[p].km, 0),
    ahead = parts.allies - parts.germany || (Math.abs(km) < 0.05 ? 0 : km);
  return { parts, winner: ahead > 0 ? "allies" : ahead < 0 ? "germany" : "draw" };
}

export interface PastWeek extends FrontScore {
  week: number;
}
/** What the server says of the front. */
export interface FrontReply {
  v: number;
  at: number;
  week: number;
  line: FrontLine;
  push: FrontPart;
  /** What a win is worth now. */
  worth: Record<FrontPart, SideCounts>;
  /** This week's wins. */
  wins: SideCounts;
  /** The last weeks that were fought over, newest first. */
  past: PastWeek[];
}
/** ...and after a win it was told of: how far that one moved the line. */
export interface FrontWinReply extends FrontReply {
  won: { part: FrontPart; side: FrontSide; km: number };
}
export const frontVersion = 1;

export const worthAll = (recent: PartCounts, push: FrontPart): FrontReply["worth"] =>
  Object.fromEntries(
    frontParts.map((part) => [part, { allies: winWorth(part, "allies", recent, push), germany: winWorth(part, "germany", recent, push) }]),
  ) as unknown as FrontReply["worth"];

const isCounts = (v: unknown): v is SideCounts =>
  !!v && typeof v === "object" && frontSides.every((side) => Number.isFinite((v as SideCounts)[side]));
/** Whether the page can show this; anything else counts as the server being out of reach. */
export function isFrontReply(v: unknown): v is FrontReply {
  if (!v || typeof v !== "object") return false;
  const r = v as FrontReply;
  return (
    r.v === frontVersion &&
    Number.isFinite(r.at) &&
    Number.isInteger(r.week) &&
    isFrontPart(r.push) &&
    isCounts(r.wins) &&
    !!r.line &&
    !!r.worth &&
    frontParts.every(
      (p) => Number.isFinite(r.line[p]?.km) && (r.line[p].owner === undefined || isFrontSide(r.line[p].owner)) && isCounts(r.worth[p]),
    ) &&
    Array.isArray(r.past) &&
    r.past.every((w) => Number.isInteger(w?.week) && isCounts(w.parts) && (w.winner === "draw" || isFrontSide(w.winner)))
  );
}

/** A battle won alone, as the page tells it: the map and the side, and nothing else. */
export interface FrontWin {
  v: number;
  map: string;
  side: FrontSide;
}
