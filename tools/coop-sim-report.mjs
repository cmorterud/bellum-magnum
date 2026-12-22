// Tables for the simulated co-op matches (tools/coop-sim.mjs): tonight's
// results, and the trend over earlier nights kept in a history file that the
// nightly workflow carries from run to run (.github/workflows/coop-sim.yml).
//   node tools/coop-sim-report.mjs <results dir> [--history history.jsonl] [--sha abc] [--date 2026-12-09]
// Appends tonight's rows to --history (when given) and prints the summary.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const kb = (bytes) => (bytes / 1024).toFixed(1);
const pct = (x) => `${(x * 100).toFixed(0)}%`;

/** One history row per map and night: the numbers worth following. */
export function historyRow(result, { date, sha }) {
  const s = result.server,
    pages = result.pages ?? [];
  const most = (pick) => Math.max(0, ...pages.map(pick));
  return {
    date,
    sha,
    map: result.map,
    seconds: result.seconds,
    teamSize: result.teamSize,
    players: result.players,
    tickMean: s.tickMs.mean,
    tickP95: s.tickMs.p95,
    tickP99: s.tickMs.p99,
    tickMax: s.tickMs.max,
    overBudget: s.tickMs.count ? Number((s.ticksOverBudget / s.tickMs.count).toFixed(4)) : 0,
    load: s.load,
    publishP95: s.publishMs.p95,
    snapshotKB: Number(kb(s.snapshotBytes.mean)),
    deflatedKB: Number(kb(s.deflatedBytes.mean)),
    applyP95: most((p) => p.applyMs.p95),
    receiveP95: most((p) => p.receiveMs.p95),
    frameP95: most((p) => p.frameMs.p95),
    latencyP50: pages.map((p) => p.latencyMs.p50),
    folded: pages.reduce((n, p) => n + p.inputsFolded, 0),
    resyncs: pages.reduce((n, p) => n + p.resyncs, 0),
    ...(pages[0]?.motion
      ? {
          pullsPerMinute: pages.map((p) => p.motion.pulledBack.perMinute),
          predictionMisses: pages.reduce((n, p) => n + p.motion.predictionMisses, 0),
          freezesPerMinute: pages.map((p) => p.motion.playout.freezesPerMinute),
          freezeP95: most((p) => p.motion.playout.freezeMs.p95),
        }
      : {}),
  };
}

export function summaryTable(results) {
  if (!results.length) return "No simulated matches finished.\n";
  const lines = [
    "| Map | Side size | Played | Room tick mean / p95 / p99 / max (ms) | Steps over budget | Room load | Publish p95 | Snapshot (deflated) | Page apply p95 | Page frame p95 | Input to confirm, p50 per player |",
    "|---|---|---|---|---|---|---|---|---|---|---|",
  ];
  for (const r of results) {
    const s = r.server,
      t = s.tickMs,
      most = (pick) => Math.max(0, ...r.pages.map(pick)).toFixed(2);
    lines.push(
      `| ${r.map} | ${r.teamSize} | ${Math.round(r.seconds)} s${r.phase === "ended" ? "" : " (cut)"} | ` +
        `${t.mean} / ${t.p95} / ${t.p99} / ${Math.round(t.max)} | ${s.ticksOverBudget} (${pct(s.ticksOverBudget / Math.max(1, t.count))}) | ` +
        `${pct(s.load)} | ${s.publishMs.p95} ms | ${kb(s.snapshotBytes.mean)} KB (${kb(s.deflatedBytes.mean)}) | ` +
        `${most((p) => p.applyMs.p95)} ms | ${most((p) => p.frameMs.p95)} ms | ` +
        `${r.pages.map((p) => `${p.latencyMs.p50} ms @ ${p.rttMs}`).join(", ")} |`,
    );
  }
  const felt = results.filter((r) => r.pages[0]?.motion);
  if (felt.length) {
    lines.push(
      "",
      "What the players felt (per player, by round trip): own soldier pulled back 5 cm or more (per minute, largest), " +
        "walks the server disagreed with, and the world on screen standing still waiting for a late snapshot (per minute, p95 length):",
      "",
      "| Map | Pulled back / min (max cm) | Prediction misses | Hand-overs | World stood still / min (p95 ms) |",
      "|---|---|---|---|---|",
    );
    for (const r of felt) {
      const m = r.pages.map((p) => ({ rtt: p.rttMs, ...p.motion }));
      lines.push(
        `| ${r.map} | ${m.map((p) => `${p.pulledBack.perMinute} (${p.pulledBack.cm.max}) @ ${p.rtt}`).join(", ")} | ` +
          `${m.map((p) => p.predictionMisses).join(" / ")} | ${m.map((p) => Object.values(p.handovers).reduce((a, b) => a + b, 0)).join(" / ")} | ` +
          `${m.map((p) => `${p.playout.freezesPerMinute} (${p.playout.freezeMs.p95})`).join(", ")} |`,
      );
    }
  }
  lines.push("", "Where the room's time went (top stages, share of all tick CPU):", "");
  for (const r of results)
    lines.push(
      `- **${r.map}**: ${
        r.server.stages
          .slice(0, 5)
          .map((st) => `${st.name} ${pct(st.share)} (max ${st.maxMs} ms)`)
          .join(", ") || "no stages recorded"
      }`,
    );
  const slow = results.flatMap((r) => (r.server.slowTickPhases ?? []).slice(0, 2).map((f) => ({ map: r.map, ...f })));
  if (slow.length) {
    lines.push("", "Slowest ticks:", "");
    for (const f of slow)
      lines.push(
        `- ${f.map} tick ${f.tick}: ${f.ms} ms (${Object.entries(f.phases)
          .map(([k, v]) => `${k} ${v}`)
          .join(", ")})`,
      );
  }
  return lines.join("\n") + "\n";
}

const median = (values) => {
  const v = [...values].sort((a, b) => a - b);
  return v.length ? v[(v.length - 1) >> 1] : undefined;
};

/**
 * Per map: tonight against the median of up to seven earlier nights, then
 * the last nights' room tick p95 as a sparkline of numbers. A shared runner
 * is noisy (10-20% night to night), so only a move past 25% is flagged.
 */
export function trendTable(history, nights = 14) {
  const maps = [...new Set(history.map((row) => row.map))];
  if (!maps.length) return "";
  const lines = [
    "| Map | Tick p95 tonight | vs 7-night median | Tick mean | Over budget | Snapshot KB | Page apply p95 | Last nights, tick p95 (oldest first) |",
    "|---|---|---|---|---|---|---|---|",
  ];
  for (const map of maps) {
    const rows = history.filter((row) => row.map === map);
    const now = rows[rows.length - 1],
      earlier = rows.slice(-8, -1);
    const base = median(earlier.map((row) => row.tickP95));
    let change = "first night";
    if (base) {
      const ratio = now.tickP95 / base - 1;
      change = `${ratio >= 0 ? "+" : ""}${(ratio * 100).toFixed(0)}%${ratio > 0.25 ? " ⚠️ slower" : ratio < -0.25 ? " faster" : ""}`;
    }
    lines.push(
      `| ${map} | ${now.tickP95} ms | ${change} | ${now.tickMean} ms | ${pct(now.overBudget)} | ${now.snapshotKB} | ${now.applyP95} ms | ` +
        `${rows
          .slice(-nights)
          .map((row) => row.tickP95)
          .join(" · ")} |`,
    );
  }
  return lines.join("\n") + "\n";
}

export const readHistory = (file) =>
  existsSync(file)
    ? readFileSync(file, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line))
    : [];

// Keeps a year of nights per map, so the file stays small however long it runs.
export function appendHistory(history, rows, keep = 366) {
  const all = [...history, ...rows];
  const maps = new Map();
  for (const row of all) maps.set(row.map, [...(maps.get(row.map) ?? []), row]);
  const kept = new Set([...maps.values()].flatMap((list) => list.slice(-keep)));
  return all.filter((row) => kept.has(row));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const flag = (name) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const dir = argv.find((a, i) => !a.startsWith("--") && !argv[i - 1]?.startsWith("--")) ?? "playtest-artifacts/coop-sim";
  const results = readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")))
    .filter((r) => r.server && r.pages);
  const date = flag("date") ?? new Date().toISOString().slice(0, 10),
    sha = flag("sha") ?? "";
  let text = `### Simulated online co-op (CPU only)\n\n${summaryTable(results)}`;
  const file = flag("history");
  if (file) {
    const history = appendHistory(
      readHistory(file),
      results.map((r) => historyRow(r, { date, sha })),
    );
    writeFileSync(file, history.map((row) => JSON.stringify(row)).join("\n") + "\n");
    text += `\n### Trend\n\n${trendTable(history)}`;
  }
  text +=
    "\nNode on a shared GitHub runner: one core, no GPU, no drawing. Room numbers include the stand-in players' share of the work; " +
    "latency includes the room's own tick time on this machine plus each player's simulated round trip (after the @).\n";
  writeFileSync(join(dir, "summary.md"), text);
  console.log(text);
}
