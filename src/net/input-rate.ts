// An honest page sends one input per step of its room, 60 a second at most,
// and never more on average: after a slow frame it sends the few it owed,
// and a network stall (Wi-Fi retransmits, a busy room) can hold a few
// seconds of them and deliver them at once. Two buckets keep such bursts
// from ever costing a player their seat while still stopping a flood:
// beyond the soft one, inputs are dropped (the room folds a backlog anyway);
// only a sustained flood past the hard one closes the connection. That one
// holds a minute of a page's inputs, as long as a lost player's place is kept:
// with 12 seconds of them, a room or a network that stood still for longer
// cost everybody in it their seats once it went on (Mons, 2026-12-28).
const soft = { perSecond: 90, burst: 360 };
const hard = { perSecond: 180, burst: 3600 };

class Bucket {
  private available: number;

  constructor(
    private readonly rule: { perSecond: number; burst: number },
    private updatedAt: number,
  ) {
    this.available = rule.burst;
  }

  take(now: number) {
    if (now > this.updatedAt) {
      this.available = Math.min(this.rule.burst, this.available + ((now - this.updatedAt) * this.rule.perSecond) / 1000);
      this.updatedAt = now;
    }
    if (this.available < 1) return false;
    this.available--;
    return true;
  }
}

export type InputVerdict = "accept" | "drop" | "flood";

export class InputRate {
  private readonly soft: Bucket;
  private readonly hard: Bucket;

  constructor(now: number) {
    this.soft = new Bucket(soft, now);
    this.hard = new Bucket(hard, now);
  }

  /** Whether to use a message that arrived now, ignore it, or close a flooding connection. */
  take(now: number): InputVerdict {
    if (!this.hard.take(now)) return "flood";
    return this.soft.take(now) ? "accept" : "drop";
  }
}
