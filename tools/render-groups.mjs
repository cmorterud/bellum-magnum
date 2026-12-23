// Splits the map render checks into CI jobs by measured time (the render
// matrix ci.yml's build job hands to render-maps.yml).
//
// tools/render-timings.json lists every render entry once, with its seconds:
// `<map>` (both scenarios in one job), or `<map>:overview` / `<map>:ground`
// (one scenario, so a long map's halves run in parallel jobs). Its keys are
// the entries (src/render-coverage.test.ts checks they cover every
// battlefield); its seconds are only the fallback. Each render job measures
// its entries, render-maps.yml blends them into the timings the run used and
// leaves them as the `render-timings` artifact, and the next run's build
// splits by those (ci.yml's "prior" job names the newest). So the split keeps
// up with maps that grow by itself.
//
//   node tools/render-groups.mjs [measured.json]          prints the matrix JSON
//   node tools/render-groups.mjs --fast [measured.json]   the same for a PR's fast checks
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/**
 * Parallel render jobs. 12 keeps a labelled PR run (build, 3 test shards, 2
 * co-op rounds, renders) within the 20 jobs a free account runs at once.
 */
export const groupCount = 12;
/** Minutes before a job is cancelled; a slow runner is about 1.5x a fast one. */
export const timeoutMinutes = 20;

/**
 * Every PR runs the same checks fast: a fraction of the pixels at low quality
 * (render-review.mjs REVIEW_FAST), which takes about half the time, and
 * without the detail viewpoints (`:views`), which only take pictures. Eight
 * jobs: with five the slowest took 6 to 13 min and every PR waited for it.
 */
export const fastGroupCount = 8;
export const fastShare = 0.5;
export const fastEntries = (timings) =>
  Object.fromEntries(
    Object.entries(timings)
      .filter(([entry]) => !entry.includes(":views"))
      .map(([entry, seconds]) => [entry, seconds * fastShare]),
  );

/**
 * Longest-first greedy fill: each entry joins the least loaded job. Entries
 * keep their committed order inside a job, so a job's name only changes when
 * its entries do.
 */
export function renderGroups(committed, measured = {}, count = groupCount) {
  const entries = Object.keys(committed);
  const seconds = (entry) => measured[entry] ?? committed[entry];
  const jobs = Array.from({ length: Math.min(count, entries.length) }, () => ({ seconds: 0, entries: [] }));
  for (const entry of [...entries].sort((a, b) => seconds(b) - seconds(a) || (a < b ? -1 : 1))) {
    const lightest = jobs.reduce((min, job) => (job.seconds < min.seconds ? job : min));
    lightest.seconds += seconds(entry);
    lightest.entries.push(entry);
  }
  return {
    include: jobs
      .sort((a, b) => b.seconds - a.seconds)
      .map((job) => ({
        group: job.entries.join("-").replace(/:/g, "-"),
        maps: job.entries.join(" "),
        timeout: timeoutMinutes,
        seconds: Math.round(job.seconds),
      })),
  };
}

/**
 * The committed entries' seconds: this run's measurements (render jobs'
 * `render-time.json` files) blended 50/50 into the timings the run split by,
 * so one slow runner moves an entry only halfway.
 */
export function blendRenderTimes(committed, used, measuredFiles) {
  const fresh = Object.assign({}, ...measuredFiles);
  return Object.fromEntries(
    Object.keys(committed).map((entry) => {
      const before = used[entry] ?? committed[entry];
      return [entry, entry in fresh ? Math.round((before + fresh[entry]) / 2) : before];
    }),
  );
}

export const committedTimings = () => JSON.parse(readFileSync(new URL("./render-timings.json", import.meta.url), "utf8"));

function main([measuredPath, ...rest]) {
  if (measuredPath === "--blend") {
    // --blend <used.json> <render-time.json>...: prints the blended timings.
    const [usedPath, ...files] = rest;
    const used = JSON.parse(readFileSync(usedPath, "utf8"));
    const measured = files.map((file) => JSON.parse(readFileSync(file, "utf8")));
    console.log(JSON.stringify(blendRenderTimes(committedTimings(), used, measured), null, 2));
    return;
  }
  const fast = measuredPath === "--fast";
  if (fast) measuredPath = rest[0];
  let measured = {};
  if (measuredPath) {
    try {
      measured = JSON.parse(readFileSync(measuredPath, "utf8"));
    } catch (error) {
      console.error(`::warning title=No measured render timings::${error.message}; splitting by tools/render-timings.json.`);
    }
  }
  const matrix = fast
    ? renderGroups(fastEntries(committedTimings()), fastEntries(measured), fastGroupCount)
    : renderGroups(committedTimings(), measured);
  console.log(JSON.stringify(matrix));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2));
