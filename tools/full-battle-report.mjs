// What tools/full-battle.mjs says about its battles, and what counts as a fault.

/** The room is behind when a second holds fewer ticks than this of its 30, for more than a moment. */
export const slowTicks = 27;
/** Cloudflare stops a Worker at 128 MB. */
export const heapLimitMB = 128;

const at = (values, q) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] : 0;
};

export function summarize({ battles, problems, players, wanted, count }) {
  const found = [...problems];
  const rows = battles.map((b) => {
    const slow = b.windows.filter((t) => t < slowTicks).length;
    const row = {
      round: b.round,
      map: b.map,
      seconds: b.seconds,
      players: b.players,
      finished: b.finished,
      ticks: { p50: at(b.windows, 0.5), p5: at(b.windows, 0.05), slowSeconds: slow },
      snapshots: { p50: at(b.snapshotsPerSecond, 0.5), p5: at(b.snapshotsPerSecond, 0.05) },
      sent: { p50: at(b.sent, 0.5), p5: at(b.sent, 0.05) },
      heapMB: Math.max(0, ...b.heapMB),
      events: b.events,
      totals: b.server?.totals,
    };
    if (b.windows.length && slow > b.windows.length * 0.05)
      found.push(`battle ${b.round}: the server's clock ran slow in ${slow} of ${b.windows.length} seconds`);
    if (row.heapMB > heapLimitMB)
      found.push(`battle ${b.round}: the server used ${row.heapMB} MB, more than the ${heapLimitMB} Cloudflare allows`);
    for (const [error, times] of Object.entries(b.server?.totals?.errors ?? {})) found.push(`server error, ${times} times: ${error}`);
    return row;
  });
  const over = battles.filter((b) => b.seconds).length;
  if (over < wanted) found.push(`${over} of ${wanted} battles were played to the end`);
  return { count, wanted, over, battles: rows, problems: [...new Set(found)], players };
}

export function battleSummary({ count, wanted, over, battles, problems, players }) {
  const sum = (of) => players.reduce((a, p) => a + of(p), 0);
  return [
    `## Full public battle: ${count} players, ${over} of ${wanted} battles played, ${problems.length ? `${problems.length} faults` : "no faults"}`,
    "",
    "| Battle | Seconds | Players, most and at the end | Ticks a second, median and worst 5% | Snapshots a second sent, median and worst 5% | And arrived | Server memory, MB |",
    "|---|---|---|---|---|---|---|",
    ...battles.map(
      (b) =>
        `| ${b.map} | ${b.seconds ?? "not over"} | ${b.players} / ${b.finished ?? "-"} | ${b.ticks.p50} / ${b.ticks.p5} | ${b.sent.p50} / ${b.sent.p5} | ${b.snapshots.p50} / ${b.snapshots.p5} | ${b.heapMB} |`,
    ),
    "",
    `What happened: ${battles
      .map(
        (b) =>
          `${b.map}: ${
            Object.entries(b.events)
              .map(([what, n]) => `${n} ${what}`)
              .join(", ") || "nobody came or went"
          }`,
      )
      .join("; ")}.`,
    `Waits over a second for a snapshot, all players together: ${sum((p) => p.gaps.over1000)}; the longest ${Math.max(0, ...players.map((p) => p.gaps.worstMs))} ms.`,
    ...(problems.length ? ["", "Faults:", "", ...problems.map((p) => `- ${p}`)] : []),
    "",
  ].join("\n");
}
