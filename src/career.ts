// The player's service record: one career that carries across battles,
// kept in this browser only. Promotions, ribbons and the insignia they
// unlock are presentation: nothing here changes a weapon, a hit or a rule.
import type { FactionId } from "./loadouts";
import { campaignChapters, campaignYears } from "./the-war";

type Store = Pick<Storage, "getItem" | "setItem">;
export const careerStorageKey = "sector-control-career";

export type BattleResult = "victory" | "defeat" | "draw";
// "left": a battle you walked away from (closed the tab, switched battlefield)
// after fighting in it for a while. It keeps the points you earned.
export type LoggedResult = BattleResult | "left";
export interface LogEntry { at: string; map: string; result: LoggedResult; merit: number }
export interface ServiceRecord {
  v: 1;
  enlisted: string;
  merit: number;
  battles: number; victories: number;
  kills: number; captures: number; deaths: number;
  // Battles in which you were hit and lived through the hit.
  wounds: number;
  mentions: number;
  // A gold time on the Training course earns the skill-at-arms badge.
  courseGold: boolean;
  ribbons: string[];
  // Each map's ribbon carries a bar once you have won there.
  bars: string[];
  campaign: { chapter: number; results: BattleResult[]; completed: number };
  log: LogEntry[];
}

export const freshRecord = (now = new Date()): ServiceRecord => ({
  v: 1, enlisted: now.toISOString(), merit: 0, battles: 0, victories: 0, kills: 0, captures: 0, deaths: 0,
  wounds: 0, mentions: 0, courseGold: false, ribbons: [], bars: [], campaign: { chapter: 0, results: [], completed: 0 }, log: [],
});

const count = (v: unknown) => Number.isFinite(v) && (v as number) > 0 ? Math.floor(v as number) : 0;
const strings = (v: unknown) => Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : [];
const results = (v: unknown) => Array.isArray(v) ? v.filter((s): s is BattleResult => s === "victory" || s === "defeat" || s === "draw") : [];

/** This browser's record, or a fresh enlistment. A damaged entry never throws. */
export function loadRecord(storage?: Store): ServiceRecord {
  let raw: Partial<ServiceRecord> | null = null;
  try { raw = JSON.parse(storage?.getItem(careerStorageKey) ?? "null"); } catch { raw = null; }
  const fresh = freshRecord();
  if (!raw || typeof raw !== "object") return fresh;
  const c = raw.campaign ?? fresh.campaign;
  const done = results(c.results).slice(0, campaignChapters.length);
  return {
    v: 1, enlisted: typeof raw.enlisted === "string" ? raw.enlisted : fresh.enlisted,
    merit: count(raw.merit), battles: count(raw.battles), victories: count(raw.victories),
    kills: count(raw.kills), captures: count(raw.captures), deaths: count(raw.deaths),
    wounds: count(raw.wounds), mentions: count(raw.mentions), courseGold: raw.courseGold === true,
    ribbons: [...new Set(strings(raw.ribbons))], bars: [...new Set(strings(raw.bars))],
    campaign: { chapter: done.length, results: done, completed: count(c.completed) },
    log: Array.isArray(raw.log) ? raw.log.filter((l): l is LogEntry => typeof l?.map === "string" && typeof l?.at === "string").slice(0, logKept) : [],
  };
}
export function saveRecord(record: ServiceRecord, storage?: Store) {
  try { storage?.setItem(careerStorageKey, JSON.stringify(record)); } catch { /* Storage can be blocked. */ }
}

// ── Ranks ────────────────────────────────────────────────────────────────
// Private to Sergeant. Merit is the scoreboard's personal points plus a
// bonus for finishing and winning, so a steady battle or two makes Lance
// Corporal and Sergeant takes a good evening's fighting.
export const rankMerit: readonly number[] = [0, 2000, 6000, 15000];
export const rankNames: readonly string[] = ["Private", "Lance Corporal", "Corporal", "Sergeant"];
// What each army called the same step, as the deploy slip writes it.
const rankTitles: Record<FactionId, readonly [string, string, string, string]> = {
  british: ["Pte.", "L/Cpl.", "Cpl.", "Sgt."],
  anzac: ["Pte.", "L/Cpl.", "Cpl.", "Sgt."],
  french: ["Soldat", "Soldat de 1re classe", "Caporal", "Sergent"],
  german: ["Musketier", "Gefreiter", "Unteroffizier", "Sergeant"],
  ottoman: ["Nefer", "Onbaşı", "Çavuş", "Başçavuş"],
  trainingBlue: ["Recruit", "L/Cpl.", "Cpl.", "Sgt."],
  trainingRed: ["Rekrut", "Gefreiter", "Unteroffizier", "Sergeant"],
};
export const rankFor = (merit: number) => rankMerit.reduce((r, need, i) => merit >= need ? i : r, 0);
export const rankTitle = (rank: number, faction: FactionId) => rankTitles[faction][Math.max(0, Math.min(3, rank))];
/** Progress toward the next rank, 0 to 1, or undefined at Sergeant. */
export function nextRank(merit: number) {
  const rank = rankFor(merit);
  if (rank >= rankMerit.length - 1) return undefined;
  const from = rankMerit[rank], to = rankMerit[rank + 1];
  return { name: rankNames[rank + 1], need: to - merit, progress: (merit - from) / (to - from) };
}

// ── Ribbons ──────────────────────────────────────────────────────────────
// Stripes left to right, as the ribbon bar draws them.
export interface Ribbon { id: string; name: string; how: string; stripes: string[] }
export const ribbons: readonly Ribbon[] = [
  { id: "first-action", name: "First action", how: "Finish your first battle.", stripes: ["#6f5a3a", "#c8ba8a", "#6f5a3a"] },
  { id: "mention", name: "Mentioned in despatches", how: "Lead your side's personal points in a victory. An oak leaf for each mention.", stripes: ["#2f5d3a", "#d9c78c", "#2f5d3a"] },
  { id: "marksman", name: "Marksman", how: "Ten kills in one battle.", stripes: ["#26323a", "#9eb3b8", "#26323a", "#9eb3b8", "#26323a"] },
  { id: "storming-party", name: "Storming party", how: "Take part in three flag captures in one battle.", stripes: ["#7b2b23", "#e2d6b0", "#7b2b23"] },
  { id: "charmed-life", name: "Charmed life", how: "Fight a whole battle without being killed, with at least three kills.", stripes: ["#c7b24a", "#2b3d63", "#c7b24a"] },
  { id: "old-sweat", name: "Old sweat", how: "Fight twenty-five battles.", stripes: ["#4d3b2a", "#8b2e2a", "#4d3b2a", "#8b2e2a", "#4d3b2a"] },
  { id: "the-war", name: "The War 1915–1918", how: "Fight every chapter of The War through to the Armistice.", stripes: ["#7b2b23", "#c98a2e", "#d9c75a", "#4e8a4a", "#3a5f8f", "#5a3f7a", "#3a5f8f", "#4e8a4a", "#d9c75a", "#c98a2e", "#7b2b23"] },
];
// A ribbon for every front: earned by finishing a battle there, with a bar
// for a victory there.
export const fronts: readonly { map: string; name: string; stripes: string[] }[] = [
  { map: "gallipoli", name: "Gallipoli 1915", stripes: ["#c8a25a", "#2b4f7a", "#c8a25a"] },
  { map: "headland", name: "Flanders coast 1915", stripes: ["#2b4f7a", "#e2dccb", "#2b4f7a"] },
  { map: "sawmill", name: "Vosges 1915", stripes: ["#2f4a35", "#e2dccb", "#2f4a35"] },
  { map: "village", name: "Mons 1914", stripes: ["#8b2e2a", "#2b4f7a", "#8b2e2a"] },
  { map: "fort-vaux", name: "Fort Vaux 1916", stripes: ["#5d6a73", "#7d96a3", "#5d6a73"] },
  { map: "verdun", name: "Verdun 1916", stripes: ["#7d96a3", "#8b2e2a", "#7d96a3"] },
  { map: "trenches", name: "Ypres 1917", stripes: ["#5a4a30", "#8a8a52", "#5a4a30"] },
  { map: "night-raid", name: "Ypres night raid 1917", stripes: ["#1f2633", "#8a8a52", "#1f2633"] },
  { map: "zeppelin", name: "Airship L 49 1917", stripes: ["#3a4655", "#c9cfd4", "#3a4655"] },
  { map: "railhead", name: "Bapaume railhead 1918", stripes: ["#3d3a36", "#b0612f", "#3d3a36"] },
  { map: "spring-offensive", name: "St Quentin 1918", stripes: ["#4e5a3a", "#c7b24a", "#4e5a3a"] },
];
export const frontRibbon = (map: string) => `front:${map}`;

// ── Insignia ─────────────────────────────────────────────────────────────
// Worn on your own sleeves, which first person shows at the bottom of the
// screen (src/career-insignia.ts draws them).
export interface Insignia { woundStripes: number; serviceChevrons: number; crossedRifles: number }
export const insigniaRules = { maxWoundStripes: 5 };
export function insigniaFor(record: ServiceRecord): Insignia {
  return {
    woundStripes: Math.min(insigniaRules.maxWoundStripes, record.wounds),
    // One chevron for each year of The War you have fought through.
    serviceChevrons: campaignYears.filter((y) => campaignChapters.every((c, i) => c.year !== y || i < record.campaign.results.length)).length,
    crossedRifles: record.courseGold ? 1 : 0,
  };
}
export const unlocks = [
  { id: "serviceChevrons", name: "Service chevrons", how: "A chevron on the sleeve for each year of The War you fight through." },
  { id: "woundStripes", name: "Wound stripes", how: "A gold stripe on the sleeve for each battle in which you are wounded and fight on (up to five)." },
  { id: "crossedRifles", name: "Crossed rifles", how: "The skill-at-arms badge on the forearm, for a gold medal time on the Training course." },
] as const;
export const noInsignia: Insignia = { woundStripes: 0, serviceChevrons: 0, crossedRifles: 0 };

/** Writes a gold Training course time into the record. Pure: the caller saves it. */
export function awardCourseGold(before: ServiceRecord) {
  return { record: before.courseGold ? before : { ...before, courseGold: true }, unlocked: !before.courseGold };
}

// ── A battle's entry ─────────────────────────────────────────────────────
export interface BattleReport {
  map: string; result: LoggedResult;
  kills: number; assists: number; captures: number; deaths: number;
  points: number; topOfSide: boolean; wounded: boolean;
  // The chapter of The War this battle was fought as, if any.
  chapter?: number;
}
export const meritRules = { finished: 200, victory: 600, mention: 400 };
const logKept = 12;

export interface Entry {
  record: ServiceRecord; merit: number;
  promotedTo?: number; newRibbons: string[]; newUnlocks: string[];
  mentioned: boolean; bar?: string;
  chapter?: { index: number; result: BattleResult; finished: boolean };
}

/** Writes one finished battle into the record. Pure: the caller saves it. */
export function enterBattle(before: ServiceRecord, b: BattleReport, now = new Date()): Entry {
  const r: ServiceRecord = structuredClone(before);
  const won = b.result === "victory", finishedBattle = b.result !== "left";
  const mentioned = won && b.topOfSide && b.points > 0;
  const merit = Math.max(0, b.points) + (finishedBattle ? meritRules.finished : 0) + (won ? meritRules.victory : 0) + (mentioned ? meritRules.mention : 0);
  const rankBefore = rankFor(r.merit), insigniaBefore = insigniaFor(r);
  r.merit += merit; r.battles++; if (won) r.victories++;
  r.kills += b.kills; r.captures += b.captures; r.deaths += b.deaths;
  if (b.wounded) r.wounds++;
  if (mentioned) r.mentions++;
  const had = new Set(r.ribbons), give = (id: string, when: boolean) => { if (when) had.add(id); };
  give("first-action", finishedBattle);
  give("mention", mentioned);
  give("marksman", b.kills >= 10);
  give("storming-party", b.captures >= 3);
  give("charmed-life", b.deaths === 0 && b.kills >= 3);
  give("old-sweat", r.battles >= 25);
  if (fronts.some((f) => f.map === b.map)) give(frontRibbon(b.map), true);
  let bar: string | undefined;
  if (won && fronts.some((f) => f.map === b.map) && !r.bars.includes(b.map)) { r.bars.push(b.map); bar = b.map; }
  let chapter: Entry["chapter"];
  if (b.result !== "left" && b.chapter !== undefined && b.chapter === r.campaign.chapter && campaignChapters[b.chapter]?.map === b.map) {
    r.campaign.results.push(b.result);
    r.campaign.chapter++;
    const finished = r.campaign.chapter >= campaignChapters.length;
    if (finished) { r.campaign.completed++; give("the-war", true); }
    chapter = { index: b.chapter, result: b.result, finished };
  }
  const newRibbons = [...had].filter((id) => !r.ribbons.includes(id));
  r.ribbons = [...had];
  r.log = [{ at: now.toISOString(), map: b.map, result: b.result, merit }, ...r.log].slice(0, logKept);
  const rankAfter = rankFor(r.merit), insigniaAfter = insigniaFor(r);
  const newUnlocks = unlocks.filter((u) => {
    return insigniaAfter[u.id] > insigniaBefore[u.id];
  }).map((u) => u.id);
  return { record: r, merit, promotedTo: rankAfter > rankBefore ? rankAfter : undefined, newRibbons, newUnlocks, mentioned, bar, chapter };
}

// ── A battle in progress ─────────────────────────────────────────────────
// The battle you are fighting is kept beside the record and rewritten every
// few seconds. A finished battle clears it; one you leave (tab closed, another
// battlefield picked, page reloaded) is written in as "left" on the next visit.
export const openBattleKey = "sector-control-career-open";
export const leftBattleRules = { minSeconds: 60 };
export interface OpenBattle {
  map: string; kills: number; assists: number; captures: number; deaths: number;
  points: number; wounded: boolean; seconds: number;
}
type OpenStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export function saveOpenBattle(b: OpenBattle, storage?: OpenStore) {
  try { storage?.setItem(openBattleKey, JSON.stringify(b)); } catch { /* Storage can be blocked. */ }
}
export function clearOpenBattle(storage?: OpenStore) {
  try { storage?.removeItem(openBattleKey); } catch { /* Storage can be blocked. */ }
}
/** Writes a battle left unfinished into the record and clears it. Pure but for the open entry. */
export function settleOpenBattle(record: ServiceRecord, storage?: OpenStore, now = new Date()): ServiceRecord {
  let raw: Partial<OpenBattle> | null = null;
  try { raw = JSON.parse(storage?.getItem(openBattleKey) ?? "null"); } catch { raw = null; }
  clearOpenBattle(storage);
  if (!raw || typeof raw !== "object" || typeof raw.map !== "string") return record;
  const b = { kills: count(raw.kills), assists: count(raw.assists), captures: count(raw.captures), deaths: count(raw.deaths), points: count(raw.points) };
  if (count(raw.seconds) < leftBattleRules.minSeconds && b.points === 0) return record;
  return enterBattle(record, { map: raw.map, result: "left", ...b, topOfSide: false, wounded: raw.wounded === true }, now).record;
}

/** Two records of the same soldier folded into one (the old address's and this one's). */
export function mergeRecords(a: ServiceRecord, b: ServiceRecord): ServiceRecord {
  const further = b.campaign.results.length > a.campaign.results.length || (b.campaign.results.length === a.campaign.results.length && b.campaign.completed > a.campaign.completed) ? b : a;
  return {
    v: 1, enlisted: a.enlisted < b.enlisted ? a.enlisted : b.enlisted,
    merit: a.merit + b.merit, battles: a.battles + b.battles, victories: a.victories + b.victories,
    kills: a.kills + b.kills, captures: a.captures + b.captures, deaths: a.deaths + b.deaths,
    wounds: a.wounds + b.wounds, mentions: a.mentions + b.mentions, courseGold: a.courseGold || b.courseGold,
    ribbons: [...new Set([...a.ribbons, ...b.ribbons, ...(a.battles + b.battles >= 25 ? ["old-sweat"] : [])])],
    bars: [...new Set([...a.bars, ...b.bars])],
    campaign: { ...structuredClone(further.campaign), completed: Math.max(a.campaign.completed, b.campaign.completed) },
    log: [...a.log, ...b.log].sort((x, y) => y.at.localeCompare(x.at)).slice(0, logKept),
  };
}

/** Starts The War again from its first chapter; the rest of the record stays. */
export function restartCampaign(record: ServiceRecord): ServiceRecord {
  return { ...record, campaign: { ...record.campaign, chapter: 0, results: [] } };
}
