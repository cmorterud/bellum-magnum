import { type Ask, players, visits } from "./health-queries";

// Watches how each release does with real players, for its first hour, and for
// up to a day while too few have played it to tell. It is held against the
// releases of the week before; worker/error-watch.ts keeps the time and emails
// the owner once when one is clearly worse (docs/HEALTH.md, "After a release").
const minute = 60_000,
  hour = 60 * minute,
  week = 7 * 24 * hour;
export const releaseRules = {
  looksMs: [15 * minute, 30 * minute, 45 * minute, hour],
  /** After the first hour, while fewer than `enough` visits have played. */
  thenEveryMs: 2 * hour,
  untilMs: 24 * hour,
  enough: 30,
  /** One or two unlucky players are not a bad release. */
  fewest: 3,
  /** How seldom luck alone may explain it: three things are looked at, up to 15 times a release. */
  luck: 0.002,
  /** The week before was never quite free of trouble, even where its records say so. */
  floor: 0.03,
  /** Without a battle for this long, he has a loading that is stuck; the page says so at 30 s. */
  patientMs: 29_000,
  /** Pictures a second in a visit that ran badly. */
  slowFps: 25,
};

export type Release = {
  build: string;
  since: number;
  /** The release before it, and until when words from its last copies don't count as going back. */
  before?: string;
  due?: number;
  looks: number;
  told: string[];
  /** What the latest look found, or why it could not be read. */
  last?: { at: number; played: number; findings: Finding[] } | { at: number; why: string };
};
/** A visit in a few numbers (visitsQuery). */
export type VisitSum = {
  build: string;
  first: number;
  pressed: number;
  opened: number;
  failed: number;
  stuck: number;
  errors: number;
  minutes: number;
  fps: number;
};

/** The release that runs now, seen by the watch at `now`; the same one when it knew. */
export function heardOf(known: Release | undefined, build: string, now: number): Release {
  if (known?.build === build) return known;
  // For some minutes Cloudflare's locations still run the one before.
  if (known && known.before === build && now - known.since < 10 * minute) return known;
  return { build, since: now, before: known?.build, due: now + releaseRules.looksMs[0], looks: 0, told: [] };
}

export function nextLook(release: Release, played: number): number | undefined {
  const { looksMs, thenEveryMs, untilMs, enough } = releaseRules;
  const at = looksMs[release.looks] ?? (played < enough ? looksMs.at(-1)! + (release.looks - looksMs.length + 1) * thenEveryMs : Infinity);
  return at <= untilMs ? release.since + at : undefined;
}

export const visitsQuery = (now: number): Ask => ({
  // Loading steps and leaving say how long he has waited, ms (double5), minutes the pictures a second.
  query: `SELECT index1 AS visit, argMax(blob2, timestamp) AS build, argMin(double1, timestamp) AS began, SUM(CASE WHEN blob1 IN ('press', 'link') THEN 1 ELSE 0 END) AS pressed, SUM(CASE WHEN blob1 IN ('ready', 'battle', 'screen') THEN 1 ELSE 0 END) AS opened, SUM(CASE WHEN blob1 = 'failed' THEN 1 ELSE 0 END) AS failed, SUM(CASE WHEN blob1 IN ('loading', 'left') AND double3 > 0 AND double5 >= ${releaseRules.patientMs} THEN 1 ELSE 0 END) AS stuck, SUM(CASE WHEN blob1 = 'error' THEN 1 ELSE 0 END) AS errors, SUM(CASE WHEN blob1 = 'minute' THEN 1 ELSE 0 END) AS minutes, SUM(CASE WHEN blob1 = 'minute' THEN double5 ELSE 0.0 END) AS frames, APPROX_MAX(timestamp) AS told FROM ${visits} WHERE timestamp >= $from AND ${players} GROUP BY visit ORDER BY told DESC LIMIT 5000`,
  params: { from: new Date(now - week).toISOString() },
});
type VisitRow = Record<string, unknown> & { build: string; began: number; frames: number };
export const visitSums = (rows: VisitRow[]): VisitSum[] =>
  rows.map((row) => {
    const n = (key: string) => Number(row[key] ?? 0);
    return {
      ...{ build: String(row.build), first: n("began") * 1000, pressed: n("pressed"), opened: n("opened"), failed: n("failed") },
      ...{ stuck: n("stuck"), errors: n("errors"), minutes: n("minutes"), fps: n("minutes") ? n("frames") / n("minutes") : 0 },
    };
  });

/** How likely luck alone gives `bad` or more of `of` when each has the chance `p`. */
export function luckOf(bad: number, of: number, p: number): number {
  let term = (1 - p) ** of,
    below = 0;
  for (let k = 0; k < bad; k++) {
    below += term;
    term *= ((of - k) / (k + 1)) * (p / (1 - p));
  }
  return Math.max(0, 1 - below);
}

type Measure = { id: string; says: string; of: (v: VisitSum) => boolean; bad: (v: VisitSum) => boolean };
const measures: Measure[] = [
  {
    ...{ id: "loads", says: "pressed Play and got no battle" },
    of: (v) => v.pressed > 0,
    // Minutes played tell of a battle whose own word that it opened got lost.
    bad: (v) => !v.opened && !v.minutes && (v.failed > 0 || v.stuck > 0),
  },
  { id: "errors", says: "met a script error", of: () => true, bad: (v) => v.errors > 0 },
  {
    id: "slow",
    says: `played below ${releaseRules.slowFps} pictures a second`,
    of: (v) => v.minutes > 0,
    bad: (v) => v.fps < releaseRules.slowFps,
  },
];
export type Finding = { id: string; says: string; bad: number; of: number; badBefore: number; ofBefore: number; worse: boolean };

/** The release beside the week before it. A tab opened since on an older version counts for neither. */
export function compare(release: Release, sums: VisitSum[]): { played: number; findings: Finding[] } {
  const ours = sums.filter((v) => v.build.startsWith(release.build) && v.first >= release.since - minute),
    before = sums.filter((v) => v.first < release.since - minute);
  const count = (list: VisitSum[], pass: (v: VisitSum) => boolean) => list.filter(pass).length;
  const findings = measures.map(({ id, says, of, bad }) => {
    const [n, k] = [count(ours, of), count(ours, (v) => of(v) && bad(v))],
      [ofBefore, badBefore] = [count(before, of), count(before, (v) => of(v) && bad(v))];
    const usual = Math.max(releaseRules.floor, (badBefore + 1) / (ofBefore + 2));
    return { id, says, bad: k, of: n, badBefore, ofBefore, worse: k >= releaseRules.fewest && luckOf(k, n, usual) < releaseRules.luck };
  });
  return { played: count(ours, (v) => v.minutes > 0), findings };
}

export function releaseLetter(release: Release, findings: Finding[]): { subject: string; text: string } {
  const worse = findings.filter((f) => f.worse);
  const line = (f: Finding) => `- ${f.bad} of ${f.of} visits ${f.says}. In the week before it was ${f.badBefore} of ${f.ofBefore}.`;
  return {
    subject: `The latest release may be worse for players: ${worse[0].bad} of ${worse[0].of} ${worse[0].says}`,
    text: [
      `Release ${release.build} went live at ${new Date(release.since).toISOString().slice(11, 16)} UTC. Since then:`,
      worse.map(line).join("\n"),
      findings.length > worse.length
        ? `As before:\n${findings
            .filter((f) => !f.worse)
            .map(line)
            .join("\n")}`
        : "",
      "To put the release before it back, in about three minutes: GitHub, Actions, Go back to an earlier release, Run workflow. Or ask Claude to.",
      "Your private health page shows the visits themselves. You get this once for each thing that got worse in a release.",
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}

/** The release's line on the owner's health page. */
export function releaseCheck(release: Release | null): { level: "good" | "quiet" | "look" | "bad" | "unknown"; text: string } {
  if (!release) return { level: "quiet", text: "No visitor has come since the latest release." };
  const { last, build } = release;
  if (!last) return { level: "quiet", text: `Release ${build} is new: it is held against the week before after 15 minutes.` };
  if ("why" in last) return { level: "unknown", text: `How release ${build} does could not be read. It said: ${last.why}` };
  const worse = last.findings.filter((f) => f.worse);
  if (worse.length)
    return {
      level: "bad",
      text: `Release ${build} is worse than the week before: ${worse.map((f) => `${f.bad} of ${f.of} visits ${f.says} (${f.badBefore} of ${f.ofBefore} before)`).join(", ")}.`,
    };
  const who = `${last.played} ${last.played === 1 ? "visit has" : "visits have"} played release ${build}`;
  return last.played < releaseRules.enough
    ? { level: "quiet", text: `${who} so far, too few to be sure. Nothing is clearly worse than the week before.` }
    : { level: "good", text: `${who}: no worse than the week before.` };
}
