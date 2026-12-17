// The co-op room's own numbers for a profile (src/coop/net-profile.ts):
// collected each tick on the Worker for little more than a few additions,
// and sent once a second only to a player who is recording.
import { coopSeats, coopTickRate, type RoomStats, type Seat } from "./protocol";

export const roomStatsWindowMs = 1000;
const dueMs = 1000 / coopTickRate;

type Counts = { arrived: number; folded: number; backlogMax: number };

export class RoomStatsWindow {
  private from: number;
  private ticks = 0;
  private publishes = 0;
  private behindMax = 0;
  private burstMax = 0;
  private lastTimer?: number;
  private timerGapMaxMs = 0;
  private lateTimers = 0;
  private bytes = 0;
  private bytesMax = 0;
  private historyBytes = 0;
  private bufferedMax: number[] = coopSeats.map(() => 0);
  private events = 0;
  private counted: Counts[] = coopSeats.map(() => ({ arrived: 0, folded: 0, backlogMax: 0 }));

  constructor(now: number) {
    this.from = now;
  }

  /** A timer callback ran `steps` ticks and left `behind` still owed. */
  timer(now: number, steps: number, behind: number) {
    if (this.lastTimer !== undefined) {
      const gap = now - this.lastTimer;
      this.timerGapMaxMs = Math.max(this.timerGapMaxMs, gap);
      if (gap > dueMs * 2) this.lateTimers++;
    }
    this.lastTimer = now;
    this.ticks += steps;
    this.burstMax = Math.max(this.burstMax, steps);
    this.behindMax = Math.max(this.behindMax, behind);
  }

  publish(bytes: number, events: number, history = 0) {
    this.publishes++;
    this.bytes += bytes;
    this.bytesMax = Math.max(this.bytesMax, bytes);
    this.historyBytes += history;
    this.events += events;
  }

  buffered(seat: Seat, bytes: number) {
    if (Number.isFinite(bytes)) this.bufferedMax[seat] = Math.max(this.bufferedMax[seat], bytes);
  }

  due(now: number) {
    return now - this.from >= roomStatsWindowMs;
  }

  /** Closes the window: counts are the seats' running totals from CoopRoom.inputCounts. */
  take(now: number, counts: readonly Counts[], soldiers: number, projectiles: number): RoomStats {
    const before = this.counted;
    const stats: RoomStats = {
      windowMs: now - this.from,
      ticks: this.ticks,
      publishes: this.publishes,
      behindMax: this.behindMax,
      burstMax: this.burstMax,
      timerGapMaxMs: this.timerGapMaxMs,
      lateTimers: this.lateTimers,
      snapshotBytes: { mean: this.publishes ? Math.round(this.bytes / this.publishes) : 0, max: this.bytesMax },
      historyBytes: this.historyBytes,
      inputs: counts.map((c, i) => c.arrived - (before[i]?.arrived ?? 0)),
      folded: counts.map((c, i) => c.folded - (before[i]?.folded ?? 0)),
      backlogMax: counts.map((c) => c.backlogMax),
      bufferedMax: [...this.bufferedMax],
      soldiers,
      projectiles,
      events: this.events,
    };
    this.counted = counts.map((c) => ({ ...c }));
    this.from = now;
    this.ticks = this.publishes = this.behindMax = this.burstMax = this.timerGapMaxMs = this.lateTimers = 0;
    this.bytes = this.bytesMax = this.historyBytes = this.events = 0;
    this.bufferedMax = coopSeats.map(() => 0);
    return stats;
  }
}

/** A stretch of windows in a few numbers, for the stats endpoint and the Worker's log line. */
export function summarizeWindows(windows: readonly RoomStats[]) {
  if (!windows.length) return null;
  const seconds = windows.reduce((a, w) => a + w.windowMs, 0) / 1000;
  const tps = windows.map((w) => (w.ticks * 1000) / Math.max(1, w.windowMs));
  const total = (f: (w: RoomStats) => number) => windows.reduce((a, w) => a + f(w), 0);
  const max = (f: (w: RoomStats) => number) => Math.max(...windows.map(f));
  const one = (n: number) => Math.round(n * 10) / 10;
  return {
    seconds: one(seconds),
    ticksPerSecond: { mean: one(tps.reduce((a, b) => a + b, 0) / tps.length), min: one(Math.min(...tps)) },
    behindMaxTicks: max((w) => w.behindMax),
    burstMax: max((w) => w.burstMax),
    timerGapMaxMs: max((w) => w.timerGapMaxMs),
    lateTimers: total((w) => w.lateTimers),
    snapshotsPerSecond: one(total((w) => w.publishes) / seconds),
    snapshotBytes: {
      mean: Math.round(
        total((w) => w.snapshotBytes.mean * w.publishes) /
          Math.max(
            1,
            total((w) => w.publishes),
          ),
      ),
      max: max((w) => w.snapshotBytes.max),
    },
    // Each snapshot goes to every player.
    kbOutPerSecondPerPlayer: one(total((w) => w.snapshotBytes.mean * w.publishes + w.historyBytes / 2) / 1024 / seconds),
    inputsPerSecond: coopSeats.map((i) => one(total((w) => w.inputs[i] ?? 0) / seconds)),
    folded: coopSeats.map((i) => total((w) => w.folded[i] ?? 0)),
    backlogMax: coopSeats.map((i) => max((w) => w.backlogMax[i] ?? 0)),
    bufferedMaxBytes: coopSeats.map((i) => max((w) => w.bufferedMax[i] ?? 0)),
    soldiers: max((w) => w.soldiers),
  };
}
