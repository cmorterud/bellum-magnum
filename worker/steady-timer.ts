// A clock that keeps its rate however long each beat's work takes.
//
// workerd starts an interval's next wait when the work of this one is done: at
// 60 a second and 5 ms of work it fires 47 times, so a full battle sent its
// players 44 snapshots a second and now and then two steps at once (measured
// 2026-12-28). Here the next beat is set before the work, at the moment it is
// due by the clock.
export type SteadyTimer = { stop(): void };

export function steadyTimer(ms: number, beat: () => void): SteadyTimer {
  let due = Date.now() + ms,
    handle: ReturnType<typeof setTimeout>;
  const next = () => {
    const now = Date.now();
    // Beats missed altogether are let go: the room steps several times to catch up.
    due = Math.max(due + ms, now);
    handle = setTimeout(next, due - now);
    beat();
  };
  handle = setTimeout(next, ms);
  return { stop: () => clearTimeout(handle) };
}
