import type { Ask, HealthQuestion } from "./health-queries";

// Asks the health page's questions, no more often than their answers change,
// and keeps the last good answer for when Cloudflare refuses.
//
// Its SQL API limits how many questions an account may ask in a while, without
// saying how many. On 2026-12-29 one open page asked all 13 questions three to
// seven times every 30 seconds, until every one was refused and the page stood empty.
export type Row = Record<string, unknown>;
export interface Kept {
  name: string;
  /** The last good answer and when it came, in milliseconds; null when there was none yet. */
  rows: Row[] | null;
  at: number;
  /** Refused since then: when last, how many times running, and what Cloudflare said. */
  refused?: { at: number; times: number; why: string };
}
/** Where answers outlive one copy of the Worker: the PlayingNow object. */
export interface Shelf {
  healthKept(): Promise<Kept[]>;
  keepHealth(kept: Kept): Promise<void>;
}

const minute = 60_000;
/** How long an answer serves. What is happening now is asked each minute; a week's totals hardly move. */
const servesMs: Record<HealthQuestion, number> = {
  people: minute,
  events: minute,
  loads: minute,
  played: minute,
  maps: 2 * minute,
  hours: 5 * minute,
  battles: 5 * minute,
  links: 5 * minute,
  clicks: 5 * minute,
  slowClicks: 5 * minute,
  errors: 5 * minute,
  places: 5 * minute,
  pageErrors: 5 * minute,
  days: 15 * minute,
  tests: 15 * minute,
  blocked: 15 * minute,
  rooms: 15 * minute,
  objects: 15 * minute,
};
/** Older than this an answer says nothing about now. */
export const keepAnswerMs = 24 * 60 * minute;
/** After a refusal: 1 minute, then 2, 4, 8 and at most 15. */
const restMs = (times: number) => Math.min(15, 2 ** (times - 1)) * minute;
/** Questions under way at once, each asked `tries` or `moreTries` times together. */
const lanes = 3;

// Cloudflare's database answers about half the time from a copy that lacks rows,
// or has none, or counts too many, and doesn't say so (measured 2026-12-29:
// 36 Play presses in 9 of 20 answers, 0 to 11 in the others). So each question
// is asked a few times, and more often while the answers differ.
const tries = 3,
  moreTries = 4;
/** How much is in an answer, to tell two apart. Averages and the approximate "last" are left out, as they waver by themselves. */
const amount = (rows: Row[]) =>
  Math.round(
    rows.reduce(
      (sum, row) =>
        sum + Object.entries(row).reduce((s, [key, v]) => s + (typeof v === "number" && key !== "last" && key !== "fps" ? v : 0), 0),
      0,
    ),
  );
/** The answer given most often, an empty one only when there is no other; of two as common, the fuller. */
export function likeliest<T extends Row>(answers: T[][]): T[] | undefined {
  const kinds = new Map<string, { rows: T[]; amount: number; times: number }>();
  for (const rows of answers) {
    const much = amount(rows),
      key = `${rows.length}:${much}`,
      kind = kinds.get(key);
    if (kind) kind.times++;
    else kinds.set(key, { rows, amount: much, times: 1 });
  }
  return [...kinds.values()].sort(
    (a, b) => Number(b.amount > 0) - Number(a.amount > 0) || b.times - a.times || b.rows.length - a.rows.length || b.amount - a.amount,
  )[0]?.rows;
}

const filled = (row: Row): Row => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v ?? 0]));

/** One question's answer, or what Cloudflare said when it refused any of the tries: the rest may all be from a bad copy. */
export async function answer(sql: AnalyticsSQLBinding, { query, params }: Ask): Promise<{ rows: Row[] } | { why: string }> {
  const answers: Row[][] = [];
  let why: string | undefined;
  const again = (times: number) =>
    Promise.all(
      Array.from({ length: times }, async () => {
        try {
          answers.push((await sql.query<Row>({ query, params })).data.map(filled));
        } catch (error) {
          why ??= String(error).slice(0, 200);
        }
      }),
    );
  await again(tries);
  const sizes = new Set(answers.map(amount));
  // Asking a database that refuses only makes it refuse for longer.
  if (why === undefined && (sizes.size > 1 || sizes.has(0))) await again(moreTries);
  return why === undefined ? { rows: likeliest(answers)! } : { why };
}

/** Every question's latest good answer, asking those that are due. `memory` is this copy of the Worker's own. */
export async function answers(
  sql: AnalyticsSQLBinding | undefined,
  asks: Record<HealthQuestion, Ask>,
  midnight: number,
  now: number,
  memory: Map<string, Kept>,
  shelf?: Shelf,
): Promise<Record<HealthQuestion, Kept>> {
  // Out of reach or still on older code: then this copy's own memory has to do.
  for (const kept of (await shelf?.healthKept().catch(() => null)) ?? []) {
    const mine = memory.get(kept.name);
    if (!mine || lastHeard(kept) > lastHeard(mine)) memory.set(kept.name, kept);
  }
  for (const [name, kept] of memory) if (lastHeard(kept) <= now - keepAnswerMs) memory.delete(name);
  const queue = Object.keys(asks) as HealthQuestion[],
    found = {} as Record<HealthQuestion, Kept>;
  const work = async () => {
    for (let question = queue.shift(); question; question = queue.shift()) {
      // Only the days are cut at the reader's own midnight.
      const name = question === "days" ? `days ${midnight}` : question,
        last = memory.get(name);
      const due = !last || (last.refused ? now >= last.refused.at + restMs(last.refused.times) : now >= last.at + servesMs[question]);
      if (!due) {
        found[question] = last;
        continue;
      }
      const got = sql ? await answer(sql, asks[question]) : { why: "there is no database here" };
      const kept: Kept =
        "rows" in got
          ? { name, rows: got.rows, at: now }
          : {
              name,
              rows: last?.rows ?? null,
              at: last?.at ?? 0,
              refused: { at: now, times: (last?.refused?.times ?? 0) + 1, why: got.why },
            };
      if ("why" in got) console.warn(`health: ${question}: ${got.why}`);
      memory.set(name, kept);
      found[question] = kept;
      await shelf?.keepHealth(kept).catch(() => {});
    }
  };
  await Promise.all(Array.from({ length: lanes }, work));
  return found;
}
const lastHeard = (kept: Kept) => Math.max(kept.at, kept.refused?.at ?? 0);
