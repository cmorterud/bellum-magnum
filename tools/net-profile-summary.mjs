// Reads co-op match profiles (src/coop/net-profile.ts) and writes the report
// for `npm run profile:net` (tools/net-profile.mjs). Pure functions, so
// tools/net-profile-summary.test.mjs can check them without a browser.

export const format = "sector-control-coop-profile";
const r1 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);
const pct = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1))] : null);
export function spread(values) {
  const v = values.filter((x) => Number.isFinite(x) && x >= 0).sort((a, b) => a - b);
  if (!v.length) return null;
  return {
    mean: r1(v.reduce((a, b) => a + b, 0) / v.length),
    p50: r1(pct(v, 0.5)),
    p95: r1(pct(v, 0.95)),
    p99: r1(pct(v, 0.99)),
    max: r1(v.at(-1)),
  };
}
const column = (table, name) => {
  const i = table?.columns?.indexOf(name) ?? -1;
  return i < 0 ? [] : table.rows.map((row) => row[i]);
};
const sum = (values) => values.reduce((a, b) => a + b, 0);

// 30 ticks a second; snapshots every half tick since late December 2026 (every
// tick, or every 2, before, and every 2 while a player's link backs up). A profile's own
// commonest step between snapshots says which it recorded.
const tickMs = 1000 / 30;
const stallMs = 250;

export function summarizeProfile(file) {
  if (file?.format !== format) throw Error("Not a Bellum Magnum co-op profile");
  const seconds = Math.max(file.seconds, 1);
  // Frames before the first tick are the match being built.
  const frameRows = file.frames ? file.frames.rows.filter((row) => row[file.frames.columns.indexOf("tick")] > 0) : [];
  const frameTable = file.frames ? { columns: file.frames.columns, rows: frameRows } : undefined;
  const intervals = column(frameTable, "intervalMs");
  const frameSpan = frameRows.length ? frameRows.at(-1)[0] - frameRows[0][0] + (intervals[0] ?? 0) : 0;
  const frames = frameRows.length
    ? {
        frames: frameRows.length,
        fps: r1(frameRows.length / (frameSpan / 1000)),
        frameMs: spread(intervals),
        over33ms: r1((100 * intervals.filter((x) => x > 1000 / 30).length) / intervals.length),
        over100ms: intervals.filter((x) => x > 100).length,
        gpuMs: spread(column(frameTable, "gpuMs").filter((x) => x >= 0)),
      }
    : null;
  const stages = Object.fromEntries(
    Object.entries(file.perf?.stages ?? {}).map(([k, v]) => [k, { mean: r1(v.averageMs), p95: r1(v.p95Ms), max: r1(v.maxMs) }]),
  );

  const arrivals = file.arrivals,
    ticks = column(arrivals, "tick"),
    gaps = column(arrivals, "gapMs").slice(1);
  const bytes = column(arrivals, "bytes");
  let skipped = 0;
  const steps = new Map();
  for (let i = 1; i < ticks.length; i++) steps.set(ticks[i] - ticks[i - 1], (steps.get(ticks[i] - ticks[i - 1]) ?? 0) + 1);
  const snapshotTicks = [...steps].filter(([step]) => step > 0).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 1;
  for (let i = 1; i < ticks.length; i++) {
    const step = ticks[i] - ticks[i - 1];
    if (step > snapshotTicks && step < 300) skipped += step / snapshotTicks - 1;
  }
  const stalls = gaps
    .map((ms, i) => ({ ms, at: arrivals.rows[i + 1][0] }))
    .filter((g) => g.ms > stallMs)
    .sort((a, b) => b.ms - a.ms);
  const latency = column(arrivals, "latencyMs").filter((x) => x >= 0);
  const network = {
    snapshots: ticks.length,
    perSecond: r1(ticks.length / seconds),
    expectedPerSecond: r1(1000 / (snapshotTicks * tickMs)),
    skipped: Math.round(skipped),
    bytes: spread(bytes),
    kbInPerSecond: r1(sum(bytes) / 1024 / seconds),
    gapMs: spread(gaps),
    stalls: stalls.length,
    worstStalls: stalls.slice(0, 5).map((s) => ({ ms: r1(s.ms), atSecond: r1(s.at / 1000) })),
    jitterMs: spread(column(arrivals, "jitterMs")),
    playoutDelayMs: spread(column(arrivals, "delayMs")),
    latencyMs: spread(latency),
    queuedMax: Math.max(0, ...column(arrivals, "queued")),
    parseMs: spread(column(arrivals, "parseMs")),
    applyMs: spread(column(file.shown, "applyMs")),
    arrivalToScreenMs: spread(column(file.shown, "waitedMs")),
  };
  const sent = column(file.inputs, "sent"),
    heldBack = column(file.inputs, "heldBack");
  const inputs = {
    perSecond: r1(sum(sent) / seconds),
    kbOutPerSecond: r1(sum(column(file.inputs, "bytes")) / 1024 / seconds),
    heldBack: sum(heldBack),
    bufferedMaxBytes: Math.max(0, ...column(file.inputs, "bufferedMax")),
  };
  const server = file.server?.length ? summarizeServer(file.server, file.seat) : null;
  const result = {
    role: file.role,
    seat: file.seat,
    map: file.setup?.map,
    teamSize: file.teamSize,
    build: file.build,
    protocol: file.protocol,
    startedAt: file.startedAt,
    seconds: file.seconds,
    quality: file.quality,
    browser: browserName(file.machine?.userAgent),
    gpu: file.machine?.webgl?.renderer,
    connection: file.machine?.connection,
    frames,
    cpuStages: stages,
    network,
    inputs,
    server,
    marks: file.marks ?? [],
    timeline: timeline(file),
  };
  result.findings = findings(result);
  return result;
}

function summarizeServer(rows, seat) {
  const per = (k, f = (x) => x) => rows.map((r) => f(r[k]));
  // The teammate is the host, or for the host the second player.
  const other = seat === 0 ? 1 : 0;
  const tps = rows.map((r) => (r.ticks * 1000) / Math.max(1, r.windowMs));
  return {
    samples: rows.length,
    ticksPerSecond: spread(tps),
    ticksPerSecondMin: r1(Math.min(...tps)),
    // Steps due a second: 60 from December 2026, 30 in older files, which don't say.
    dueTicks: rows[0].dueTicks ?? 30,
    behindMaxTicks: Math.max(...per("behindMax")),
    burstMax: Math.max(...per("burstMax")),
    timerGapMaxMs: Math.max(...per("timerGapMaxMs")),
    lateTimers: sum(per("lateTimers")),
    snapshotBytes: {
      mean: Math.round(sum(rows.map((r) => r.snapshotBytes.mean)) / rows.length),
      max: Math.max(...rows.map((r) => r.snapshotBytes.max)),
    },
    inputsPerSecond: { you: spread(per("inputs", (v) => v[seat])), teammate: spread(per("inputs", (v) => v[other])) },
    folded: { you: sum(per("folded", (v) => v[seat])), teammate: sum(per("folded", (v) => v[other])) },
    backlogMax: { you: Math.max(...per("backlogMax", (v) => v[seat])), teammate: Math.max(...per("backlogMax", (v) => v[other])) },
    bufferedMaxBytes: { you: Math.max(...per("bufferedMax", (v) => v[seat])), teammate: Math.max(...per("bufferedMax", (v) => v[other])) },
    soldiers: Math.max(...per("soldiers")),
  };
}

// Ten-second windows, so a bad patch can be lined up with the other player's file.
function timeline(file) {
  const windows = new Map(),
    at = (s) => windows.get(s) ?? windows.set(s, { frames: 0, slowFrames: 0, snapshots: 0, gapMax: 0, latency: [], kb: 0 }).get(s);
  const fc = file.frames?.columns ?? [],
    ti = fc.indexOf("tick"),
    ii = fc.indexOf("intervalMs");
  for (const row of file.frames?.rows ?? [])
    if (row[ti] > 0) {
      const w = at(Math.floor(row[0] / 10000));
      w.frames++;
      if (row[ii] > 1000 / 30) w.slowFrames++;
    }
  const ac = file.arrivals?.columns ?? [],
    gi = ac.indexOf("gapMs"),
    li = ac.indexOf("latencyMs"),
    bi = ac.indexOf("bytes");
  for (const row of file.arrivals?.rows ?? []) {
    const w = at(Math.floor(row[0] / 10000));
    w.snapshots++;
    w.gapMax = Math.max(w.gapMax, row[gi]);
    w.kb += row[bi] / 1024;
    if (row[li] >= 0) w.latency.push(row[li]);
  }
  // The last window is usually short.
  return [...windows]
    .sort((a, b) => a[0] - b[0])
    .filter(([s]) => (file.seconds ?? Infinity) - s * 10 >= 1)
    .map(([s, w]) => {
      const span = Math.max(1, Math.min(10, (file.seconds ?? Infinity) - s * 10));
      return {
        fromSecond: s * 10,
        fps: r1(w.frames / span),
        slowFrames: w.slowFrames,
        snapshotsPerSecond: r1(w.snapshots / span),
        gapMaxMs: r1(w.gapMax),
        latencyMs: spread(w.latency)?.p50 ?? null,
        kbPerSecond: r1(w.kb / span),
      };
    });
}

function browserName(ua = "") {
  const m = ua.match(/(Edg|Firefox|Chrome|Version)\/(\d+)/);
  const os = /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "";
  const name = !m ? "unknown browser" : m[1] === "Version" ? `Safari ${m[2]}` : m[1] === "Edg" ? `Edge ${m[2]}` : `${m[1]} ${m[2]}`;
  return os ? `${name} on ${os}` : name;
}

// Plain-language reading of what most likely made the match feel laggy.
export function findings(r) {
  const out = [],
    n = r.network,
    s = r.server,
    f = r.frames;
  if (s && s.ticksPerSecondMin != null && (s.ticksPerSecondMin < s.dueTicks * 0.9 || s.behindMaxTicks > 2))
    out.push(
      `The room fell behind: as few as ${s.ticksPerSecondMin} ticks in a second (${s.dueTicks} due), up to ${s.behindMaxTicks} ticks owed at once. The Worker is short of CPU.`,
    );
  if (n.perSecond != null && n.perSecond < n.expectedPerSecond * 0.9)
    out.push(
      `Snapshots arrived ${n.perSecond} a second, below the ${n.expectedPerSecond} sent${n.skipped ? ` (${n.skipped} never seen)` : ""}.`,
    );
  if (n.stalls)
    out.push(
      `${n.stalls} ${n.stalls === 1 ? "gap" : "gaps"} over ${stallMs} ms between snapshots; the longest ${n.worstStalls[0].ms} ms at ${n.worstStalls[0].atSecond} s.`,
    );
  if (n.jitterMs?.p95 > 60)
    out.push(
      `Uneven delivery: snapshot jitter p95 ${n.jitterMs.p95} ms, so the screen is drawn ${n.playoutDelayMs?.p95} ms behind at worst.`,
    );
  if (n.latencyMs?.p50 > 150) out.push(`Slow round trip: input to confirmation ${n.latencyMs.p50} ms median (p95 ${n.latencyMs.p95}).`);
  const perSnapshot = (n.parseMs?.mean ?? 0) + (n.applyMs?.mean ?? 0);
  if (perSnapshot > 4 || (n.applyMs?.p95 ?? 0) > 8)
    out.push(
      `Handling each snapshot costs ${r1(perSnapshot)} ms on the main thread (parse ${n.parseMs?.mean}, apply ${n.applyMs?.mean}, apply p95 ${n.applyMs?.p95}).`,
    );
  if (n.bytes?.mean > 30000) out.push(`Snapshots are large: ${Math.round(n.bytes.mean / 1024)} KB each, ${n.kbInPerSecond} KB/s down.`);
  if (r.inputs.heldBack) out.push(`${r.inputs.heldBack} inputs were held back because the upload was backed up.`);
  if (s && (s.folded.you > 30 || s.backlogMax.you > 4))
    out.push(`Your inputs bunched up at the room: ${s.folded.you} folded together, backlog up to ${s.backlogMax.you}.`);
  if (f && f.fps < 50 && !/drawing off/.test(r.quality ?? ""))
    out.push(`Frame rate ${f.fps} FPS (p95 ${f.frameMs?.p95} ms${f.gpuMs ? `, GPU p50 ${f.gpuMs.p50} ms` : ""}).`);
  const lost = r.marks.filter((m) => /connection lost|resync|tab hidden|lost focus/.test(m.label));
  if (lost.length)
    out.push(
      `Interruptions: ${lost
        .map((m) => `${m.label} at ${r1(m.t / 1000)} s`)
        .slice(0, 6)
        .join(", ")}.`,
    );
  if (!out.length) out.push("Nothing stands out: snapshots on time, the room kept up and frames were smooth.");
  return out;
}

const fmt = (v) => (v == null ? "–" : String(v));
const d = (x) => (x ? `${fmt(x.p50)} / ${fmt(x.p95)} / ${fmt(x.max)}` : "–");

export function markdown(results, before) {
  const L = ["# Bellum Magnum co-op match profile", ""];
  L.push(`| | ${results.map((r) => `${r.role} (seat ${r.seat + 1})`).join(" | ")} |`, `|---|${results.map(() => "---").join("|")}|`);
  const row = (label, f) =>
    L.push(
      `| ${label} | ${results
        .map((r) => {
          try {
            return fmt(f(r));
          } catch {
            return "–";
          }
        })
        .join(" | ")} |`,
    );
  row("Battlefield, a side", (r) => `${r.map} ${r.teamSize}`);
  row("Recorded", (r) => `${r.startedAt?.slice(0, 16).replace("T", " ")} UTC, ${r.seconds} s`);
  row("Build · protocol", (r) => `${r.build} · ${r.protocol}`);
  row("Browser · GPU", (r) => `${r.browser} · ${r.gpu ?? "?"}`);
  row("Network (browser estimate)", (r) => (r.connection ? `${r.connection.effectiveType ?? ""} ${r.connection.rttMs ?? "?"} ms` : null));
  // With drawing off (the CI profile) the frame loop still runs, without the GPU.
  row("FPS", (r) => (/drawing off/.test(r.quality ?? "") ? `${fmt(r.frames?.fps)} (drawing off)` : r.frames?.fps));
  row("Frame ms p50 / p95 / max", (r) => d(r.frames?.frameMs));
  row("Frames > 33 ms", (r) => (r.frames ? `${r.frames.over33ms}%` : null));
  row("GPU ms p50 / p95 / max", (r) => d(r.frames?.gpuMs));
  row(
    "Snapshots a second",
    (r) => `${r.network.perSecond} of ${r.network.expectedPerSecond}${r.network.skipped ? `, ${r.network.skipped} missing` : ""}`,
  );
  row("Snapshot gap ms p50 / p95 / max", (r) => d(r.network.gapMs));
  row(`Gaps > ${stallMs} ms`, (r) => r.network.stalls);
  row("Jitter ms p50 / p95 / max", (r) => d(r.network.jitterMs));
  row("Playout delay ms p50 / p95", (r) =>
    r.network.playoutDelayMs ? `${r.network.playoutDelayMs.p50} / ${r.network.playoutDelayMs.p95}` : null,
  );
  row("Input round trip ms p50 / p95 / max", (r) => d(r.network.latencyMs));
  row(
    "Snapshot KB mean / max · KB/s down",
    (r) => `${r1(r.network.bytes?.mean / 1024)} / ${r1(r.network.bytes?.max / 1024)} · ${r.network.kbInPerSecond}`,
  );
  row("Parse ms mean / p95 / max", (r) =>
    r.network.parseMs ? `${r.network.parseMs.mean} / ${r.network.parseMs.p95} / ${r.network.parseMs.max}` : null,
  );
  row("Apply ms mean / p95 / max", (r) =>
    r.network.applyMs ? `${r.network.applyMs.mean} / ${r.network.applyMs.p95} / ${r.network.applyMs.max}` : null,
  );
  row("Inputs a second · KB/s up · held back", (r) => `${r.inputs.perSecond} · ${r.inputs.kbOutPerSecond} · ${r.inputs.heldBack}`);
  row("Room ticks a second mean (min)", (r) =>
    r.server ? `${r.server.ticksPerSecond?.mean} (${r.server.ticksPerSecondMin})` : "no room stats",
  );
  row("Room ticks owed max · burst max", (r) => (r.server ? `${r.server.behindMaxTicks} · ${r.server.burstMax}` : null));
  row("Room timer gap max ms · late timers", (r) => (r.server ? `${r.server.timerGapMaxMs} · ${r.server.lateTimers}` : null));
  row("Room input backlog max (you / teammate)", (r) => (r.server ? `${r.server.backlogMax.you} / ${r.server.backlogMax.teammate}` : null));
  row("Room inputs folded (you / teammate)", (r) => (r.server ? `${r.server.folded.you} / ${r.server.folded.teammate}` : null));
  row("Room send buffer max KB (you / teammate)", (r) =>
    r.server ? `${r1(r.server.bufferedMaxBytes.you / 1024)} / ${r1(r.server.bufferedMaxBytes.teammate / 1024)}` : null,
  );
  if (before?.results?.length) {
    L.push(
      "",
      `## Compared with ${before.results[0].startedAt?.slice(0, 16).replace("T", " ") ?? "the earlier run"}`,
      "",
      "| Player | FPS | Snapshots/s | Gap p95 ms | Gaps > 250 ms | Jitter p95 ms | Round trip p50 ms | Apply mean ms | Room ticks/s min |",
      "|---|---|---|---|---|---|---|---|---|",
    );
    const ch = (x, y) => (x == null || y == null ? "–" : `${y} → ${x}`);
    for (const r of results) {
      const b = before.results.find((x) => x.role === r.role);
      if (!b) continue;
      L.push(
        `| ${r.role} | ${ch(r.frames?.fps, b.frames?.fps)} | ${ch(r.network.perSecond, b.network.perSecond)} | ${ch(r.network.gapMs?.p95, b.network.gapMs?.p95)} | ${ch(r.network.stalls, b.network.stalls)} | ${ch(r.network.jitterMs?.p95, b.network.jitterMs?.p95)} | ${ch(r.network.latencyMs?.p50, b.network.latencyMs?.p50)} | ${ch(r.network.applyMs?.mean, b.network.applyMs?.mean)} | ${ch(r.server?.ticksPerSecondMin, b.server?.ticksPerSecondMin)} |`,
      );
    }
  }
  for (const r of results) {
    L.push("", `## ${r.role} (seat ${r.seat + 1})`, "", ...r.findings.map((x) => `- ${x}`), "");
    if (Object.keys(r.cpuStages).length) {
      L.push(
        "Main thread per frame, ms (mean / p95 / max): " +
          Object.entries(r.cpuStages)
            .map(([k, v]) => `${k} ${v.mean} / ${v.p95} / ${v.max}`)
            .join("; ") +
          ".",
        "",
      );
    }
    if (r.network.worstStalls.length)
      L.push(`Longest snapshot gaps: ${r.network.worstStalls.map((s) => `${s.ms} ms at ${s.atSecond} s`).join(", ")}.`, "");
    if (r.marks.length)
      L.push(
        `Marks: ${r.marks
          .slice(0, 20)
          .map((m) => `${m.label} at ${r1(m.t / 1000)} s`)
          .join(", ")}.`,
        "",
      );
    L.push("| From s | FPS | Slow frames | Snapshots/s | Longest gap ms | Round trip ms | KB/s down |", "|---|---|---|---|---|---|---|");
    for (const w of r.timeline)
      L.push(
        `| ${w.fromSecond} | ${fmt(w.fps)} | ${w.slowFrames} | ${fmt(w.snapshotsPerSecond)} | ${fmt(w.gapMaxMs)} | ${fmt(w.latencyMs)} | ${fmt(w.kbPerSecond)} |`,
      );
  }
  L.push(
    "",
    'Notes: round trip is input sent to the room confirming it, so it runs a little above a plain ping. Playout delay is how far behind the newest snapshot the screen draws, to ride out jitter. Apply is the game handling a snapshot on the main thread. Room numbers come from the Worker once a second; its clock stands still while code runs, so a room short of CPU shows up as fewer ticks a second and ticks owed, not as tick times. "host" is the player who joined the room first and picked the battlefield; the Worker runs the battle for both players.',
  );
  return L.join("\n") + "\n";
}
