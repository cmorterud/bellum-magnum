// What a battle can begin without: made once the start button is up, and through its first seconds.
import { runSliced, WorkCancelled, type Work } from "../engine/sliced-work";

export const afterwardsRules = {
  /** Milliseconds of each frame of the battle, while anything is left. */
  frameMs: 3,
  /** Or this much of a frame that took longer, so that a slow machine gets through it too. */
  share: 0.1,
};

/**
 * Jobs left for later, in the order they were set. A job set under a name that
 * is waiting takes its place. Whoever needs one at once can `finish` it.
 */
export class Afterwards {
  private jobs = new Map<string, Work>();
  get size() {
    return this.jobs.size;
  }
  set(name: string, job: Work) {
    this.jobs.set(name, job);
  }
  drop(name: string) {
    this.jobs.delete(name);
  }
  clear() {
    this.jobs.clear();
  }
  /** Does one job now, whole. */
  finish(name: string) {
    const job = this.jobs.get(name);
    if (!job) return;
    this.jobs.delete(name);
    while (!job.next().done);
  }
  /** One step of the job that has waited longest. False when nothing is left. */
  step() {
    const [first] = this.jobs;
    if (!first) return false;
    const [name, job] = first;
    // A job that was set anew while it ran keeps its place.
    if (job.next().done && this.jobs.get(name) === job) this.jobs.delete(name);
    return this.jobs.size > 0;
  }
  /** Its part of a battle's frame, the last of which took `lastMs`. */
  run(lastMs: number, now = () => performance.now()) {
    if (!this.jobs.size) return;
    const until = now() + Math.max(afterwardsRules.frameMs, lastMs * afterwardsRules.share);
    while (this.step() && now() < until);
  }
  /** Works through all of it with the page free in between, while `waiting`. */
  async runWhile(waiting: () => boolean, budgetMs?: number) {
    const step = this.step.bind(this);
    const all = function* (): Work {
      while (step()) yield;
    };
    await runSliced(all(), { budgetMs, cancelled: () => !waiting() }).catch((error) => {
      if (!(error instanceof WorkCancelled)) throw error;
    });
  }
}
