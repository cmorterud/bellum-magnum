import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { BaseSequencer, type TestSpecification } from "vitest/node";

// Measured seconds per test file. CI overwrites this file with the timings the
// previous run's shards measured (the test-timings artifact, see ci.yml), so
// the split keeps up with new and slower tests by itself; the committed copy
// is the fallback (`npm run test:timings` refreshes it). CI splits the suite
// into shards; by default Vitest gives each shard the same
// number of files, which left one shard at 513 s and another at 168 s. This
// spreads the measured time evenly instead, and starts the longest files
// first so no worker is left running one big file at the end.
const timings: Record<string, number> = JSON.parse(readFileSync(new URL("./tools/test-timings.json", import.meta.url), "utf8"));
const known = Object.values(timings).sort((a, b) => a - b);
const fallback = known[Math.floor(known.length / 2)] ?? 1;

export default class TimedSequencer extends BaseSequencer {
  private seconds(spec: TestSpecification) {
    // Plus about a second per file to import and set up.
    return 1 + (timings[relative(this.ctx.config.root, spec.moduleId).split("\\").join("/")] ?? fallback);
  }

  private longestFirst(files: TestSpecification[]) {
    return [...files].sort((a, b) => this.seconds(b) - this.seconds(a) || (a.moduleId < b.moduleId ? -1 : 1));
  }

  override async shard(files: TestSpecification[]) {
    const { index, count } = this.ctx.config.shard!;
    // Longest-first greedy fill: each file goes to the least loaded shard.
    // Deterministic, so every shard computes the same split.
    const loads = Array.from({ length: count }, () => ({ seconds: 0, files: [] as TestSpecification[] }));
    for (const spec of this.longestFirst(files)) {
      const lightest = loads.reduce((min, shard) => (shard.seconds < min.seconds ? shard : min));
      lightest.seconds += this.seconds(spec);
      lightest.files.push(spec);
    }
    return loads[index - 1].files;
  }

  override async sort(files: TestSpecification[]) {
    return this.longestFirst(files);
  }
}
