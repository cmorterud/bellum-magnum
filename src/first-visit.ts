// How far someone new gets, so it shows where visitors leave: each step of a
// first visit counted once (src/analytics.ts), and nobody's after his second
// battle begins. No step says who he is, and nothing is stored for it.
import { countEvent } from "./analytics";
import type { ServiceRecord } from "./career";
import type { Event, Soldier } from "./sim-types";

/** In the order they come; the numbers keep them so in the list of events. */
export const visitSteps = {
  play: "first-visit/1-play",
  battle: "first-visit/2-battle",
  shot: "first-visit/3-shot",
  flag: "first-visit/4-flag",
  results: "first-visit/5-results",
  second: "first-visit/6-second-battle",
} as const;
export type VisitStep = keyof typeof visitSteps;

export class FirstVisit {
  private sent = new Set<VisitStep>();
  /** The battle now running is his first. */
  private first = false;
  constructor(private send: (path: string) => void = countEvent) {}
  play(record: Pick<ServiceRecord, "battles">) {
    if (record.battles === 0) this.step("play");
  }
  begin(counts: boolean, record: Pick<ServiceRecord, "battles">) {
    this.first = counts && record.battles === 0;
    if (this.first) this.step("battle");
    else if (counts && record.battles === 1) this.step("second");
  }
  event(e: Event, me: Pick<Soldier, "id" | "captures">) {
    if (!this.first) return;
    if (e.type === "fire" && e.actor === me.id) this.step("shot");
    if (me.captures > 0) this.step("flag");
    if (e.type === "end") this.step("results");
  }
  private step(step: VisitStep) {
    if (this.sent.has(step)) return;
    this.sent.add(step);
    this.send(visitSteps[step]);
  }
}
export const firstVisit = new FirstVisit();
