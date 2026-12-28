// Seconds per test file, which vitest.sequencer.ts uses to balance the CI test
// shards by measured time.
//
// Locally, `npm run test:timings` runs the whole suite and rewrites the
// committed tools/test-timings.json (only a fallback now). CI keeps the
// numbers fresh by itself: every test shard writes a Vitest JSON report, and
// ci.yml's "checks-passed" job runs
//
//   node tools/test-timings.mjs --files <vitest list> --base <timings used> --out <file> <report>...
//
// which fails if any test file ran in no shard or in two, then blends the
// fresh measurements into the timings this run started from and uploads them
// as the `test-timings` artifact. The next run's shards all download that one
// artifact (ci.yml's "prior" job names it), so every shard computes the same
// split.
import { readFileSync, writeFileSync } from "node:fs";
import { relative } from "node:path";
import { pathToFileURL } from "node:url";

const tenths = (seconds) => Math.round(seconds * 10) / 10;
const sortKeys = (timings) => Object.fromEntries(Object.entries(timings).sort(([a], [b]) => (a < b ? -1 : 1)));

/** Repository-relative, forward-slash path of a test file. */
export const repoPath = (file, root = process.cwd()) => relative(root, file).split("\\").join("/");

/** { file: seconds } measured in Vitest JSON reports (one per shard). */
export function measured(reports, root) {
  const timings = {};
  for (const report of reports) {
    for (const file of report.testResults ?? []) timings[repoPath(file.name, root)] = (file.endTime - file.startTime) / 1000;
  }
  return timings;
}

/** Test files missing from the reports, and files that ran in more than one. */
export function coverage(reports, expected, root) {
  const runs = new Map();
  for (const report of reports) {
    for (const file of report.testResults ?? []) {
      const path = repoPath(file.name, root);
      runs.set(path, (runs.get(path) ?? 0) + 1);
    }
  }
  const missing = expected
    .map((file) => repoPath(file, root))
    .filter((file) => !runs.has(file))
    .sort();
  const twice = [...runs]
    .filter(([, count]) => count > 1)
    .map(([file]) => file)
    .sort();
  return { missing, twice };
}

/**
 * Fresh measurements averaged half and half with the timings the run started
 * from, so one slow runner moves a file only halfway; a file that grew 4x is
 * within 10% after four runs. Files no report ran (deleted) drop out.
 */
export function blend(fresh, base = {}) {
  return sortKeys(
    Object.fromEntries(Object.entries(fresh).map(([file, seconds]) => [file, tenths(file in base ? (base[file] + seconds) / 2 : seconds)])),
  );
}

function main(args) {
  const options = { out: new URL("./test-timings.json", import.meta.url), base: null, files: null };
  const reports = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--out") options.out = args[++i];
    else if (args[i] === "--base") options.base = args[++i];
    else if (args[i] === "--files") options.files = args[++i];
    else reports.push(JSON.parse(readFileSync(args[i], "utf8")));
  }
  if (!reports.length)
    throw Error("Usage: node tools/test-timings.mjs [--files list.json] [--base timings.json] [--out file] report.json...");
  if (options.files) {
    // `vitest list --filesOnly --json` output: [{ file }].
    const expected = JSON.parse(readFileSync(options.files, "utf8")).map((entry) => entry.file);
    const { missing, twice } = coverage(reports, expected);
    for (const file of missing) console.log(`::error title=Test file in no shard::${file} ran in none of the test shards.`);
    for (const file of twice) console.log(`::error title=Test file in two shards::${file} ran in more than one test shard.`);
    if (missing.length || twice.length) {
      process.exitCode = 1;
      return;
    }
    console.log(`All ${expected.length} test files ran in exactly one shard.`);
  }
  const base = options.base ? JSON.parse(readFileSync(options.base, "utf8")) : {};
  const timings = blend(measured(reports), base);
  writeFileSync(options.out, JSON.stringify(timings, null, 2) + "\n");
  const total = Object.values(timings).reduce((sum, seconds) => sum + seconds, 0);
  console.log(`Timed ${Object.keys(timings).length} test files, ${Math.round(total)} s in all.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2));
