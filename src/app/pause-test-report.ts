// What the pause test (pause-test.ts) tries, and how it tells what it found.
const ways = {
  usual: "as it is",
  sound: "sound kept on",
  blur: "no blur",
  mouse: "mouse not taken",
  all: "all three",
} as const;
export type Way = keyof typeof ways;
/** Twice each, the second time the other way round, so a battle that gets slower doesn't count against the last. */
export const rounds: readonly Way[] = ["usual", "sound", "blur", "mouse", "all", "all", "mouse", "blur", "sound", "usual"];
export const watchMs = 3000;

/** The longest wait between two moments that was still going on after `from`. */
export function longest(times: readonly number[], from: number): number {
  let most = 0;
  for (let i = 1; i < times.length; i++) if (times[i] > from) most = Math.max(most, times[i] - times[i - 1]);
  return Math.round(most);
}

/** One press: waits for a picture and for the page itself, and the longest single call, all in milliseconds. */
export interface Waits {
  picture: number;
  page: number;
  drawing: number;
  call: number;
  pictures: number;
}
export interface Round {
  way: Way;
  /** Whether the browser held the mouse as the battle was stopped. */
  held: boolean;
  before: Waits;
  stop: Waits;
  go: Waits;
  seen: string[];
}
export function report(list: readonly Round[], about: string): string {
  const cell = (w: Waits) => `${w.picture}/${w.page}/${w.drawing}/${w.call} (${w.pictures})`;
  return [
    `Pause test, ${about}`,
    "longest wait in ms: picture/page/drawing/call (pictures in 3 s)",
    ...list.map(
      (r, i) =>
        `${i + 1}. ${ways[r.way]}${r.held ? "" : ", mouse was free"}: playing ${cell(r.before)}, pause ${cell(r.stop)}, resume ${cell(r.go)}${r.seen.length ? `, ${r.seen.join(" ")}` : ""}`,
    ),
  ].join("\n");
}
