// What held up the longest frames of a traced battle: the code that ran in each
// (the heaviest path down the page's sampling profile), garbage collection, and
// what Chrome's GPU process did meanwhile. The game's own timings say in which
// part of a frame the time went, not why: a wait for the graphics process, a
// collection and slow code all look the same there.

const r1 = (n) => Math.round(n * 10) / 10;
const isCollection = /^(MinorGC|MajorGC|V8\.GC_(MARK_COMPACTOR|SCAVENGER)|V8\.GC(Finalize|Scavenger|Compactor|IncrementalMarking).*)$/;

/** Who is who in a trace, and the animation frames of the page that had the most. */
function pageFrames(events) {
  const names = new Map(),
    procs = new Map();
  for (const e of events)
    if (e.ph === "M") {
      if (e.name === "thread_name") names.set(`${e.pid}:${e.tid}`, e.args.name);
      if (e.name === "process_name") procs.set(e.pid, e.args.name);
    }
  const thread = (e) => names.get(`${e.pid}:${e.tid}`),
    fires = events.filter((e) => e.ph === "X" && e.name === "FireAnimationFrame" && thread(e) === "CrRendererMain"),
    count = new Map();
  for (const e of fires) count.set(e.pid, (count.get(e.pid) ?? 0) + 1);
  const page = [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
  return { thread, procs, page, frames: fires.filter((e) => e.pid === page).sort((a, b) => a.ts - b.ts) };
}

/** The `most` longest waits of at least `least` ms from the end of one animation frame to the next, and
 * what every busy thread of Chrome did in them: no code of the game's own frame ran there. */
export function longWaits(events, least = 60, most = 6) {
  const { thread, procs, page, frames } = pageFrames(events),
    samples = samplesOf(events, page, thread),
    waits = frames
      .slice(1)
      .map((next, i) => ({ from: frames[i].ts + frames[i].dur, to: next.ts }))
      .filter(({ from, to }) => to - from >= least * 1000)
      .sort((a, b) => b.to - b.from - (a.to - a.from))
      .slice(0, most);
  return waits.map(({ from, to }) => {
    const threads = new Map(),
      busy = new Map();
    for (const e of events) {
      if (e.ph !== "X" || !e.dur || e.ts >= to || e.ts + e.dur <= from) continue;
      const who = `${procs.get(e.pid) ?? e.pid} ${thread(e) ?? e.tid}`,
        did = threads.get(who) ?? new Map();
      threads.set(who, did);
      const us = Math.min(to, e.ts + e.dur) - Math.max(from, e.ts);
      did.set(e.name, Math.max(did.get(e.name) ?? 0, us));
      // Many short tasks in a row hold a thread as well as one long one does.
      if (e.name === "RunTask") busy.set(who, (busy.get(who) ?? 0) + us);
    }
    return {
      atSecond: r1((from - frames[0].ts) / 1e6),
      ms: r1((to - from) / 1000),
      // Each with its longest single pieces of work, the busiest thread first.
      threads: [...threads]
        .map(([who, did]) => {
          const longest = [...did].sort((a, b) => b[1] - a[1]).slice(0, 6);
          return { who, longest, busy: Math.max(busy.get(who) ?? 0, longest[0][1]) };
        })
        .filter(({ busy }) => busy >= (to - from) / 5)
        .sort((a, b) => b.busy - a.busy)
        .slice(0, 6)
        .map(
          ({ who, longest, busy }) =>
            `${who} busy ${r1(busy / 1000)}: ${longest.map(([name, us]) => `${name} ${r1(us / 1000)}`).join(", ")}`,
        ),
      path: heaviestPath(samples, from, to),
    };
  });
}

/** The `most` longest animation frames of at least `least` ms in a trace's events. */
export function longFrames(events, least = 60, most = 8) {
  const { thread, procs, page, frames } = pageFrames(events);
  if (page === undefined) return [];
  const start = frames[0].ts,
    long = frames
      .filter((e) => e.dur >= least * 1000)
      .sort((a, b) => b.dur - a.dur)
      .slice(0, most),
    samples = samplesOf(events, page, thread);
  return long.map((frame) => {
    const end = frame.ts + frame.dur,
      within = (e) => e.ph === "X" && e.dur && e.ts < end && e.ts + e.dur > frame.ts,
      share = (e) => Math.min(end, e.ts + e.dur) - Math.max(frame.ts, e.ts);
    const collections = events.filter((e) => within(e) && e.pid === page && thread(e) === "CrRendererMain" && isCollection.test(e.name)),
      gpu = new Map();
    for (const e of events) {
      if (!within(e) || !/GPU/.test(procs.get(e.pid) ?? "") || thread(e) !== "CrGpuMain") continue;
      gpu.set(e.name, Math.max(gpu.get(e.name) ?? 0, share(e)));
    }
    return {
      atSecond: r1((frame.ts - start) / 1e6),
      ms: r1(frame.dur / 1000),
      // Nested events of one collection count once: the longest stands for them.
      collectionMs: r1(Math.max(0, ...collections.map(share)) / 1000),
      path: heaviestPath(samples, frame.ts, end),
      gpu: [...gpu]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([name, us]) => `${name} ${r1(us / 1000)}`),
    };
  });
}

/** What the page did more of in the frames that came late than in the others, from `after` seconds on. A frame is
 * late when the next one starts one and a half refreshes after it. Many a late frame has no single cause: this says
 * which code is worth making quicker, and how many were late with little of the page's own work in them. */
export function lateFrames(events, { after = 10, refresh = 1000 / 60, most = 70 } = {}) {
  const { thread, page, frames } = pageFrames(events);
  if (page === undefined) return undefined;
  const { nodes, times } = samplesOf(events, page, thread),
    spans = [];
  for (let i = 0; i + 1 < frames.length; i++)
    if (frames[i].ts - frames[0].ts >= after * 1e6)
      spans.push({ from: frames[i].ts, to: frames[i + 1].ts, late: frames[i + 1].ts - frames[i].ts >= refresh * 1500, busy: 0 });
  const sums = { late: new Map(), other: new Map() };
  let i = 0;
  for (const span of spans) {
    while (i > 0 && times[i]?.[0] > span.from) i--;
    while (i + 1 < times.length && times[i + 1][0] <= span.from) i++;
    for (; i < times.length && times[i][0] < span.to; i++) {
      const ms = (Math.min(span.to, times[i + 1]?.[0] ?? times[i][0]) - Math.max(span.from, times[i][0])) / 1000;
      if (ms <= 0) continue;
      const calls = new Set();
      for (let n = nodes.get(times[i][1]); n; n = nodes.get(n.parent))
        calls.add(`${n.callFrame.functionName || "(anonymous)"}${n.callFrame.url ? `:${n.callFrame.lineNumber + 1}` : ""}`);
      if (calls.has("(idle)")) continue;
      span.busy += ms;
      const sum = span.late ? sums.late : sums.other;
      for (const name of calls) if (!name.startsWith("(root)")) sum.set(name, (sum.get(name) ?? 0) + ms);
    }
  }
  const late = spans.filter((s) => s.late),
    other = spans.filter((s) => !s.late),
    mean = (list) => r1(list.reduce((sum, s) => sum + s.busy, 0) / Math.max(1, list.length));
  if (!late.length || !other.length) return undefined;
  return {
    frames: spans.length,
    late: late.length,
    // Late, though the page itself had time left: Chrome's other threads or the graphics chip were.
    idle: late.filter((s) => s.busy < refresh * 0.8).length,
    busyMs: mean(late),
    otherBusyMs: mean(other),
    more: [...sums.late]
      .map(([name, ms]) => [name, ms / late.length, (sums.other.get(name) ?? 0) / other.length])
      .sort((a, b) => b[1] - b[2] - (a[1] - a[2]))
      .slice(0, most)
      .map(([name, ms, ordinary]) => `${name} ${r1(ms)} (${r1(ordinary)})`),
  };
}

function samplesOf(events, page, thread) {
  const profile = events.find((e) => e.name === "Profile" && e.pid === page && thread(e) === "CrRendererMain"),
    nodes = new Map(),
    times = [];
  if (!profile) return { nodes, times };
  let t = profile.args?.data?.startTime ?? 0;
  for (const e of events) {
    if (e.name !== "ProfileChunk" || e.id !== profile.id || e.pid !== page) continue;
    const { cpuProfile = {}, timeDeltas = [] } = e.args.data;
    for (const n of cpuProfile.nodes ?? []) nodes.set(n.id, n);
    (cpuProfile.samples ?? []).forEach((id, i) => {
      t += timeDeltas[i] ?? 0;
      times.push([t, id]);
    });
  }
  return { nodes, times };
}

// From the frame's callback down, always into the call that took the most, while that is a good part of its caller.
function heaviestPath({ nodes, times }, from, to) {
  const root = { ms: 0, calls: new Map() };
  for (let i = 0; i < times.length; i++) {
    const [ts, id] = times[i],
      ms = (Math.min(to, times[i + 1]?.[0] ?? ts) - Math.max(from, ts)) / 1000;
    if (ms <= 0) continue;
    const stack = [];
    for (let n = nodes.get(id); n; n = nodes.get(n.parent)) if (n.callFrame.functionName !== "(root)") stack.unshift(n.callFrame);
    let at = root;
    at.ms += ms;
    for (const call of stack) {
      const name = `${call.functionName || "(anonymous)"}${call.url ? `:${call.lineNumber + 1}` : ""}`;
      let next = at.calls.get(name);
      if (!next) at.calls.set(name, (next = { ms: 0, calls: new Map() }));
      next.ms += ms;
      at = next;
    }
  }
  const path = [];
  for (let at = root; ; ) {
    const [name, next] = [...at.calls].sort((a, b) => b[1].ms - a[1].ms)[0] ?? [];
    if (!next || next.ms < at.ms * 0.4) return path;
    path.push(`${name} ${r1(next.ms)}`);
    at = next;
  }
}
