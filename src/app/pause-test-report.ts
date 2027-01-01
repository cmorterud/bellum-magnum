// What the pause test (pause-test.ts) tries, and how it tells what it found.
const ways = {
  kept: "size kept under the bar",
  follows: "size follows the bar",
} as const;
export type Way = keyof typeof ways;
/** As it is now and as it was before, in turns. What a round's Resume does is still going on in the next one's pause. */
export const rounds: readonly Way[] = ["kept", "kept", "follows", "follows", "kept", "kept", "follows", "follows"];
export const watchMs = 3000;

/** The longest wait between two moments that was still going on after `from`, one that isn't over by `until` too. */
export function longest(times: readonly number[], from: number, until: number): number {
  let most = until - Math.max(0, times.at(-1) ?? 0);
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
