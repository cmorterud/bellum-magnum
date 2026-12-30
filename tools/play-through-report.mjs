// What tools/play-through.mjs makes of the battles it played.

/**
 * Megabytes a second battle in the same page may hold over the first before it counts as a leak.
 * The first battle fills caches the second starts with: Nimy and Spring Offensive held 60 to 70 MB
 * more at their second start, and Nimy then stayed level over four battles (2026-12-28). Buffers on
 * Spring Offensive's domination went 629, 737, 751, 755, 742 MB over five: 108 once, and level after.
 */
export const growthRules = { heap: 40, buffers: 130, vram: 130 };

/** Memory not given back between battles, by the same moment of each: its first tick. */
export function growth(rounds) {
  const starts = rounds.map((r) => r.start).filter(Boolean);
  if (starts.length < 2) return [];
  const [first, last] = [starts[0], starts.at(-1)];
  return Object.entries(growthRules).flatMap(([kind, most]) => {
    const grew = (last[kind] ?? 0) - (first[kind] ?? 0);
    // Each battle after the first may add no more than the rule: a cache filling once is not a leak.
    return grew > most * (starts.length - 1)
      ? [`${kind} memory grew from ${first[kind]} to ${last[kind]} MB over ${starts.length} battles`]
      : [];
  });
}

const megabytes = (m) => (m ? [m.heap, m.buffers, m.vram].map((v) => v ?? "?").join(" / ") : "");

export function summary(results) {
  const failed = results.filter((r) => r.problems.length);
  return [
    `## Played ${results.length} battles to the end: ${failed.length ? `${failed.length} with problems` : "all sound"}`,
    "",
    ...failed.flatMap((r) => [`- **${r.label}** (${r.browser})`, ...r.problems.map((p) => `  - ${p.split("\n")[0]}`)]),
    ...(failed.length ? [""] : []),
    "| Battle | Round | Load s | Played s | Pace | FPS | Frames over 100 ms | over 250 ms | Worst ms | Memory at start (objects / buffers / graphics MB) | at the end |",
    "|---|---|---|---|---|---|---|---|---|---|---|",
    ...results.flatMap((r) =>
      r.rounds.map((round) =>
        [
          "",
          r.label,
          round.round,
          round.loadSeconds.toFixed(1),
          round.seconds ?? "",
          round.pace ?? "",
          round.frames?.fps ?? "",
          round.frames?.over100 ?? "",
          round.frames?.over250 ?? "",
          round.frames?.worst ?? "",
          megabytes(round.start),
          megabytes(round.end),
          "",
        ]
          .join(" | ")
          .trim(),
      ),
    ),
    "",
  ].join("\n");
}

/** The furthest any two screens put one of the players' soldiers apart, in metres; a man coming back to life is left out. */
export function apart(views, seats) {
  let worst = 0;
  for (const seat of seats) {
    const men = views.map((v) => v.players[seat]).filter((p) => p && p.hp > 0);
    if (men.length < views.length) continue;
    for (const p of men) worst = Math.max(worst, Math.hypot(p.x - men[0].x, p.z - men[0].z));
  }
  return worst;
}

export function togetherSummary(results) {
  const failed = results.filter((r) => r.problems.length);
  return [
    `## Played ${results.length} battles online: ${failed.length ? `${failed.length} with problems` : "all sound"}`,
    "",
    ...failed.flatMap((r) => [`- **${r.label}**`, ...r.problems.map((p) => `  - ${p.split("\n")[0]}`)]),
    ...(failed.length ? [""] : []),
    "| Battle | Players | Round | Start s | Played s | Ticks | Ended | FPS | Screens apart at worst, m |",
    "|---|---|---|---|---|---|---|---|---|",
    ...results.flatMap((r) =>
      r.rounds.map(
        (round) =>
          `| ${r.label} | ${r.players} | ${round.round} | ${round.startSeconds.toFixed(1)} | ${round.seconds ?? ""} | ${round.tick ?? ""} | ${round.mission ? `${round.mission.result ?? "?"} (${round.mission.stage})` : (round.winner ?? "")} | ${round.fps ?? ""} | ${round.worst.toFixed(1)} |`,
      ),
    ),
    "",
  ].join("\n");
}

/** The seconds of processor time the processes of one group have used, from `ps -A -o pgid=,time=`. */
export function groupSeconds(listing, group) {
  let total = 0;
  for (const line of listing.split("\n")) {
    const [pgid, time] = line.trim().split(/\s+/);
    if (Number(pgid) !== group || !time) continue;
    // 0:01.23 on a Mac, 00:00:01 or 1-00:00:01 on Linux.
    const [clock, days = 0] = time.split("-").reverse();
    total += Number(days) * 86400 + clock.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
  }
  return total;
}

/** A silent Worker that hardly used the processor was kept from it by the machine; a busy one had a job that held up the room. */
export const heldByMachine = ({ seconds, used }) => used < seconds / 2;

/**
 * Whether a page dropped its connection because the machine kept the Worker from running. The page gives up after
 * 5 s without a word (src/coop/client.ts), and up to 5 s later when it is busy itself.
 */
export const excused = ({ at }, silences) => silences.some((s) => heldByMachine(s) && at >= s.at && at <= s.at + s.seconds * 1000 + 6000);
