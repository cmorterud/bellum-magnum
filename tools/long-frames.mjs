// What held up the longest frames of a traced battle: the code that ran in each
// (the heaviest path down the page's sampling profile), garbage collection, and
// what Chrome's GPU process did meanwhile. The game's own timings say in which
// part of a frame the time went, not why: a wait for the graphics process, a
// collection and slow code all look the same there.

const r1 = (n) => Math.round(n * 10) / 10;
const isCollection = /^(MinorGC|MajorGC|V8\.GC_(MARK_COMPACTOR|SCAVENGER)|V8\.GC(Finalize|Scavenger|Compactor|IncrementalMarking).*)$/;

/** The `most` longest animation frames of at least `least` ms in a trace's events. */
export function longFrames(events, least = 60, most = 8) {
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
  if (page === undefined) return [];
  const start = Math.min(...fires.filter((e) => e.pid === page).map((e) => e.ts)),
    long = fires
      .filter((e) => e.pid === page && e.dur >= least * 1000)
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
