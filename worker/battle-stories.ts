import { battleGear, type BattleGear, type BattleMoment, type BattleNotes } from "../src/visit-events";

// Turns what a page noted of a battle (src/battle-notes.ts) into plain
// sentences for the owner's page, and a week of battles into what players find
// and what they never do. Anyone can send a made-up note, so nothing here
// trusts its shape.

/** One battle: its latest note, and the numbers of src/visit-events.ts battleNumbers. */
export interface BattleRow {
  text: string;
  seconds: number;
  shots: number;
  hits: number;
  kills: number;
  deaths: number;
  flags: number;
  calls: number;
  map?: string;
  os?: string;
}

const moments = ["died", "back", "kill", "flag", "called"];
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const count = (v: unknown, none = 0) => (typeof v === "number" && Number.isFinite(v) ? Math.max(none, Math.round(v)) : none);
const word = (v: unknown) => (typeof v === "string" ? v.slice(0, 24) : "");

export function readNotes(text: string): BattleNotes | null {
  let x: unknown;
  try {
    x = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(x)) return null;
  const { by, gear, last } = x;
  return {
    cls: word(x.cls),
    ready: count(x.ready),
    walked: count(x.walked),
    kill: count(x.kill, -1),
    flag: count(x.flag, -1),
    by: isRecord(by)
      ? Object.fromEntries(
          Object.entries(by)
            .slice(0, 8)
            .map(([k, n]) => [word(k), count(n)]),
        )
      : {},
    gear: isRecord(gear) ? Object.fromEntries(battleGear.filter((k) => count(gear[k])).map((k) => [k, count(gear[k])])) : {},
    last: (Array.isArray(last) ? last : [])
      .filter((m): m is unknown[] => Array.isArray(m) && moments.includes(m[1] as string))
      .slice(-8)
      .map((m) => [count(m[0]), m[1], word(m[2])] as BattleMoment),
    now: (["down", "dead", "over"] as const).find((s) => s === x.now) ?? "up",
    page: (["open", "away", "closed"] as const).find((s) => s === x.page),
    took: count(x.took),
  };
}

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
const some = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const list = (of: string[]) => (of.length > 1 ? `${of.slice(0, -1).join(", ")} and ${of.at(-1)}` : (of[0] ?? ""));
const causes: Record<string, string> = {
  artillery: "a shell",
  grenade: "a grenade",
  melee: "a blade",
  flame: "a flamethrower",
  burn: "fire",
  collapse: "a falling building",
  wagon: "a moving wagon",
  fall: "a fall",
  gas: "gas",
  unknown: "something unknown",
  other: "something else",
};
const cause = (of: string) => (Object.hasOwn(causes, of) ? causes[of] : of);
const used: Record<BattleGear, string> = {
  grenade: "threw a grenade",
  smoke: "threw smoke",
  glasses: "raised the field glasses",
  blade: "struck with a blade",
  rescue: "saved a wounded friend",
  redeploy: "chose to start over",
  tank: "got in a tank",
  car: "got in the car",
  gun: "manned a machine gun",
  mortar: "manned a mortar",
  fieldGun: "manned a field gun",
};
// How a battle left before its end was left. Pages from before 31 December 2026 don't say.
const parting = {
  open: "The page stopped without a word: it crashed, or the phone or browser ended it.",
  away: "Went to another app or tab, and didn't come back.",
  closed: "Closed the page, or went on to another one.",
};
const happened = ([at, what, how]: BattleMoment) =>
  `${{ died: `died to ${cause(how || "unknown")}`, back: "came back", kill: "killed somebody", flag: "took a flag", called: "called artillery" }[what]} at ${clock(at)}`;

/** Deaths with nothing gained between them, up to now. */
export function deathsInARow(last: BattleMoment[]) {
  let deaths = 0;
  for (const [, what] of [...last].reverse()) {
    if (what === "kill" || what === "flag") break;
    if (what === "died") deaths++;
  }
  return deaths;
}

/** What happened in a battle, a sentence or two a line. */
export function battleStory(row: BattleRow): string[] {
  const notes = readNotes(row.text);
  const lines = [
    `In ${clock(row.seconds)} of battle${notes?.cls ? ` as ${/^[aeiou]/.test(notes.cls) ? "an" : "a"} ${notes.cls}` : ""}: ${list([
      some(row.shots, "shot"),
      some(row.hits, "hit"),
      some(row.kills, "kill"),
      some(row.deaths, "death"),
      some(row.flags, "flag"),
    ])}${notes ? `, moved ${some(notes.walked, "metre")}` : ""}.`,
  ];
  if (!notes) return lines;
  const firsts = [
    ...(notes.kill >= 0 ? [`first kill at ${clock(notes.kill)}`] : []),
    ...(notes.flag >= 0 ? [`first flag at ${clock(notes.flag)}`] : []),
  ];
  if (firsts.length) lines.push(`${list(firsts).replace(/^f/, "F")}.`);
  const by = Object.entries(notes.by).filter(([, n]) => n);
  if (by.length) lines.push(`Killed by ${list(by.map(([k, n]) => cause(k) + (n > 1 ? ` (${times(n)})` : "")))}.`);
  const gear = Object.entries(notes.gear).map(([k, n]) => used[k as BattleGear] + (n! > 1 ? ` ${times(n!)}` : ""));
  if (gear.length) lines.push(`${list(gear).replace(/^./, (c) => c.toUpperCase())}.`);
  if (notes.took) lines.push(`Picked up the enemy's flag ${times(notes.took)}.`);
  if (row.calls) lines.push(`Called artillery ${times(row.calls)}.`);
  else if (notes.ready >= 10) lines.push(`Artillery was ready for ${clock(notes.ready)} and was never called.`);
  if (notes.now !== "over") {
    const row = deathsInARow(notes.last);
    if (row > 1) lines.push(`Died ${row} times in a row at the last.`);
    if (notes.last.length)
      lines.push(
        `Last: ${notes.last.map(happened).join(", ")}${notes.now === "dead" ? ", and was waiting to come back" : notes.now === "down" ? ", and lay wounded" : ""}.`,
      );
    if (notes.page) lines.push(parting[notes.page]);
  }
  return lines;
}

/** Shorter than this, a battle says nothing about what its player found. */
export const tellingSeconds = 20;
export interface BattleSummary {
  battles: number;
  /** Battles in which it happened, of those in which it could; and half of them had done it by then, in seconds. */
  did: { what: string; times: number; of: number; by?: number }[];
}

/** What the battles on one map were like for the people who played them. */
export interface MapBattles {
  map: string;
  battles: number;
  phones: number;
  /** Half of them lasted at least this long, in seconds. */
  seconds: number;
  stayed: number;
  /** Of the others: whose page stopped without a word, and who went to another app or tab. */
  stopped: number;
  away: number;
  /** Deaths and kills in ten minutes of battle. */
  deaths: number;
  kills: number;
  /** Battles with a kill and with a flag, and when half of those had it, in seconds. */
  killed: number;
  killBy: number | null;
  flagged: number;
  flagBy: number | null;
  /** What killed them most, with how often. */
  by: [string, number][];
  /** Those who left before the end, the latest first. */
  left: { os: string; story: string[] }[];
}
const mostLeft = 12;
const middle = (of: number[]) => (of.length ? [...of].sort((a, b) => a - b)[Math.floor((of.length - 1) / 2)] : null);

/** The same battles, each map on its own, the most played first. `rows` come with the latest first. */
export function battlesByMap(rows: BattleRow[]): MapBattles[] {
  const maps = new Map<string, (BattleRow & { notes: BattleNotes })[]>();
  for (const row of rows) {
    const notes = row.seconds >= tellingSeconds && row.map ? readNotes(row.text) : null;
    if (notes) maps.set(row.map!, [...(maps.get(row.map!) ?? []), { ...row, notes }]);
  }
  return [...maps]
    .map(([map, of]): MapBattles => {
      const tens = of.reduce((n, b) => n + b.seconds, 0) / 600,
        total = (key: "deaths" | "kills") => Math.round((of.reduce((n, b) => n + b[key], 0) / tens) * 10) / 10,
        by = new Map<string, number>();
      for (const b of of) for (const [k, n] of Object.entries(b.notes.by)) by.set(cause(k), (by.get(cause(k)) ?? 0) + n);
      const killed = of.filter((b) => b.kills > 0),
        flagged = of.filter((b) => b.flags > 0);
      return {
        map,
        battles: of.length,
        phones: of.filter((b) => b.os === "android" || b.os === "ios").length,
        seconds: middle(of.map((b) => b.seconds))!,
        stayed: of.filter((b) => b.notes.now === "over").length,
        stopped: of.filter((b) => b.notes.now !== "over" && b.notes.page === "open").length,
        away: of.filter((b) => b.notes.now !== "over" && b.notes.page === "away").length,
        deaths: total("deaths"),
        kills: total("kills"),
        killed: killed.length,
        killBy: middle(killed.map((b) => b.notes.kill)),
        flagged: flagged.length,
        flagBy: middle(flagged.map((b) => b.notes.flag)),
        by: [...by].sort((a, b) => b[1] - a[1]).slice(0, 5),
        left: of
          .filter((b) => b.notes.now !== "over")
          .slice(0, mostLeft)
          .map((b) => ({ os: b.os ?? "", story: battleStory(b) })),
      };
    })
    .sort((a, b) => b.battles - a.battles);
}

export function battleSummary(rows: BattleRow[]): BattleSummary {
  const battles = rows
    .filter((r) => r.seconds >= tellingSeconds)
    .map((r) => ({ ...r, notes: readNotes(r.text) }))
    .filter((r): r is BattleRow & { notes: BattleNotes } => !!r.notes);
  type Battle = (typeof battles)[number];
  const did = (what: string, test: (b: Battle) => boolean, among: (b: Battle) => boolean = () => true, when?: (b: Battle) => number) => {
    const of = battles.filter(among),
      done = of.filter(test),
      seconds = when ? done.map(when).sort((a, b) => a - b) : [];
    return { what, times: done.length, of: of.length, ...(seconds.length ? { by: seconds[Math.floor((seconds.length - 1) / 2)] } : {}) };
  };
  const gear =
    (...of: BattleGear[]) =>
    (b: Battle) =>
      of.some((k) => b.notes.gear[k]);
  return {
    battles: battles.length,
    did: [
      did("Fired a shot", (b) => b.shots > 0),
      did("Hit somebody", (b) => b.hits > 0),
      did(
        "Killed somebody",
        (b) => b.kills > 0,
        undefined,
        (b) => b.notes.kill,
      ),
      did(
        "Took a flag",
        (b) => b.flags > 0,
        undefined,
        (b) => b.notes.flag,
      ),
      did(
        "Called artillery",
        (b) => b.calls > 0,
        (b) => b.calls > 0 || b.notes.ready >= 10,
      ),
      did("Raised the field glasses", gear("glasses")),
      did("Threw a grenade", gear("grenade", "smoke")),
      did("Got in a tank or car", gear("tank", "car")),
      did("Manned a gun or mortar", gear("gun", "mortar", "fieldGun")),
      did("Stayed to the end", (b) => b.notes.now === "over"),
      did(
        "Left dead or wounded",
        (b) => b.notes.now !== "up",
        (b) => b.notes.now !== "over",
      ),
    ],
  };
}
