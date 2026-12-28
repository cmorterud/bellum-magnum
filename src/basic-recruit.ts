// One recruit on Basic training: what the course remembers of him alone.
// src/basic-training.ts keeps one for each player.

/** A step's own notes, cleared as it opens. What they count is the step's business. */
export interface Notes {
  count: number;
  flag: number;
  marked: number[];
}
export const newNotes = (): Notes => ({ count: 0, flag: 0, marked: [] });

export interface BasicReport {
  ticks: number;
  shots: number;
  hits: number;
  madHits: number;
  /** Bombs thrown until one landed among the figures, and how close it fell in metres. */
  bombs: number;
  bombMiss?: number;
  chargeTicks?: number;
  assaultTicks?: number;
  deaths: number;
  skipped: number;
}

export class Recruit {
  notes = newNotes();
  report: BasicReport = { ticks: 0, shots: 0, hits: 0, madHits: 0, bombs: 0, deaths: 0, skipped: 0 };
  /** When he finished the step the course is on. */
  passedAt?: number;
  said?: { text: string; good: boolean; until: number };
  /** Enter, waiting for the next tick. */
  wantSkip = false;
  /** He has been stood somewhere: his page lets go of a held stance and looks where he now looks. */
  released = false;
  constructor(readonly id: number) {}
}
