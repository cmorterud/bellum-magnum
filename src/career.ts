// The player's service record: one career that carries across battles,
// kept in this browser only. Promotions, ribbons and the insignia they
// unlock are presentation: nothing here changes a weapon, a hit or a rule.
import type { FactionId } from "./loadouts";
import { isNameSeed, newNameSeed } from "./name-seed";
import { saveKeys } from "./save-store";

type Store = Pick<Storage, "getItem" | "setItem">;
export const careerStorageKey = saveKeys.career;

export type BattleResult = "victory" | "defeat" | "draw";
// "left": a battle you walked away from (closed the tab, switched battlefield)
// after fighting in it for a while. It keeps the points you earned.
export type LoggedResult = BattleResult | "left";
export interface LogEntry {
  at: string;
  map: string;
  result: LoggedResult;
  merit: number;
}
export interface ServiceRecord {
  v: 1;
  // This browser's anonymous soldier: a random id, never a name or an
  // address. An optional sign-in later links it to an account and folds the
  // record in (mergeRecords); nobody has to sign in to play.
  id: string;
  // The player's name, as a number each army writes in its own way
  // (src/soldier-name.ts). Chosen from generated names, never typed.
  name: number;
  enlisted: string;
  merit: number;
  battles: number;
  victories: number;
  kills: number;
  captures: number;
  deaths: number;
  // Battles in which you were hit and lived through the hit.
  wounds: number;
  mentions: number;
  // Team work: downed comrades you bandaged back into the fight, and hurt
  // comrades a stretcher bearer dressed on their feet.
  revives: number;
  dressings: number;
  // A gold time on the Training course earns the skill-at-arms badge.
  courseGold: boolean;
  ribbons: string[];
  // Each map's ribbon carries a bar once you have won there.
  bars: string[];
  // Earned kit (src/kit-unlocks.ts) the soldier has taken off; everything
  // else earned is worn.
  stowed: string[];
  log: LogEntry[];
}

/** A new anonymous soldier id: random, so it says nothing about the player. */
export function newSoldierId(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
const soldierIdPattern = /^[\w-]{8,64}$/;

export const freshRecord = (now = new Date()): ServiceRecord => ({
  v: 1,
  id: newSoldierId(),
  name: newNameSeed(),
  enlisted: now.toISOString(),
  merit: 0,
  battles: 0,
  victories: 0,
  kills: 0,
  captures: 0,
  deaths: 0,
  wounds: 0,
  mentions: 0,
  revives: 0,
  dressings: 0,
  courseGold: false,
  ribbons: [],
  bars: [],
  stowed: [],
  log: [],
});

const count = (v: unknown) => (Number.isFinite(v) && (v as number) > 0 ? Math.floor(v as number) : 0);
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : []);

/** This browser's record, or a fresh enlistment. A damaged entry never throws. */
export function loadRecord(storage?: Store): ServiceRecord {
  let raw: Partial<ServiceRecord> | null = null;
  try {
    raw = JSON.parse(storage?.getItem(careerStorageKey) ?? "null");
  } catch {
    raw = null;
  }
  const fresh = freshRecord();
  if (!raw || typeof raw !== "object") return fresh;
  return {
    v: 1,
    id: typeof raw.id === "string" && soldierIdPattern.test(raw.id) ? raw.id : fresh.id,
    name: isNameSeed(raw.name) ? raw.name : fresh.name,
    enlisted: typeof raw.enlisted === "string" ? raw.enlisted : fresh.enlisted,
    merit: count(raw.merit),
    battles: count(raw.battles),
    victories: count(raw.victories),
    kills: count(raw.kills),
    captures: count(raw.captures),
    deaths: count(raw.deaths),
    wounds: count(raw.wounds),
    mentions: count(raw.mentions),
    revives: count(raw.revives),
    dressings: count(raw.dressings),
    courseGold: raw.courseGold === true,
    ribbons: [...new Set(strings(raw.ribbons))],
    bars: [...new Set(strings(raw.bars))],
    stowed: [...new Set(strings(raw.stowed))],
    log: Array.isArray(raw.log)
      ? raw.log.filter((l): l is LogEntry => typeof l?.map === "string" && typeof l?.at === "string").slice(0, logKept)
      : [],
  };
}
/** Whether this browser's stored record already holds a name (older records don't). */
export function nameIsStored(storage?: Pick<Storage, "getItem">): boolean {
  try {
    return isNameSeed(JSON.parse(storage?.getItem(careerStorageKey) ?? "null")?.name);
  } catch {
    return false;
  }
}
export function saveRecord(record: ServiceRecord, storage?: Store) {
  try {
    storage?.setItem(careerStorageKey, JSON.stringify(record));
  } catch {
    /* Storage can be blocked. */
  }
}

// ── Ranks ────────────────────────────────────────────────────────────────
// Private to Major: up through the NCO ranks, then a commission, as many
// long-serving men were commissioned from the ranks in 1916-18. Merit is the
// service's XP: the scoreboard's personal points, team work (bandaging and
// dressing comrades) and a bonus for finishing and winning. A steady battle
// or two makes Lance Corporal, Sergeant takes a good evening's fighting and
// Major a long war. The first four steps are the original ladder, so nobody
// loses a stripe.
export const rankMerit: readonly number[] = [0, 2000, 6000, 15000, 30000, 50000, 80000, 120000, 170000, 240000];
export const rankNames: readonly string[] = [
  "Private",
  "Lance Corporal",
  "Corporal",
  "Sergeant",
  "Colour Sergeant",
  "Company Sergeant Major",
  "Second Lieutenant",
  "Lieutenant",
  "Captain",
  "Major",
];
export const maxRank = rankMerit.length - 1;
/** The first commissioned rank: officers' insignia and kit from here. */
export const officerRank = 6;
type Titles = readonly [string, string, string, string, string, string, string, string, string, string];
const britishTitles: Titles = ["Pte.", "L/Cpl.", "Cpl.", "Sgt.", "C/Sgt.", "CSM", "2nd Lt.", "Lt.", "Capt.", "Maj."];
const germanTitles: Titles = [
  "Musketier",
  "Gefreiter",
  "Unteroffizier",
  "Sergeant",
  "Vizefeldwebel",
  "Feldwebel",
  "Leutnant",
  "Oberleutnant",
  "Hauptmann",
  "Major",
];
// What each army called the same step, as the deploy slip writes it.
const rankTitles: Record<FactionId, Titles> = {
  british: britishTitles,
  anzac: britishTitles,
  french: [
    "Soldat",
    "Soldat de 1re classe",
    "Caporal",
    "Sergent",
    "Sergent-major",
    "Adjudant",
    "Sous-lieutenant",
    "Lieutenant",
    "Capitaine",
    "Chef de bataillon",
  ],
  german: germanTitles,
  ottoman: [
    "Nefer",
    "Onbaşı",
    "Çavuş",
    "Başçavuş",
    "Bölük Emini",
    "Zabit Vekili",
    "Mülazım-ı Sani",
    "Mülazım-ı Evvel",
    "Yüzbaşı",
    "Binbaşı",
  ],
  trainingBlue: ["Recruit", ...britishTitles.slice(1)] as unknown as Titles,
  trainingRed: ["Rekrut", ...germanTitles.slice(1)] as unknown as Titles,
};
export const rankFor = (merit: number) => rankMerit.reduce((r, need, i) => (merit >= need ? i : r), 0);
export const rankTitle = (rank: number, faction: FactionId) => rankTitles[faction][Math.max(0, Math.min(maxRank, rank))];
/** Progress toward the next rank, 0 to 1, or undefined at the top. */
export function nextRank(merit: number) {
  const rank = rankFor(merit);
  if (rank >= maxRank) return undefined;
  const from = rankMerit[rank],
    to = rankMerit[rank + 1];
  return { rank: rank + 1, name: rankNames[rank + 1], need: to - merit, progress: (merit - from) / (to - from) };
}

// ── Ribbons ──────────────────────────────────────────────────────────────
// Stripes left to right, as the ribbon bar draws them.
export interface Ribbon {
  id: string;
  name: string;
  how: string;
  stripes: string[];
}
export const ribbons: readonly Ribbon[] = [
  { id: "first-action", name: "First action", how: "Finish your first battle.", stripes: ["#6f5a3a", "#c8ba8a", "#6f5a3a"] },
  {
    id: "mention",
    name: "Mentioned in despatches",
    how: "Lead your side's personal points in a victory. An oak leaf for each mention.",
    stripes: ["#2f5d3a", "#d9c78c", "#2f5d3a"],
  },
  { id: "marksman", name: "Marksman", how: "Ten kills in one battle.", stripes: ["#26323a", "#9eb3b8", "#26323a", "#9eb3b8", "#26323a"] },
  {
    id: "storming-party",
    name: "Storming party",
    how: "Take part in three flag captures in one battle.",
    stripes: ["#7b2b23", "#e2d6b0", "#7b2b23"],
  },
  {
    id: "charmed-life",
    name: "Charmed life",
    how: "Fight a whole battle without being killed, with at least three kills.",
    stripes: ["#c7b24a", "#2b3d63", "#c7b24a"],
  },
  {
    id: "old-sweat",
    name: "Old sweat",
    how: "Fight twenty-five battles.",
    stripes: ["#4d3b2a", "#8b2e2a", "#4d3b2a", "#8b2e2a", "#4d3b2a"],
  },
];
// A ribbon for every front: earned by finishing a battle there, with a bar
// for a victory there.
export const fronts: readonly { map: string; name: string; stripes: string[] }[] = [
  { map: "gallipoli", name: "Gallipoli 1915", stripes: ["#c8a25a", "#2b4f7a", "#c8a25a"] },
  { map: "sawmill", name: "Vosges 1915", stripes: ["#2f4a35", "#e2dccb", "#2f4a35"] },
  { map: "village", name: "Mons 1914", stripes: ["#8b2e2a", "#2b4f7a", "#8b2e2a"] },
  { map: "fort-vaux", name: "Fort Vaux 1916", stripes: ["#5d6a73", "#7d96a3", "#5d6a73"] },
  { map: "verdun", name: "Verdun 1916", stripes: ["#7d96a3", "#8b2e2a", "#7d96a3"] },
  { map: "trenches", name: "Ypres 1917", stripes: ["#5a4a30", "#8a8a52", "#5a4a30"] },
  { map: "night-raid", name: "Ypres night raid 1917", stripes: ["#1f2633", "#8a8a52", "#1f2633"] },
  { map: "zeppelin", name: "Airship L 49 1917", stripes: ["#3a4655", "#c9cfd4", "#3a4655"] },
  { map: "railhead", name: "Bapaume railhead 1918", stripes: ["#3d3a36", "#b0612f", "#3d3a36"] },
  { map: "flanders-sky", name: "Over Flanders 1918", stripes: ["#6f8fae", "#e9e4d6", "#a8261d"] },
  { map: "spring-offensive", name: "St Quentin 1918", stripes: ["#4e5a3a", "#c7b24a", "#4e5a3a"] },
];
export const frontRibbon = (map: string) => `front:${map}`;
const frontYear = (f: { name: string }) => f.name.match(/\b19\d\d\b/)?.[0];

// ── Insignia ─────────────────────────────────────────────────────────────
// Worn on your own sleeves, which first person shows at the bottom of the
// screen (src/career-insignia.ts draws them).
export interface Insignia {
  woundStripes: number;
  serviceChevrons: number;
  crossedRifles: number;
}
export const insigniaRules = { maxWoundStripes: 5 };
export function insigniaFor(record: ServiceRecord): Insignia {
  return {
    woundStripes: Math.min(insigniaRules.maxWoundStripes, record.wounds),
    // One chevron for each year of the war (1914 to 1918) you have fought a battle in.
    serviceChevrons: new Set(fronts.filter((f) => record.ribbons.includes(frontRibbon(f.map))).map(frontYear)).size,
    crossedRifles: record.courseGold ? 1 : 0,
  };
}
export const unlocks = [
  { id: "serviceChevrons", name: "Service chevrons", how: "A chevron on the sleeve for each year of the war you fight a battle in." },
  {
    id: "woundStripes",
    name: "Wound stripes",
    how: "A gold stripe on the sleeve for each battle in which you are wounded and fight on (up to five).",
  },
  {
    id: "crossedRifles",
    name: "Crossed rifles",
    how: "The skill-at-arms badge on the forearm, for a gold medal time on the Training course.",
  },
] as const;
export const noInsignia: Insignia = { woundStripes: 0, serviceChevrons: 0, crossedRifles: 0 };

/** Writes a gold Training course time into the record. Pure: the caller saves it. */
export function awardCourseGold(before: ServiceRecord) {
  return { record: before.courseGold ? before : { ...before, courseGold: true }, unlocked: !before.courseGold };
}

// ── A battle's entry ─────────────────────────────────────────────────────
export interface BattleReport {
  map: string;
  result: LoggedResult;
  kills: number;
  assists: number;
  captures: number;
  deaths: number;
  points: number;
  topOfSide: boolean;
  wounded: boolean;
  // Team work this battle (optional: older open battles have none).
  revives?: number;
  dressings?: number;
}
// Team work pays well: saving a downed comrade is worth more than a kill,
// because it keeps a man in the fight and costs the side no reinforcement.
export const meritRules = { finished: 200, victory: 600, mention: 400, revive: 150, dressing: 50 };
const logKept = 12;

export interface Entry {
  record: ServiceRecord;
  merit: number;
  // The part of merit earned by team work.
  teamwork: number;
  promotedTo?: number;
  newRibbons: string[];
  newUnlocks: string[];
  mentioned: boolean;
  bar?: string;
}

/** Writes one finished battle into the record. Pure: the caller saves it. */
export function enterBattle(before: ServiceRecord, b: BattleReport, now = new Date()): Entry {
  const r: ServiceRecord = structuredClone(before);
  const won = b.result === "victory",
    finishedBattle = b.result !== "left";
  const mentioned = won && b.topOfSide && b.points > 0;
  const revives = count(b.revives),
    dressings = count(b.dressings);
  const teamwork = revives * meritRules.revive + dressings * meritRules.dressing;
  const merit =
    Math.max(0, b.points) +
    teamwork +
    (finishedBattle ? meritRules.finished : 0) +
    (won ? meritRules.victory : 0) +
    (mentioned ? meritRules.mention : 0);
  const rankBefore = rankFor(r.merit),
    insigniaBefore = insigniaFor(r);
  r.merit += merit;
  r.battles++;
  if (won) r.victories++;
  r.kills += b.kills;
  r.captures += b.captures;
  r.deaths += b.deaths;
  if (b.wounded) r.wounds++;
  if (mentioned) r.mentions++;
  r.revives += revives;
  r.dressings += dressings;
  const had = new Set(r.ribbons),
    give = (id: string, when: boolean) => {
      if (when) had.add(id);
    };
  give("first-action", finishedBattle);
  give("mention", mentioned);
  give("marksman", b.kills >= 10);
  give("storming-party", b.captures >= 3);
  give("charmed-life", b.deaths === 0 && b.kills >= 3);
  give("old-sweat", r.battles >= 25);
  if (fronts.some((f) => f.map === b.map)) give(frontRibbon(b.map), true);
  let bar: string | undefined;
  if (won && fronts.some((f) => f.map === b.map) && !r.bars.includes(b.map)) {
    r.bars.push(b.map);
    bar = b.map;
  }
  const newRibbons = [...had].filter((id) => !r.ribbons.includes(id));
  r.ribbons = [...had];
  r.log = [{ at: now.toISOString(), map: b.map, result: b.result, merit }, ...r.log].slice(0, logKept);
  const rankAfter = rankFor(r.merit),
    insigniaAfter = insigniaFor(r);
  const newUnlocks = unlocks
    .filter((u) => {
      return insigniaAfter[u.id] > insigniaBefore[u.id];
    })
    .map((u) => u.id);
  return { record: r, merit, teamwork, promotedTo: rankAfter > rankBefore ? rankAfter : undefined, newRibbons, newUnlocks, mentioned, bar };
}

// ── A battle in progress ─────────────────────────────────────────────────
// The battle you are fighting is kept beside the record and rewritten every
// few seconds. A finished battle clears it; one you leave (tab closed, another
// battlefield picked, page reloaded) is written in as "left" on the next visit.
export const openBattleKey = saveKeys.careerOpen;
export const leftBattleRules = { minSeconds: 60 };
export interface OpenBattle {
  map: string;
  kills: number;
  assists: number;
  captures: number;
  deaths: number;
  points: number;
  wounded: boolean;
  seconds: number;
  revives?: number;
  dressings?: number;
}
type OpenStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export function saveOpenBattle(b: OpenBattle, storage?: OpenStore) {
  try {
    storage?.setItem(openBattleKey, JSON.stringify(b));
  } catch {
    /* Storage can be blocked. */
  }
}
export function clearOpenBattle(storage?: OpenStore) {
  try {
    storage?.removeItem(openBattleKey);
  } catch {
    /* Storage can be blocked. */
  }
}
/** Writes a battle left unfinished into the record and clears it. Pure but for the open entry. */
export function settleOpenBattle(record: ServiceRecord, storage?: OpenStore, now = new Date()): ServiceRecord {
  let raw: Partial<OpenBattle> | null = null;
  try {
    raw = JSON.parse(storage?.getItem(openBattleKey) ?? "null");
  } catch {
    raw = null;
  }
  clearOpenBattle(storage);
  if (!raw || typeof raw !== "object" || typeof raw.map !== "string") return record;
  const b = {
    kills: count(raw.kills),
    assists: count(raw.assists),
    captures: count(raw.captures),
    deaths: count(raw.deaths),
    points: count(raw.points),
    revives: count(raw.revives),
    dressings: count(raw.dressings),
  };
  if (count(raw.seconds) < leftBattleRules.minSeconds && b.points === 0 && b.revives === 0 && b.dressings === 0) return record;
  return enterBattle(record, { map: raw.map, result: "left", ...b, topOfSide: false, wounded: raw.wounded === true }, now).record;
}

/** Two records of the same soldier folded into one (the old address's and this one's). */
export function mergeRecords(a: ServiceRecord, b: ServiceRecord): ServiceRecord {
  const first = a.enlisted <= b.enlisted ? a : b;
  return {
    v: 1,
    // The longer-serving soldier's id carries on.
    id: first.id,
    name: first.name,
    enlisted: first.enlisted,
    merit: a.merit + b.merit,
    battles: a.battles + b.battles,
    victories: a.victories + b.victories,
    kills: a.kills + b.kills,
    captures: a.captures + b.captures,
    deaths: a.deaths + b.deaths,
    wounds: a.wounds + b.wounds,
    mentions: a.mentions + b.mentions,
    revives: a.revives + b.revives,
    dressings: a.dressings + b.dressings,
    courseGold: a.courseGold || b.courseGold,
    ribbons: [...new Set([...a.ribbons, ...b.ribbons, ...(a.battles + b.battles >= 25 ? ["old-sweat"] : [])])],
    bars: [...new Set([...a.bars, ...b.bars])],
    // Kit stays off only where both records took it off.
    stowed: a.stowed.filter((id) => b.stowed.includes(id)),
    log: [...a.log, ...b.log].sort((x, y) => y.at.localeCompare(x.at)).slice(0, logKept),
  };
}
