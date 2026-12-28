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
// whatever else wakes the room (a player's input, 60 a second) calls wake(),
// which takes an overdue timer away, reads the true time and beats at once.
export type SteadyTimer = {
  stop(): void;
  /** Something other than the timer woke the room: beats now if the timer is overdue. */
  wake(): void;
};

export function steadyTimer(ms: number, beat: () => void): SteadyTimer {
  let due = Date.now() + ms,
    // When the waiting timer goes off: the furthest its clock will show until then.
    deadline = 0,
    handle: ReturnType<typeof setTimeout>,
    stopped = false,
    beating = false;
  const wait = (now: number) => {
    // workerd drops the fraction of a wait. A beat a fraction early finds its
    // step not due, does nothing, and the next one does two: a snapshot in six
    // was never sent.
    const whole = Math.max(0, Math.ceil(due - now - 1e-6));
    deadline = now + whole;
    handle = setTimeout(next, whole);
  };
  const next = () => {
    const now = Date.now();
    // Beats missed altogether are let go: the room steps several times to catch up.
    due += ms * Math.max(1, Math.floor((now - due) / ms) + 1);
    wait(now);
    beating = true;
    try {
      beat();
    } finally {
      beating = false;
    }
  };
  wait(Date.now());
  return {
    stop: () => {
      stopped = true;
      clearTimeout(handle);
    },
    wake: () => {
      if (stopped || beating || Date.now() < deadline) return;
      clearTimeout(handle);
      next();
    },
  };
}
