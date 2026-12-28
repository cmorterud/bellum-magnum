// A clock that keeps its rate however long each beat's work takes, and finds
// out when it is late.
//
// workerd starts an interval's next wait when the work of this one is done: at
// 60 a second and 5 ms of work it fires 47 times, so a full battle sent its
// players 44 snapshots a second and now and then two steps at once (measured
// 2026-12-28). Here the next beat is set before the work, at the moment it is
// due by the clock.
//
// On Cloudflare that clock never shows a beat to be late: while a timer is
// waiting or running, Date.now() stops at the moment it was due (workerd's
// IoContext::now). A room half a second behind read the time it had meant to
// have, stepped once a beat as if nothing were wrong, and reported 60 steps a
// second while its players saw "Your connection is uneven" nine tenths of the
// time (Cody's Gallipoli recording, 2026-12-28). Local workerd shows the real
// time, so no local test saw it. With no timer waiting the clock is right, so
// whatever else wakes the room (a player's input, 60 a second) calls wake().
// Once a beat it takes the timer away, whether or not that looks overdue, reads
// the true time, and beats at once or sets the timer again from there. Asking
// only when the timer looked overdue found Mons late once or twice a minute,
// while its players saw it trail by a second (live, 2026-12-28).
export type SteadyTimer = {
  stop(): void;
  /** Something other than the timer woke the room: beats now if the true time says one is due. */
  wake(): void;
};

/** looked: how much time the waiting timer had hidden, each time wake() took it away to see. */
export function steadyTimer(
  ms: number,
  beat: () => void,
  looked?: (hiddenMs: number) => void,
  // The time the beats keep to, where that isn't the room's own (worker/player-clock.ts).
  clock = () => Date.now(),
): SteadyTimer {
  let due = clock() + ms,
    handle: ReturnType<typeof setTimeout>,
    stopped = false,
    // One look a beat: 32 players' inputs would otherwise set the timer 1,900 times a second.
    seen = false,
    beating = false;
  const wait = (now: number) => {
    // workerd drops the fraction of a wait. A beat a fraction early finds its
    // step not due, does nothing, and the next one does two: a snapshot in six
    // was never sent.
    handle = setTimeout(next, Math.max(0, Math.ceil(due - now - 1e-6)));
  };
  const next = () => {
    const now = clock();
    // Beats missed altogether are let go: the room steps several times to catch up.
    due += ms * Math.max(1, Math.floor((now - due) / ms) + 1);
    wait(now);
    seen = false;
    beating = true;
    try {
      beat();
    } finally {
      beating = false;
    }
  };
  wait(clock());
  return {
    stop: () => {
      stopped = true;
      clearTimeout(handle);
    },
    wake: () => {
      if (stopped || beating || seen) return;
      seen = true;
      const shown = clock();
      clearTimeout(handle);
      const now = clock();
      looked?.(now - shown);
      if (now >= due) next();
      else wait(now);
    },
  };
}
