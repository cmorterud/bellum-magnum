import { expect, it } from "vitest";
import { PlayerClock } from "./player-clock";

const step = 1000 / 60;

/**
 * A room on Cloudflare's clock: after a stall it goes on from where it stopped
 * and gains an eighth. Answers how late the room's steps are, by the real time.
 */
function play(options: {
  players?: number;
  corrected?: boolean;
  seconds?: number;
  stall?: { at: number; ms: number };
  /** When the room's own clock jumps to the time it is. */
  jump?: number;
  page?: { at: number; ms: number };
  line?: { from: number; to: number; ms: number };
  fast?: number;
}) {
  const { players = 2, corrected = true, seconds = 12, stall, jump, page, line, fast = 1 } = options;
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const clock = new PlayerClock(step),
    late: { at: number; ms: number; correction: number }[] = [],
    way: { at: number; seat: number; sequence: number }[] = [],
    next = Array.from({ length: players }, (_, i) => i * 5),
    sent = next.map(() => 0),
    came = next.map(() => 0);
  let own = 0,
    beatAt = 0,
    steps = 0;
  for (let real = 0; real < seconds * 1000; real++) {
    for (let seat = 0; seat < players; seat++)
      while (next[seat] <= real) {
        const slow = seat === 0 && line && real >= line.from && real < line.to ? line.ms : 0;
        // In the order they were sent, as a socket keeps them.
        came[seat] = Math.max(came[seat], real + 40 + seat * 15 + random() * 20 + slow);
        way.push({ at: came[seat], seat, sequence: ++sent[seat] });
        next[seat] += seat === 0 ? step / fast : step;
        if (seat === 0 && page && next[0] >= page.at && next[0] < page.at + page.ms) next[0] += page.ms;
      }
    if (stall && real >= stall.at && real < stall.at + stall.ms) continue;
    own = real === jump ? real : Math.min(real, own + 1.125);
    for (let i = 0; i < way.length; i++)
      if (way[i].at <= real) {
        clock.input(way[i].seat, way[i].sequence, own);
        way.splice(i--, 1);
      }
    if (real < beatAt) continue;
    beatAt = real + (own < real ? step / 1.125 : step);
    if (corrected) clock.update(own);
    const due = Math.floor((own + clock.correction) / step) - steps;
    steps += Math.max(0, Math.min(4, due));
    late.push({ at: real, ms: real - steps * step, correction: clock.correction });
  }
  return { late, worst: (from: number, to: number) => Math.max(...late.filter((l) => l.at >= from && l.at < to).map((l) => l.ms)) };
}

it("finds a stalled room's time again within half a second, where its own clock takes seconds", () => {
  const stall = { at: 5000, ms: 680 };
  expect(play({ stall, corrected: false }).worst(7000, 7500)).toBeGreaterThan(300);
  for (const players of [1, 2, 8]) {
    const { late, worst } = play({ stall, players });
    expect(worst(6200, 12_000)).toBeLessThan(70);
    // Never ahead of the time either, once its own clock has caught up as well.
    expect(Math.min(...late.map((l) => l.ms))).toBeGreaterThan(-60);
    expect(late.at(-1)!.correction).toBeLessThan(250);
  }
});

it("leaves a room that is on time alone, whatever the network's jitter", () => {
  expect(play({}).late.every((l) => l.correction === 0)).toBe(true);
});

it("isn't moved by a page that stood still, nor by a line that got slow and then quick again", () => {
  expect(play({ page: { at: 4000, ms: 900 } }).late.every((l) => l.correction === 0)).toBe(true);
  expect(play({ line: { from: 4000, to: 7000, ms: 250 } }).late.every((l) => l.correction === 0)).toBe(true);
});

it("lets no one player hurry the others, and nobody by more than a second and a half", () => {
  expect(play({ fast: 1.2 }).late.every((l) => l.correction === 0)).toBe(true);
  expect(Math.max(...play({ fast: 1.5, players: 1, seconds: 20 }).late.map((l) => l.correction))).toBeLessThanOrEqual(1500);
});

it("gives the time back at once when the room's own clock jumps to it", () => {
  const { late, worst } = play({ stall: { at: 5000, ms: 900 }, jump: 7000 });
  expect(worst(6400, 12_000)).toBeLessThan(70);
  expect(Math.min(...late.map((l) => l.ms))).toBeGreaterThan(-90);
  expect(late.find((l) => l.at > 7300)!.correction).toBeLessThan(30);
});
