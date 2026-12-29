// When two reports are the same error, and when one is worth telling the owner
// of: shared by the emails (worker/error-watch.ts) and the GitHub issue
// (tools/error-alerts.mjs), which runs this file as it is, so it imports nothing.

/** "error": a player's browser, "lost": a page that crashed, "server": a co-op room or the Worker. */
export type TroubleKind = "error" | "lost" | "server";

export const alarmRules = {
  /** Reports in a day before a pattern counts as new. Crashed pages and cut-off rooms can be a power cut or Cloudflare moving a room: one alone says little. */
  newError: 1,
  newCrash: 3,
  /** A known error is told again from this many a day, at this many times what was told before. */
  jumpFrom: 5,
  jumpTimes: 3,
} as const;

/** The same error in every build, as 12 hex digits: no numbers, build hashes or shortened names count. */
export function pattern(kind: string, message: unknown, location: unknown): string {
  const plain = String(message ?? "")
    .replace(/^\[frame\] /, "")
    .replace(/(?<![\w$.])[\w$]{1,3}(?=[.[(])/g, "_")
    .replace(/\d+/g, "#");
  const file = String(location ?? "")
    .replace(/^.*@/, "")
    .replace(/:\d+(:\d+)?$/, "")
    .replace(/-[\w-]{8}(?=\.\w+$)/, "");
  return hash(`${kind}|${plain}|${file}`);
}

function hash(text: string): string {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 16).toString(16).padStart(4, "0");
}

/** How many reports in a day make this pattern news, when nothing was told of it before. */
export const newsAt = (kind: string, message: string): number =>
  kind === "lost" || /stopped in the middle of a battle/.test(message) ? alarmRules.newCrash : alarmRules.newError;

/** The same for one that is known, from the most a day there was before. */
export const jumpAt = (before: number): number => Math.max(alarmRules.jumpFrom, alarmRules.jumpTimes * before);

/** Report text on one line with nothing in it to click: anyone can send a report. */
export const unlinked = (text: unknown, max: number): string =>
  String(text ?? "")
    .replace(/\b[a-z][\w+.-]*:\/\/\S*/gi, "(address)")
    .replace(/\bwww\.\S+/gi, "(address)")
    .replace(/\S+@\S+\.[a-z]{2,}\b(?!:\d)/gi, "(address)")
    .replace(/\p{Cc}+/gu, " ")
    .trim()
    .slice(0, max);
