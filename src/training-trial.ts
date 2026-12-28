// Times over the Training Grounds' shoot house (src/shoot-house.ts): medals,
// this browser's best runs and how a time is written. Times are simulation
// ticks, so a pause never counts against the man running.
import { ticksPerSecond } from "./weapon-heat";
import { saveKeys } from "./save-store";

export type MedalId = "gold" | "silver" | "bronze";
export interface Medal {
  id: MedalId;
  label: string;
  ticks: number;
}

const seconds = (s: number) => Math.round(s * ticksPerSecond);
// The tests' scripted runner, who never misses and never hesitates, takes 30
// seconds. Gold asks for a run learned by heart, bronze for a steady first one.
export const trialMedals: readonly Medal[] = [
  { id: "gold", label: "Gold", ticks: seconds(45) },
  { id: "silver", label: "Silver", ticks: seconds(60) },
  { id: "bronze", label: "Bronze", ticks: seconds(90) },
];
/** The developers' own best run, shown on the board. Unset until one is recorded. */
export const trainingDevTime: number | undefined = undefined;

export const medalFor = (ticks: number) => trialMedals.find((m) => ticks <= m.ticks);
/** The best medal still within reach at this point of a run. */
export const nextMedal = (ticks: number) => trialMedals.find((m) => ticks < m.ticks);

export function formatTrialTime(ticks: number) {
  const tenths = Math.floor((ticks / ticksPerSecond) * 10);
  const m = Math.floor(tenths / 600),
    s = Math.floor(tenths / 10) % 60;
  return `${m}:${String(s).padStart(2, "0")}.${tenths % 10}`;
}

export interface TrialRecord {
  ticks: number;
  at: string;
  splits?: number[];
}
const storageKey = saveKeys.shootHouseTimes;
const kept = 5;
type Store = Pick<Storage, "getItem" | "setItem">;

export function trialTimes(storage?: Store): TrialRecord[] {
  try {
    const raw = JSON.parse(storage?.getItem(storageKey) ?? "[]");
    return Array.isArray(raw)
      ? raw
          .filter((r): r is TrialRecord => Number.isFinite(r?.ticks) && r.ticks > 0 && typeof r.at === "string")
          .sort((a, b) => a.ticks - b.ticks)
          .slice(0, kept)
      : [];
  } catch {
    return [];
  }
}

/** Saves a finished run on this device. Returns the board and the run's place on it (0 = new best). */
export function recordTrialTime(ticks: number, storage?: Store, now = new Date(), splits?: number[]) {
  const previous = trialTimes(storage);
  const record: TrialRecord = { ticks, at: now.toISOString(), ...(splits ? { splits: [...splits] } : {}) };
  const times = [...previous, record].sort((a, b) => a.ticks - b.ticks).slice(0, kept);
  try {
    storage?.setItem(storageKey, JSON.stringify(times));
  } catch {
    /* Storage can be blocked. */
  }
  const rank = times.indexOf(record);
  return { times, rank: rank < 0 ? undefined : rank, best: rank === 0, previousBest: previous[0]?.ticks };
}

/** The splits of this device's best run, to race against. */
export function bestSplits(storage?: Store) {
  return trialTimes(storage)[0]?.splits;
}

/** A signed difference such as "−2.3" (ahead) or "+0.4" (behind). */
export function formatDelta(ticks: number) {
  const tenths = Math.round((Math.abs(ticks) / ticksPerSecond) * 10);
  const m = Math.floor(tenths / 600),
    rest = (tenths % 600) / 10;
  return `${ticks < 0 ? "−" : "+"}${m ? `${m}:${rest.toFixed(1).padStart(4, "0")}` : rest.toFixed(1)}`;
}

/** The board shown after a run: this device's best times with the dev time among them. */
export function trialBoard(times: readonly TrialRecord[], latest?: TrialRecord, devTicks = trainingDevTime) {
  const rows: { label: string; ticks: number; latest?: boolean; dev?: boolean }[] = times.map((r) => ({
    label: new Date(r.at).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    ticks: r.ticks,
    latest: r === latest,
  }));
  if (devTicks) rows.push({ label: "Dev time", ticks: devTicks, dev: true });
  return rows.sort((a, b) => a.ticks - b.ticks);
}
