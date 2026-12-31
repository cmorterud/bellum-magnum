// What's new, for players: plain dated lines, each written with the change it
// tells of (whats-new/README.md) and read once by the build (tools/whats-new.mjs).

export interface NewLine {
  /** YYYY-MM-DD. */
  date: string;
  text: string;
  /** A player asked for it. */
  asked?: true;
}

export const builtNews = (): NewLine[] => (typeof __WHATS_NEW__ !== "undefined" ? __WHATS_NEW__ : []);

/** After this many days without a change an old date would say that nobody is at work: none is shown. */
export const freshDays = 14;
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Whole days on the visitor's calendar. A visitor west of us can still be in the day before: that is today. */
function daysAgo(date: string, now: Date) {
  const [y, m, d] = date.split("-").map(Number);
  return Math.max(0, Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(y, m - 1, d)) / 864e5));
}

/** "30 December". */
export function dayName(date: string) {
  const [, m, d] = date.split("-").map(Number);
  return `${d} ${months[m - 1]}`;
}

/** "Today", "Yesterday", or nothing for an earlier day. */
export const nearDay = (date: string, now = new Date()) => ["Today", "Yesterday"][daysAgo(date, now)];

export const isFresh = (date: string, now = new Date()) => daysAgo(date, now) <= freshDays;

/** "Updated today", or nothing once the date is old. */
export function updated(date: string, now = new Date()): string | undefined {
  if (!isFresh(date, now)) return undefined;
  return `Updated ${nearDay(date, now)?.toLowerCase() ?? dayName(date)}`;
}

/** The lines day by day, in the order they came. */
export function byDay(lines: NewLine[]): { date: string; lines: NewLine[] }[] {
  const days: { date: string; lines: NewLine[] }[] = [];
  for (const line of lines) {
    const last = days.at(-1);
    if (last?.date === line.date) last.lines.push(line);
    else days.push({ date: line.date, lines: [line] });
  }
  return days;
}
