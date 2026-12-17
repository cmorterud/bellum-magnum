// Run summary for the nightly stall hunt (.github/workflows/stall-hunt.yml):
// one row per round from tools/stall-hunt.ts's JSON files, then each round's
// worst ticks with the battle stages and functions that filled them.
//   node tools/stall-report.mjs <dir> [--fail-over 250]
// Writes <dir>/summary.md and exits 1 when any tick took longer than
// --fail-over ms (a stall players would feel as a freeze, not a hitch).
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const dir = args[0];
if (!dir) throw Error("usage: node tools/stall-report.mjs <dir> [--fail-over ms]");
const i = args.indexOf("--fail-over");
const failOver = i >= 0 ? Number(args[i + 1]) : Infinity;

export function stallReport(rounds, failOver = Infinity) {
  const lines = [
    "## Stall hunt",
    "",
    "Seeded all-bot rounds on the server alone, timed tick by tick. A stall is a tick over 66 ms: a skipped co-op snapshot, a visible hitch in solo.",
    "",
    "| Round | Ticks | Mean ms | p99 ms | Worst ms | Stalls | Heap MB (start → end) | Worst tick spent in |",
    "| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |",
  ];
  const over = [];
  for (const r of rounds) {
    const worst = r.stalls[0];
    const where = worst ? [...Object.entries(worst.stages).map(([k, v]) => `${k} ${v}`), ...worst.inclusive.slice(3, 6)].join(", ") : "";
    const heap = r.heapMB.length ? `${r.heapMB[0]} → ${r.heapMB.at(-1)}` : "";
    lines.push(
      `| ${r.map} ${r.mode}${r.coop ? " co-op" : ""} s${r.seed} | ${r.ticks} | ${r.tickMs.mean} | ${r.tickMs.p99} | ${r.tickMs.max} | ${r.stallCount} | ${heap} | ${where} |`,
    );
    if (r.tickMs.max > failOver) over.push(r);
  }
  for (const r of rounds.filter((r) => r.stalls.length)) {
    lines.push(
      "",
      `<details><summary>${r.map}: ${r.stallCount} stalls</summary>`,
      "",
      "| Tick | ms | Stages | Functions |",
      "| ---: | ---: | --- | --- |",
    );
    for (const s of r.stalls.slice(0, 10))
      lines.push(
        `| ${s.tick} | ${s.ms} | ${Object.entries(s.stages)
          .map(([k, v]) => `${k} ${v}`)
          .join(", ")} | ${s.inclusive.slice(0, 8).join(", ")} |`,
      );
    lines.push("", "</details>");
  }
  if (over.length)
    lines.push("", `**Failed:** a tick over ${failOver} ms in ${over.map((r) => `${r.map} (${r.tickMs.max} ms)`).join(", ")}.`);
  return { markdown: lines.join("\n") + "\n", failed: over.length > 0 };
}

const rounds = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
const { markdown, failed } = stallReport(rounds, failOver);
writeFileSync(join(dir, "summary.md"), markdown);
process.stdout.write(markdown);
if (failed) process.exitCode = 1;
