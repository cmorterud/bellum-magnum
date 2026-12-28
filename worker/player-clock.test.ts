import { expect, it } from "vitest";
import { Playout } from "../src/net/playout";
import { PlayerClock } from "./player-clock";

const step = 1000 / 60;

/**
 * A room on Cloudflare's clock: after a stall it goes on from where it stopped
 * and gains an eighth. Answers how uneven its players find it, by the page's own measure.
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
  /** What a step costs, during which nothing else runs. */
  cost?: (at: number) => number;
}) {
  const { players = 2, corrected = true, seconds = 12, stall, jump, page, line, fast = 1, cost = () => 0 } = options;
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const clock = new PlayerClock(step),
    late: { at: number; ms: number; jitter: number; correction: number }[] = [],
    shown = new Playout(30, 0.5),
    way: { at: number; seat: number; sequence: number }[] = [],
    next = Array.from({ length: players }, (_, i) => i * 5),
    sent = next.map(() => 0),
    came = next.map(() => 0);
  let own = 0,
    beatAt = 0,
    busyUntil = 0,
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
    if (real < busyUntil) continue;
    for (let i = 0; i < way.length; i++)
      if (way[i].at <= real) {
        clock.input(way[i].seat, way[i].sequence, own);
        way.splice(i--, 1);
      }
    if (real < beatAt) continue;
    beatAt = real + (own < real ? step / 1.125 : step);
    if (corrected) clock.update(own);
    const taken = clock.steps(own, 0, steps / 2, 0.5).steps;
    if (!taken) continue;
    steps += taken;
    busyUntil = real + cost(real) * taken;
    shown.arrive(steps / 2, Math.max(real, busyUntil));
    late.push({ at: real, ms: real - steps * step, jitter: shown.jitterMs, correction: clock.correction });
  }
  return {
    late,
    uneven: (from: number, to: number) => {
      const some = late.filter((l) => l.at >= from && l.at < to);
      return some.filter((l) => l.jitter > 80).length / some.length;
    },
    rate: (from: number, to: number) => (late.filter((l) => l.at >= from && l.at < to).length * 1000) / (to - from),
  };
}

it("is even again as soon as a stall has left the page's two seconds, where its own clock takes far longer", () => {
  const stall = { at: 5000, ms: 680 };
  expect(play({ stall, corrected: false }).uneven(7800, 9800)).toBeGreaterThan(0.9);
  for (const players of [1, 2, 8]) {
    const { late, uneven, rate } = play({ stall, players });
    expect(uneven(7800, 12_000)).toBe(0);
    expect(rate(6000, 12_000)).toBeGreaterThan(58);
    // The time it lost is let go, not raced after: it stays as late as the stall made it.
    expect(late.at(-1)!.ms).toBeGreaterThan(550);
    expect(late.at(-1)!.ms).toBeLessThan(720);
  }
});

it("goes on evenly, a step or two at a time, where the work is more than it has time for", () => {
  // Three seconds of 25 ms steps in the middle.
  const { late, uneven, rate } = play({ cost: (at) => (at > 5000 && at < 8000 ? 25 : 4) });
  expect(rate(5000, 8000)).toBeGreaterThan(18);
  expect(uneven(10_500, 12_000)).toBe(0);
  expect(late.at(-1)!.ms).toBeLessThan(2000);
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

it("gives the correction back at once when the room's own clock jumps to the time it is", () => {
  const { late, uneven, rate } = play({ stall: { at: 5000, ms: 900 }, jump: 7000 });
  expect(uneven(8000, 12_000)).toBe(0);
  expect(rate(7000, 12_000)).toBeGreaterThan(57);
  expect(late.find((l) => l.at > 7300)!.correction).toBeLessThan(30);
});
