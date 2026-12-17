// Finds the commit that slowed the game, in one command, on a real GPU:
//   npm run profile:bisect -- --good 8523430
// Profiles the good commit and the bad one (default: HEAD), then halves the
// first-parent commits between them until one commit is left whose profile is
// slow while the one before it is fast. Each commit is checked out into a
// temporary git worktree (your working copy is untouched) and profiled with
// THIS checkout's tools/profile.mjs, so every run is measured the same way.
// Writes profiles/bisect-<date>/ with bisect.md (every run, the verdict, the
// culprit) and each run's profile folder, plus one zip to send.
//
// Options (all optional except --good):
//   --good <rev>       a commit that was fast
//   --bad <rev>        a commit that is slow (default HEAD)
//   --map verdun       one scenario (default verdun)
//   --seconds 40       measured seconds per run (default 40)
//   --trace 0          Chrome trace seconds per run (default 0; the two runs
//                      either side of the culprit are traced again at the end)
//   --metric fps       fps (higher is better) or frame95 (frame p95 ms, lower is better)
//   --query a=1        extra page options for every run
//   --uncapped, --headless   passed to profile.mjs (--headless only tests this tool)
//   CHROME_PATH=...    as for npm run profile
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile, rm, symlink, cp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join, dirname, basename } from "node:path";

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const i = argv.indexOf(name);
  if (i < 0) return fallback;
  const v = argv[i + 1];
  if (v === undefined || v.startsWith("--")) throw Error(`${name} needs a value`);
  return v;
};
const flag = (name) => argv.includes(name);
if (flag("--help") || flag("-h") || !option("--good")) {
  console.log(
    (await readFile(new URL(import.meta.url), "utf8"))
      .split("\n")
      .filter((l) => l.startsWith("//"))
      .map((l) => l.slice(3))
      .join("\n"),
  );
  process.exit(option("--good") ? 0 : 1);
}
const root = resolve(dirname(new URL(import.meta.url).pathname), "..");
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const map = option("--map", "verdun"),
  seconds = option("--seconds", "40"),
  trace = option("--trace", "0"),
  query = option("--query", ""),
  metric = option("--metric", "fps");
if (map.includes(",")) throw Error("--map takes one scenario");
if (!["fps", "frame95"].includes(metric)) throw Error("--metric is fps or frame95");
const good = git("rev-parse", option("--good")),
  bad = git("rev-parse", option("--bad", "HEAD"));
const commits = git("rev-list", "--first-parent", "--reverse", `${good}..${bad}`).split("\n").filter(Boolean);
if (!commits.length) throw Error("--good must be an ancestor of --bad");
const subject = (sha) => git("log", "-1", "--format=%s", sha);
const short = (sha) => sha.slice(0, 7);
const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
const out = join(root, "profiles", `bisect-${stamp}`);
await mkdir(out, { recursive: true });
const log = (...a) => console.log("[bisect]", ...a);
const lock = await readFile(join(root, "package-lock.json"), "utf8").catch(() => "");
const runs = [];
let step = 0;

async function profile(sha, traceSeconds = trace) {
  const wt = join(tmpdir(), `sector-bisect-${short(sha)}-${process.pid}`);
  await rm(wt, { recursive: true, force: true });
  git("worktree", "add", "--detach", "--force", wt, sha);
  try {
    // Same profiler for every commit: this checkout's tools.
    for (const f of ["profile.mjs", "cdp.mjs"]) await cp(join(root, "tools", f), join(wt, "tools", f));
    const sameDeps = (await readFile(join(wt, "package-lock.json"), "utf8").catch(() => "")) === lock;
    if (sameDeps) await symlink(join(root, "node_modules"), join(wt, "node_modules"), "dir");
    else {
      log(`${short(sha)}: dependencies differ, installing…`);
      execFileSync("npm", ["ci", "--no-audit", "--no-fund", "--loglevel=error"], { cwd: wt, stdio: "inherit" });
    }
    const dir = join(out, `${String(++step).padStart(2, "0")}-${short(sha)}`);
    log(`profiling ${short(sha)} ${subject(sha)}`);
    const args = [join(wt, "tools/profile.mjs"), "--map", map, "--seconds", seconds, "--trace", String(traceSeconds), "--out", dir];
    if (query) args.push("--query", query);
    for (const f of ["--uncapped", "--headless"]) if (flag(f)) args.push(f);
    try {
      execFileSync(process.execPath, args, { cwd: wt, stdio: "inherit", env: process.env });
    } catch {
      log(`${short(sha)}: profile reported a failure`);
    }
    await rm(`${dir}.zip`, { force: true });
    await rm(`${dir}.tar.gz`, { force: true });
    const r = JSON.parse(await readFile(join(dir, "summary.json"), "utf8")).results.find((x) => !x.failed);
    const run = {
      sha,
      subject: subject(sha),
      dir: basename(dir),
      fps: r?.all.fps,
      frame95: r?.all.frameMs.p95,
      gpu50: r?.all.gpuMs?.p50,
      failed: !r,
    };
    runs.push(run);
    log(`${short(sha)}: ${run.failed ? "FAILED" : `${run.fps} FPS, frame p95 ${run.frame95} ms, GPU p50 ${run.gpu50 ?? "n/a"} ms`}`);
    return run;
  } finally {
    git("worktree", "remove", "--force", wt);
  }
}
const score = (r) => (metric === "fps" ? r.fps : -r.frame95);

const g = await profile(good),
  b = await profile(bad);
if (g.failed || b.failed) throw Error("The good or bad run failed: see its folder");
const gap = score(g) - score(b);
const noise = metric === "fps" ? 3 : 2;
let verdict, culprit, before;
if (gap < noise) {
  verdict = `No clear slowdown: good ${metric} ${metric === "fps" ? g.fps : g.frame95} vs bad ${metric === "fps" ? b.fps : b.frame95} (needs a gap of ${noise}). Run again, or a cooler/plugged-in laptop.`;
} else {
  const threshold = (score(g) + score(b)) / 2;
  // Indices into commits: lo is known fast (-1 = good), hi known slow.
  let lo = -1,
    hi = commits.length - 1;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2),
      r = await profile(commits[mid]);
    if (r.failed) {
      log("run failed; treating as slow");
      hi = mid;
      continue;
    }
    if (score(r) >= threshold) lo = mid;
    else hi = mid;
  }
  culprit = commits[hi];
  before = lo < 0 ? good : commits[lo];
  // Trace both sides of the culprit so the cause can be read.
  const t = Math.max(Number(trace), 10);
  await profile(before, t);
  await profile(culprit, t);
  verdict = `Slowdown arrives with ${short(culprit)} "${subject(culprit)}" (fast before it at ${short(before)}). Threshold ${metric === "fps" ? threshold.toFixed(1) + " FPS" : (-threshold).toFixed(1) + " ms p95"}.`;
}
const md = `# Profile bisect\n\n${new Date().toISOString().slice(0, 16)} UTC · map ${map} · ${seconds} s per run · metric ${metric}${query ? ` · query ${query}` : ""}\n\ngood ${short(good)} · bad ${short(bad)} · ${commits.length} commits between\n\n**${verdict}**\n\n| # | Commit | FPS | Frame p95 ms | GPU p50 ms | Folder | Subject |\n|---|---|---|---|---|---|---|\n${runs.map((r, i) => `| ${i + 1} | ${short(r.sha)} | ${r.fps ?? "failed"} | ${r.frame95 ?? ""} | ${r.gpu50 ?? ""} | ${r.dir} | ${r.subject.replace(/\|/g, "/")} |`).join("\n")}\n\nCommits in range (oldest first):\n\n${commits.map((c) => `- ${short(c)} ${subject(c)}${c === culprit ? "  ← culprit" : ""}`).join("\n")}\n`;
await writeFile(join(out, "bisect.md"), md);
await writeFile(
  join(out, "bisect.json"),
  JSON.stringify({ map, seconds, metric, query, good, bad, culprit, before, verdict, runs }, null, 1),
);
let zip = `${out}.zip`;
try {
  execFileSync("zip", ["-qr", zip, basename(out)], { cwd: dirname(out) });
} catch {
  zip = `${out}.tar.gz`;
  execFileSync("tar", ["-czf", zip, basename(out)], { cwd: dirname(out) });
}
console.log("\n" + md);
log(`send this file: ${zip}`);
