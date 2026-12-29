import { HitchMeter } from "./field-reports";

/** The live connection, as src/coop/client.ts ConnectionStats has it. */
export interface Link {
  latencyMs?: number;
  jitterMs: number;
  silentMs: number;
  pageHeld: boolean;
}

const firstMs = 10_000,
  everyMs = 60_000;
/** Snapshots this uneven show the warning (src/coop/hud.ts linkQuality). */
const unevenMs = 80;

/** Sums up each minute of play for the visit (src/visits.ts minuteNumbers). */
export class VisitMinutes {
  private meter = new HitchMeter();
  private from = 0;
  private due = firstMs;
  private link = { ms: 0, late: 0, gap: 0, ping: -1 };
  private workMs = 0;
  constructor(
    /** `workMs`: what the page itself spent on a frame, on average. The rest of a slow one is the graphics chip's. */
    private send: (n: number[], workMs: number) => void,
    /** Whether anybody has touched the controls since then: a battle left running is nobody's. */
    private touchedSince: (at: number) => boolean,
  ) {}

  begin(now: number) {
    this.due = firstMs;
    this.reset(now);
  }

  frame(ms: number, playing: boolean, now: number, link?: Link, workMs = 0) {
    if (!playing) return;
    this.meter.add(ms);
    this.workMs += workMs;
    // A page that stood still says nothing about the connection.
    if (link && !link.pageHeld && ms < 250) {
      this.link.ms += ms;
      if (link.jitterMs > unevenMs) this.link.late += ms;
      if (Number.isFinite(link.silentMs)) this.link.gap = Math.max(this.link.gap, link.silentMs);
      this.link.ping = link.latencyMs ?? this.link.ping;
    }
    if (this.meter.playedMs >= this.due) {
      this.due = everyMs;
      this.close(now);
    }
  }

  /** The battle is over or the page closes: what is left of a minute counts too. */
  end(now: number) {
    if (this.meter.playedMs >= 5000) this.close(now);
    else this.reset(now);
  }

  private close(now: number) {
    const { meter, link } = this;
    if (this.touchedSince(this.from)) {
      const online = link.ms > 0;
      const numbers = [
        (1000 * meter.frames) / meter.playedMs,
        meter.percentile(0.95),
        meter.worstMs,
        meter.hitches.reduce((a, b) => a + b, 0),
        meter.hitches.at(-1)!,
        online ? link.ping : -1,
        online ? (100 * link.late) / link.ms : -1,
        online ? link.gap : -1,
      ];
      this.send(numbers, this.workMs / meter.frames);
    }
    this.reset(now);
  }

  private reset(now: number) {
    this.meter = new HitchMeter();
    this.workMs = 0;
    this.link = { ms: 0, late: 0, gap: 0, ping: -1 };
    this.from = now;
  }
}
