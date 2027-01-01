// Trusted Pages publisher. PR artifacts are static data: never import, execute,
// install dependencies from, or check out a PR in the privileged workflow.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, readdir, lstat, rm, appendFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

export const stateBranch = "pages-content";
const contextFile = "playtest-artifacts/pages-context.json";
const siteDir = "playtest-artifacts/pages-site";
const firstDir = "playtest-artifacts/pages-first";
const incomingDir = "playtest-artifacts/pages-incoming";
const coverageIncoming = "playtest-artifacts/pages-coverage/coverage.json";
export const coverageBadgePath = "badges/coverage.json";
const shaPattern = /^[a-f0-9]{40}$/;
const marker = "<!-- sector-control-pr-preview -->";
const maxSiteBytes = 512 * 1024 * 1024;
const maxFileBytes = 50 * 1024 * 1024;
// Ready previews of other PRs that one publication carries along (about 10 MB
// each, well inside the 512 MiB site budget).
const maxBatch = 20;
const batchDir = "playtest-artifacts/pages-batch";
const batchFile = "playtest-artifacts/pages-batch.json";

// The site is served at the root of its own domain (bellummagnum.com), so the
// repository name is not part of the path; previews live under /pr-preview/.
export function basePath(repository, pr = 0) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) throw Error("Invalid repository");
  if (!Number.isSafeInteger(pr) || pr < 0) throw Error("Invalid PR number");
  return `/${pr ? `pr-preview/pr-${pr}/` : ""}`;
}

export function safePath(path) {
  if (!/^[A-Za-z0-9][A-Za-z0-9_./-]*$/.test(path) || path.split("/").some((p) => !p || p.startsWith("."))) {
    throw Error(`Unsafe static path: ${path}`);
  }
  if (!/\.(html|js|css|json|wasm|svg|png|jpe?g|webp|avif|gif|glb|wav|ogg|mp3|mp4|webm|woff2?|txt|xml|md|webmanifest)$/i.test(path)) {
    throw Error(`Unsupported static file: ${path}`);
  }
  return path;
}

export function gitHash(bytes) {
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

export async function staticFiles(root) {
  const files = new Map();
  let total = 0;
  async function walk(dir, prefix = "") {
    for (const name of await readdir(dir)) {
      const path = prefix + name,
        full = join(dir, name),
        stat = await lstat(full);
      if (stat.isSymbolicLink() || (!stat.isDirectory() && !stat.isFile())) throw Error(`Not a regular static file: ${path}`);
      if (stat.isDirectory()) {
        // Validate directories too, even empty hidden/traversal directories.
        safePath(path + "/placeholder.txt");
        await walk(full, path + "/");
      } else {
        safePath(path);
        if (stat.nlink !== 1 || stat.size > maxFileBytes) throw Error(`Linked or oversized static file: ${path}`);
        total += stat.size;
        if (total > maxSiteBytes || files.size >= 10000) throw Error("Pages site exceeds publication budget");
        const bytes = await readFile(full);
        files.set(path, { bytes, sha: gitHash(bytes) });
      }
    }
  }
  await walk(root);
  return files;
}

export function validateBuild(manifest, context) {
  if (
    !manifest ||
    manifest.version !== 1 ||
    manifest.repository !== context.repository ||
    manifest.head !== context.head ||
    !shaPattern.test(manifest.source) ||
    manifest.pr !== context.pr ||
    manifest.run !== context.run ||
    manifest.attempt !== context.attempt ||
    !Number.isSafeInteger(manifest.run) ||
    manifest.run < 1 ||
    !Number.isSafeInteger(manifest.attempt) ||
    manifest.attempt < 1 ||
    manifest.base !== basePath(context.repository, context.pr)
  )
    throw Error("Artifact revision/provenance mismatch");
  if (!manifest.files || !Object.keys(manifest.files).length) throw Error("Missing asset manifest");
  for (const [path, hash] of Object.entries(manifest.files)) {
    safePath(path);
    if (path === "revision.json" || path.startsWith("pr-preview/") || !/^[a-f0-9]{64}$/.test(hash)) throw Error("Invalid asset manifest");
  }
}

export function isCurrentPR(pr, repository, head) {
  return (
    pr.state === "open" &&
    pr.base?.ref === "main" &&
    pr.base?.repo?.full_name === repository &&
    pr.head?.repo?.full_name === repository &&
    pr.head.sha === head
  );
}

// Production owns the root; a PR owns exactly one numbered subtree.
// Pages caches each page for up to ten minutes, so a visitor can be served the
// replaced build's HTML after a deployment. `previousAssets` lists the files of
// the build being replaced (from its revision.json): its hashed bundle files
// stay for one more deployment so that page still loads. A build's manifest
// never lists files retained from the build before it, so they drop next time.
export function replaceBuild(existing, incoming, pr, previousAssets = []) {
  if (!Number.isSafeInteger(pr) || pr < 0) throw Error("Invalid PR number");
  const prefix = pr ? `pr-preview/pr-${pr}/` : "";
  const next = new Map([...existing].filter(([path]) => (pr ? !path.startsWith(prefix) : path.startsWith("pr-preview/"))));
  for (const path of previousAssets) {
    if (typeof path !== "string" || !/^assets\/[A-Za-z0-9._-]+$/.test(path)) continue;
    const file = existing.get(prefix + path);
    if (file) next.set(prefix + safePath(path), file);
  }
  for (const [path, file] of incoming) {
    safePath(path);
    if (path.startsWith("pr-preview/")) throw Error("A build cannot contain nested previews");
    next.set(prefix + path, file);
  }
  if (!next.has("index.html")) throw Error("Publish production from main before creating previews");
  return next;
}

// What goes up before a new production build: the site as it is live, plus the new
// build's own files. Cloudflare's locations take a deploy one after another, over
// a minute or two, and a visitor given the new page by one can ask another, still on
// the old build, for a file that one never had (404s on 2026-12-29). With the
// files everywhere first, whichever location answers has what the page names.
export function filesFirst(live, next) {
  if (!live.has("index.html")) return null;
  return new Map([
    ...[...live].filter(([path]) => !path.startsWith("pr-preview/")),
    ...[...next].filter(([path]) => path.startsWith("assets/")),
  ]);
}

// The README's coverage badge reads this shields.io endpoint from production.
// It is CI output, so accept only the exact shape tools/coverage-badge.mjs
// writes and republish a canonical copy, never the artifact's own bytes.
export function coverageBadge(bytes) {
  let badge;
  try {
    badge = JSON.parse(Buffer.from(bytes).toString("utf8"));
  } catch {
    throw Error("Invalid coverage badge");
  }
  const colors = ["red", "orange", "yellow", "yellowgreen", "green", "brightgreen"];
  if (
    !badge ||
    typeof badge !== "object" ||
    Array.isArray(badge) ||
    Object.keys(badge).sort().join() !== "color,label,message,schemaVersion" ||
    badge.schemaVersion !== 1 ||
    badge.label !== "coverage" ||
    !colors.includes(badge.color) ||
    typeof badge.message !== "string" ||
    !/^(100|[1-9]?\d)(\.\d)?%$/.test(badge.message) ||
    parseFloat(badge.message) > 100
  ) {
    throw Error("Invalid coverage badge");
  }
  return Buffer.from(JSON.stringify({ schemaVersion: 1, label: "coverage", message: badge.message, color: badge.color }) + "\n");
}

// Production publications carry the merged coverage of their CI run. A run
// without it (an older run published again) keeps the badge already live.
async function withCoverageBadge(files, previous) {
  let bytes = null;
  try {
    bytes = await readFile(coverageIncoming);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  if (bytes) {
    const canonical = coverageBadge(bytes);
    files.set(coverageBadgePath, { bytes: canonical, sha: gitHash(canonical) });
  } else if (previous.has(coverageBadgePath)) files.set(coverageBadgePath, previous.get(coverageBadgePath));
  return files;
}

function repositoryName() {
  const repository = process.env.GITHUB_REPOSITORY;
  basePath(repository);
  return repository;
}

// GitHub takes only so many requests a minute, and sending a file counts as five. A release that changes more
// than some 200 files goes past it (403 "secondary rate limit", production run 53203518434). GitHub did nothing
// with the request it refused, so wait as long as it says, or longer each time when it doesn't, and send it again.
const limitWaits = [60, 120, 180];
export async function api(path, { method = "GET", body, missing = false } = {}, { wait = delay, waits = limitWaits } = {}) {
  if (!process.env.GH_TOKEN) throw Error("Missing publication token");
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`https://api.github.com/repos/${repositoryName()}/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${process.env.GH_TOKEN}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(60000),
    });
    if (missing && response.status === 404) return null;
    if (response.ok) return response.status === 204 ? null : response.json();
    const text = await response.text();
    const limited = [403, 429].includes(response.status) && /secondary rate limit/i.test(text);
    const seconds = Math.max(waits[attempt] ?? 0, Number(response.headers?.get("retry-after")) || 0);
    // Past five minutes the job would run out of time: better to say what stopped it.
    if (!limited || attempt >= waits.length || seconds > 300)
      throw Error(`GitHub ${method} ${path}: ${response.status} ${text.slice(0, 600)}`);
    console.log(`GitHub wants fewer requests a minute; going on in ${seconds} s`);
    await wait(seconds * 1000);
  }
}

// GitHub can answer a ref write with 422 "Object does not exist" for a commit
// it created a moment before (production run 50967908860). It passes, so wait
// and send the same write again; any other refusal fails at once.
export async function writeRef(path, options, { call = api, wait = delay, waits = [2000, 5000, 10000, 20000] } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await call(path, options);
    } catch (error) {
      if (attempt >= waits.length || !/: 422 .*Object does not exist/.test(error.message)) throw error;
      console.log(`GitHub does not see the new commit yet; trying again in ${waits[attempt] / 1000} s`);
      await wait(waits[attempt]);
    }
  }
}

// GitHub gave up on the site's whole list of files in one request, some of them uploaded a moment before
// (422 "your request timed out", production run 52986800886). So the list goes up in parts, each added to the
// one before, and a part it was too slow for is sent again: the same files always make the same tree.
export async function writeTree(files, { call = api, wait = delay, waits = [2000, 5000, 10000, 20000], part = 100 } = {}) {
  const entries = [...files].map(([path, file]) => ({ path, mode: "100644", type: "blob", sha: file.sha }));
  let tree;
  for (let from = 0; from < entries.length; from += part) {
    const body = { ...(tree && { base_tree: tree.sha }), tree: entries.slice(from, from + part) };
    for (let attempt = 0; ; attempt++) {
      try {
        tree = await call("git/trees", { method: "POST", body });
        break;
      } catch (error) {
        const slow = error.name === "TimeoutError" || /: (422 .*timed out|50[0234] )/.test(error.message);
        if (attempt >= waits.length || !slow) throw error;
        console.log(`GitHub was too slow for the list of files; trying again in ${waits[attempt] / 1000} s`);
        await wait(waits[attempt]);
      }
    }
  }
  return tree;
}

async function eventData() {
  return JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, "utf8"));
}

export async function stamp(root = "dist", env = process.env, event = null) {
  event ??= JSON.parse(await readFile(env.GITHUB_EVENT_PATH, "utf8"));
  const pr = env.GITHUB_EVENT_NAME === "pull_request" ? event.number : 0;
  const base = basePath(env.GITHUB_REPOSITORY, pr);
  const head = pr ? event.pull_request.head.sha : env.GITHUB_SHA;
  if (!shaPattern.test(head) || !shaPattern.test(env.GITHUB_SHA) || env.PAGES_BASE_PATH !== base) throw Error("Invalid build context");
  const files = await staticFiles(root);
  files.delete("revision.json");
  const manifest = {
    version: 1,
    repository: env.GITHUB_REPOSITORY,
    source: env.GITHUB_SHA,
    head,
    pr,
    run: Number(env.GITHUB_RUN_ID),
    attempt: Number(env.GITHUB_RUN_ATTEMPT),
    base,
    files: Object.fromEntries([...files].map(([path, file]) => [path, digest(file.bytes)])),
  };
  await writeFile(join(root, "revision.json"), JSON.stringify(manifest, null, 2) + "\n");
  return manifest;
}

export function siteURL(repository, pr) {
  const root = new URL(process.env.PAGES_SITE_URL || `https://${repository.split("/")[0]}.github.io${basePath(repository)}`);
  if (root.protocol !== "https:" || root.username || root.password || root.search || root.hash || !root.pathname.endsWith("/"))
    throw Error("Invalid Pages site URL");
  return new URL(pr ? `pr-preview/pr-${pr}/` : "", root).href;
}

async function status(head, state, description) {
  if (!shaPattern.test(head)) throw Error("Invalid status revision");
  await api(`statuses/${head}`, {
    method: "POST",
    body: {
      state,
      context: "preview-ready",
      description: description.slice(0, 140),
      target_url: `https://github.com/${repositoryName()}/actions/runs/${process.env.GITHUB_RUN_ID}`,
    },
  });
}

const publishingWorkflows = { ".github/workflows/ci.yml": "ci", ".github/workflows/preview.yml": "preview" };

export async function resolveContext({ poll = () => delay(5000) } = {}) {
  const event = await eventData(),
    repository = repositoryName();
  const context = {
    repository,
    pr: 0,
    head: "",
    run: 0,
    attempt: 0,
    publish: false,
    already: false,
    cleanup: false,
    reason: "",
    url: siteURL(repository, 0),
  };
  const runId = event.workflow_run?.id ?? event.inputs?.run_id;
  if (runId) {
    if (!/^\d+$/.test(String(runId))) throw Error("Invalid CI run ID");
    let run = await api(`actions/runs/${runId}`);
    // A preview run of a PR opened by a workflow asks for its own publication
    // from its last job (see preview.yml), so it may still be finishing.
    for (let attempt = 0; run.status && run.status !== "completed" && attempt < 36; attempt++) {
      await poll();
      run = await api(`actions/runs/${runId}`);
    }
    // Production needs the full CI run. A PR preview may also come from the
    // build-only preview workflow, so it is playable before its tests finish;
    // the required checks-passed check still gates the merge on the full CI run.
    const workflow = publishingWorkflows[run.path];
    if (!workflow || run.head_repository?.full_name !== repository) {
      context.reason = "Only this repository’s CI artifacts can be published";
    } else if (run.event === "pull_request") {
      let candidates = run.pull_requests ?? [];
      if (!candidates.length) candidates = await api(`commits/${run.head_sha}/pulls`);
      for (const candidate of candidates) {
        const pr = await api(`pulls/${candidate.number}`);
        if (isCurrentPR(pr, repository, run.head_sha)) {
          if (context.pr) throw Error("Ambiguous PR for CI run");
          context.pr = pr.number;
          context.head = pr.head.sha;
        }
      }
      if (!context.pr) context.reason = "PR is closed, from a fork, or has a newer revision";
    } else if (workflow === "preview") {
      context.reason = "Only a PR build can be published as a preview";
    } else if (["push", "workflow_dispatch"].includes(run.event) && run.head_branch === "main") {
      const ref = await api("git/ref/heads/main");
      if (ref.object.sha === run.head_sha) context.head = run.head_sha;
      else context.reason = "A newer main revision supersedes this build";
    } else context.reason = "Only main and same-repository PR builds are published";
    if (context.head) {
      context.run = run.id;
      context.attempt = run.run_attempt;
      context.publish = run.conclusion === "success";
      context.reason = context.publish
        ? ""
        : workflow === "preview"
          ? "The preview build failed"
          : "Build, tests and all rendered checks must pass";
      context.url = siteURL(repository, context.pr);
      if (context.pr && context.publish) {
        // An earlier publication may have carried this exact build along with
        // its own (see readyPreviews) and reported it; leave that result alone.
        const staged = await stagedRevision((await readState()).files, context.pr);
        // Unless that publication's check of it failed: then try again here.
        const latest =
          staged?.head === context.head && staged.run === context.run && staged.attempt === context.attempt
            ? (await api(`commits/${context.head}/statuses?per_page=100`)).find((entry) => entry.context === "preview-ready")
            : null;
        if (latest && latest.state !== "failure") {
          context.publish = false;
          context.already = true;
          context.reason = "An earlier publication already deployed and checked this preview";
        } else await status(context.head, "pending", "Publishing and playtesting the PR preview");
      }
    }
  } else {
    context.cleanup = true;
    context.publish = true;
    if (event.pull_request) {
      context.pr = event.number;
      context.head = event.pull_request.head.sha;
      context.url = siteURL(repository, context.pr);
    }
  }
  await mkdir("playtest-artifacts", { recursive: true });
  await writeFile(contextFile, JSON.stringify(context));
  for (const [key, value] of Object.entries(context)) {
    if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `${key}=${value || ""}\n`);
  }
  console.log(JSON.stringify(context));
}

export async function readState() {
  const ref = await api(`git/ref/heads/${stateBranch}`, { missing: true });
  if (!ref) return { parent: null, files: new Map() };
  const commit = await api(`git/commits/${ref.object.sha}`),
    tree = await api(`git/trees/${commit.tree.sha}?recursive=1`);
  if (tree.truncated) throw Error("Truncated Pages content tree");
  const files = new Map();
  let total = 0;
  for (const entry of tree.tree) {
    if (entry.type === "tree") continue;
    safePath(entry.path);
    total += entry.size;
    if (entry.type !== "blob" || entry.mode !== "100644" || entry.size > maxFileBytes || total > maxSiteBytes || files.size >= 10000)
      throw Error("Invalid Pages content tree");
    files.set(entry.path, { sha: entry.sha });
  }
  return { parent: ref.object.sha, files };
}

// The saved revision.json of a build in the snapshot, or null if unreadable.
export async function stagedRevision(files, pr) {
  const entry = files.get(`${pr ? `pr-preview/pr-${pr}/` : ""}revision.json`);
  if (!entry) return null;
  if (entry.bytes) return JSON.parse(entry.bytes.toString());
  try {
    const blob = await api(`git/blobs/${entry.sha}`);
    return JSON.parse(Buffer.from(blob.content, "base64").toString());
  } catch {
    return null;
  }
}

// The file list of the build about to be replaced, or none if it has no
// readable manifest. Retention is a courtesy; it must never block a publish.
export async function previousBuildFiles(files, pr) {
  return Object.keys((await stagedRevision(files, pr))?.files ?? {});
}

// Reads a downloaded build and checks it is exactly the stamped, hashed output
// of the expected run, for the expected path. Static data only: nothing runs.
async function loadBuild(dir, context) {
  const incoming = await staticFiles(dir);
  const manifest = JSON.parse(incoming.get("revision.json")?.bytes.toString() ?? "null");
  validateBuild(manifest, context);
  if (incoming.size !== Object.keys(manifest.files).length + 1) throw Error("Unexpected files in CI artifact");
  for (const [path, hash] of Object.entries(manifest.files))
    if (!incoming.has(path) || digest(incoming.get(path).bytes) !== hash) throw Error(`Asset hash mismatch: ${path}`);
  const html = incoming.get("index.html")?.bytes.toString() ?? "";
  if (!html.includes(`src="${manifest.base}assets/`)) throw Error("Build uses the wrong asset base");
  return incoming;
}

// Every open same-repository PR whose current head has a successful preview
// build that the snapshot does not hold yet. When many PRs are open, each
// publication carries all of them, so a backlog clears in one pass instead of
// one serialized publication (and one runner wait) per PR.
export async function readyPreviews(files, repository, skip = 0) {
  const prs = [];
  for (let page = 1; ; page++) {
    const batch = await api(`pulls?state=open&base=main&per_page=100&page=${page}`);
    prs.push(...batch);
    if (batch.length < 100) break;
  }
  const candidates = prs.filter((pr) => pr.number !== skip && isCurrentPR(pr, repository, pr.head?.sha));
  if (!candidates.length) return [];
  const runs = (await api("actions/workflows/preview.yml/runs?event=pull_request&status=success&per_page=100")).workflow_runs ?? [];
  const ready = [];
  for (const pr of candidates) {
    if (ready.length >= maxBatch) break;
    const run = runs
      .filter(
        (r) =>
          r.head_sha === pr.head.sha &&
          r.path === ".github/workflows/preview.yml" &&
          r.event === "pull_request" &&
          r.conclusion === "success" &&
          r.head_repository?.full_name === repository,
      )
      .sort((a, b) => b.id - a.id || b.run_attempt - a.run_attempt)[0];
    if (!run) continue;
    const staged = await stagedRevision(files, pr.number);
    if (staged?.head === pr.head.sha && staged.run === run.id && staged.attempt === run.run_attempt) continue;
    ready.push({ pr: pr.number, head: pr.head.sha, run: run.id, attempt: run.run_attempt, url: siteURL(repository, pr.number) });
  }
  return ready;
}

const execFileAsync = promisify(execFile);
async function downloadBuild(entry, dir, repository) {
  await rm(dir, { recursive: true, force: true });
  await execFileAsync("gh", ["run", "download", String(entry.run), "--repo", repository, "--name", "production-build", "--dir", dir], {
    timeout: 120000,
  });
}

async function readBytes(file) {
  if (!file.bytes) {
    const blob = await api(`git/blobs/${file.sha}`);
    if (blob.encoding !== "base64") throw Error("Unsupported Git blob encoding");
    file.bytes = Buffer.from(blob.content, "base64");
  }
  if (gitHash(file.bytes) !== file.sha) throw Error("Git content hash mismatch");
}

async function stageFilesFirst(live, next) {
  await rm(firstDir, { recursive: true, force: true });
  const first = filesFirst(live, next);
  if (!first) return;
  // Most files are the same in both builds: read those once.
  const read = new Map([...next.values()].map((file) => [file.sha, file]));
  for (const [path, entry] of first) {
    const file = read.get(entry.sha) ?? entry;
    await readBytes(file);
    await mkdir(join(firstDir, path, ".."), { recursive: true });
    await writeFile(join(firstDir, path), file.bytes);
  }
  await staticFiles(firstDir);
}

export async function stageSite({ download = downloadBuild, previews = true } = {}) {
  const context = JSON.parse(await readFile(contextFile, "utf8"));
  const previous = await readState();
  let files = previous.files;
  // Production from ci.yml publishes no PR previews: drop any left on the site.
  if (!previews) files = new Map([...files].filter(([p]) => !p.startsWith("pr-preview/")));
  // The queue serializes all mutations. Re-read live PR state to prevent delayed
  // CI completions from reviving closed previews or replacing newer commits.
  for (const number of new Set([...files.keys()].map((p) => /^pr-preview\/pr-(\d+)\//.exec(p)?.[1]).filter(Boolean))) {
    const pr = await api(`pulls/${number}`);
    if (pr.state !== "open" || pr.head?.repo?.full_name !== context.repository || pr.base.ref !== "main") {
      files = new Map([...files].filter(([p]) => !p.startsWith(`pr-preview/pr-${number}/`)));
    }
  }
  if (!context.cleanup) {
    if (context.pr) {
      const pr = await api(`pulls/${context.pr}`);
      if (!isCurrentPR(pr, context.repository, context.head))
        throw Error("PR changed while publication was preparing; rerun its latest CI");
    } else if (previews && (await api("git/ref/heads/main")).object.sha !== context.head)
      throw Error("Main changed while publication was preparing; publish the latest CI");
    else if (!previews && !(await newerThanLive(context.head))) throw Error("The live site moved past this build while it was preparing");
    const incoming = await loadBuild(incomingDir, context);
    files = replaceBuild(files, incoming, context.pr, await previousBuildFiles(files, context.pr));
    if (!context.pr) files = await withCoverageBadge(files, previous.files);
  }
  // Carry every other ready preview along. One that fails to download or
  // validate is left out (its own publication still follows), never fatal.
  const batch = [];
  if (!context.cleanup && previews) {
    for (const entry of await readyPreviews(files, context.repository, context.pr)) {
      try {
        const dir = join(batchDir, `pr-${entry.pr}`);
        await download(entry, dir, context.repository);
        const incoming = await loadBuild(dir, { repository: context.repository, ...entry });
        files = replaceBuild(files, incoming, entry.pr, await previousBuildFiles(files, entry.pr));
        batch.push(entry);
      } catch (error) {
        console.log(`Leaving PR #${entry.pr} to its own publication: ${error.message}`);
      }
    }
  }
  await mkdir("playtest-artifacts", { recursive: true });
  await writeFile(batchFile, JSON.stringify(batch));
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `batch=${JSON.stringify(batch)}\n`);
  if (!files.has("index.html")) throw Error("No production build to publish; run CI on main first");
  await rm(siteDir, { recursive: true, force: true });
  await mkdir(siteDir, { recursive: true });
  const known = new Set([...previous.files.values()].map((f) => f.sha));
  for (const [path, file] of files) {
    await readBytes(file);
    if (!known.has(file.sha)) {
      const blob = await api("git/blobs", { method: "POST", body: { content: file.bytes.toString("base64"), encoding: "base64" } });
      if (blob.sha !== file.sha) throw Error("Git upload hash mismatch");
      known.add(file.sha);
    }
    await mkdir(join(siteDir, path, ".."), { recursive: true });
    await writeFile(join(siteDir, path), file.bytes);
  }
  if (!previews) await stageFilesFirst(previous.files, files);
  // Reapply the aggregate budget after combining multiple independent previews.
  await staticFiles(siteDir);
  const tree = await writeTree(files);
  const commit = await api("git/commits", {
    method: "POST",
    body: {
      message: context.cleanup
        ? "Remove closed PR previews"
        : `Publish ${context.pr ? `PR #${context.pr}` : "production"} ${context.head}${batch.length ? ` with PRs ${batch.map((entry) => `#${entry.pr}`).join(", ")}` : ""}`,
      tree: tree.sha,
      parents: previous.parent ? [previous.parent] : [],
    },
  });
  if (previous.parent) await writeRef(`git/refs/heads/${stateBranch}`, { method: "PATCH", body: { sha: commit.sha, force: false } });
  else await writeRef("git/refs", { method: "POST", body: { ref: `refs/heads/${stateBranch}`, sha: commit.sha } });
  // Their own queued publications see this and leave them to this run's checks.
  for (const entry of batch)
    await status(entry.head, "pending", `Published with ${context.pr ? `PR #${context.pr}` : "production"}; playtesting the preview`);
  await appendFile(
    process.env.GITHUB_STEP_SUMMARY,
    `Published content snapshot: \`${commit.sha}\`\n\n${context.cleanup ? "Closed previews removed." : `[Play ${context.pr ? `PR #${context.pr}` : "production"}](${context.url}) — browser verification follows.`}\n`,
  );
}

// True unless the live production build already contains this commit. Main
// keeps moving while a run builds and checks; publishing any build newer than
// what is live means a burst of merges still ships, instead of every build
// being thrown away for the next one.
async function newerThanLive(head) {
  const live = await stagedRevision((await readState()).files, 0);
  if (!live?.head || !shaPattern.test(live.head)) return true;
  if (live.head === head) return false;
  const compare = await api(`compare/${live.head}...${head}`);
  return compare.status === "ahead";
}

// Someone put an earlier release back (tools/go-back.mjs). A release that began before that, or that starts
// by itself at night, would put the faulty one out again: only a run started by hand since then may.
const wentBack = /^Go back to production [a-f0-9]{40} from [a-f0-9]{40} \(run (\d+)\)/;
export function heldBack(message, { event, run }) {
  const at = Number(wentBack.exec(message ?? "")?.[1]);
  return at > 0 && (event === "schedule" || run < at);
}
export async function releaseHeld(env = process.env) {
  const ref = await api(`git/ref/heads/${stateBranch}`, { missing: true });
  if (!ref) return false;
  const { message } = await api(`git/commits/${ref.object.sha}`);
  return heldBack(message, { event: env.GITHUB_EVENT_NAME, run: Number(env.GITHUB_RUN_ID) });
}
const heldReason = "An earlier release was put back. Once main is mended, start Production deploy by hand";
async function reportHeld() {
  const held = await releaseHeld();
  if (held) console.log(`::notice title=Not deployed::${heldReason}`);
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `held=${held}\n`);
}

// Production publication from inside the CI run that built and checked it
// (ci.yml's publish job). The build artifact is already downloaded to
// incomingDir; it must come from this run and this commit. Its attempt is read
// from the artifact, so re-running only the failed publish still publishes.
export async function resolveCurrentRun(env = process.env) {
  const repository = repositoryName();
  const context = {
    repository,
    pr: 0,
    head: "",
    run: 0,
    attempt: 0,
    publish: false,
    already: false,
    cleanup: false,
    reason: "",
    url: siteURL(repository, 0),
  };
  const manifest = JSON.parse(await readFile(join(incomingDir, "revision.json"), "utf8"));
  if (!shaPattern.test(env.GITHUB_SHA) || manifest.run !== Number(env.GITHUB_RUN_ID) || manifest.head !== env.GITHUB_SHA)
    throw Error("Build artifact is not from this run");
  if (env.GITHUB_REF !== "refs/heads/main") context.reason = "Only main is published";
  else if (await releaseHeld(env)) context.reason = heldReason;
  else if (!(await newerThanLive(env.GITHUB_SHA))) context.reason = "The live site already has this commit or a newer one";
  else Object.assign(context, { head: env.GITHUB_SHA, run: manifest.run, attempt: manifest.attempt, publish: true });
  await mkdir("playtest-artifacts", { recursive: true });
  await writeFile(contextFile, JSON.stringify(context));
  for (const [key, value] of Object.entries(context)) {
    if (env.GITHUB_OUTPUT) await appendFile(env.GITHUB_OUTPUT, `${key}=${value || ""}\n`);
  }
  console.log(JSON.stringify(context));
  return context;
}

export function expectedCI(env = process.env) {
  return {
    ...(env.EXPECTED_CI_RUN ? { run: Number(env.EXPECTED_CI_RUN) } : {}),
    ...(env.EXPECTED_CI_ATTEMPT ? { attempt: Number(env.EXPECTED_CI_ATTEMPT) } : {}),
  };
}

/** Cloudflare's bot detection now and then refuses a GitHub machine every file that is not a plain asset. It says nothing about the site. */
function refusal(response, path) {
  const error = Error(
    `Cloudflare refused this machine ${path} (HTTP 403, cf-mitigated: ${response.headers.get("cf-mitigated") ?? "none"})`,
  );
  error.refused = true;
  return error;
}

export async function readPublishedManifest(base, expected = {}, fetcher = fetch) {
  const url = new URL(base);
  if (
    url.protocol !== "https:" ||
    !url.pathname.endsWith("/") ||
    url.search ||
    url.hash ||
    url.username ||
    url.password ||
    (expected.head !== undefined && !shaPattern.test(expected.head))
  )
    throw Error("Invalid verification target");
  const revisionURL = new URL("revision.json", url);
  if (expected.head) revisionURL.searchParams.set("revision", expected.head);
  if (expected.run !== undefined) revisionURL.searchParams.set("run", expected.run);
  if (expected.attempt !== undefined) revisionURL.searchParams.set("attempt", expected.attempt);
  const response = await fetcher(revisionURL, { cache: "no-store", signal: AbortSignal.timeout(30000) });
  if (response.status === 403) throw refusal(response, "revision.json");
  if (!response.ok) throw Error(`Published revision HTTP ${response.status}`);
  const manifest = await response.json();
  validateBuild(manifest, { ...manifest, ...expected });
  if (!shaPattern.test(manifest.head) || manifest.base !== url.pathname)
    throw Error("Published revision does not match the deployment path");
  if (expected.source !== undefined && manifest.source !== expected.source)
    throw Error("Published merge revision changed during browser verification");
  return manifest;
}

// Pages edges do not all switch to a new deployment at once: minutes after a
// publish, one can still answer with the previous build's manifest. Keep
// asking, with a fresh URL each time so no cached answer is reused, until the
// expected publication appears. A genuinely different publication never
// matches, so it still fails once the attempts run out.
export async function awaitPublishedManifest(
  base,
  expected = {},
  { attempts = 12, wait = () => delay(5000), fetcher = fetch, log = console.log } = {},
) {
  for (let attempt = 1; ; attempt++) {
    const fresh = (url, options) => {
      const u = new URL(url);
      u.searchParams.set("check", `${Date.now()}-${attempt}`);
      return fetcher(u, options);
    };
    try {
      return await readPublishedManifest(base, expected, fresh);
    } catch (error) {
      if (attempt >= attempts || /Invalid verification target/.test(error.message)) throw error;
      log(`Waiting for Pages CDN (${attempt}/${attempts}): ${error.message}`);
      await wait();
    }
  }
}

// The live check confirms at the start that the site serves its own build,
// then plays it. If a newer production run publishes while it plays (merges
// in a burst), the closing check sees that newer build instead. That is not a
// failure of this build: say which run replaced it and pass.
export async function newerPublication(base, expected, fetcher = fetch) {
  const url = new URL("revision.json", base);
  url.searchParams.set("check", String(Date.now()));
  const response = await fetcher(url, { cache: "no-store", signal: AbortSignal.timeout(30000) });
  if (!response.ok) return null;
  const live = await response.json();
  const newer =
    live?.repository === repositoryName() &&
    live.pr === 0 &&
    Number.isSafeInteger(live.run) &&
    live.run > expected.run &&
    live.head !== expected.head;
  return newer ? live : null;
}

// bellummagnum.com sits behind Cloudflare, whose bot detection appends one
// inline script, `window.__CF$cv$params=…`, just before </body> of every HTML
// page it serves. That is the edge's addition, not a stale build: take off
// exactly that one script (and nothing else) before comparing an HTML page's
// hash. Any other difference still fails.
const edgeInjection = /<script>window\.__CF\$cv\$params=\{[^<]*\}\)\(\);<\/script>(<\/body>)/;
export function withoutEdgeInjection(path, bytes) {
  if (!path.endsWith(".html")) return bytes;
  const text = bytes.toString("utf8");
  const stripped = text.replace(edgeInjection, "$1");
  return stripped === text ? bytes : Buffer.from(stripped, "utf8");
}

export async function verifyPublished(base, head, pr, fetcher = fetch, build = {}) {
  if (!shaPattern.test(head)) throw Error("Invalid verification target");
  const url = new URL(base);
  const manifest = await readPublishedManifest(base, { repository: repositoryName(), head, pr, ...build }, fetcher);
  for (const [path, hash] of Object.entries(manifest.files)) {
    const asset = await fetcher(new URL(path, url), { cache: "no-store", signal: AbortSignal.timeout(30000) });
    if (asset.status === 403) throw refusal(asset, path);
    if (!asset.ok) throw Error(`Published asset missing or stale: ${path}`);
    const bytes = Buffer.from(await asset.arrayBuffer());
    if (digest(bytes) !== hash && digest(withoutEdgeInjection(path, bytes)) !== hash)
      throw Error(`Published asset missing or stale: ${path}`);
  }
  console.log(`Verified ${Object.keys(manifest.files).length} published files for ${head}`);
}

// Cloudflare took over a minute to put a new site on every edge on 2026-12-25,
// and answered from the old and the new by turns until then. Three minutes.
export async function verifyWithRetry({ check = verifyLive, wait = delay } = {}) {
  let refused = 0;
  for (let attempt = 0; ; attempt++) {
    try {
      return await check();
    } catch (error) {
      refused = error.refused ? refused + 1 : 0;
      // A machine that is refused for half a minute stays refused.
      if (attempt === 35 || refused === 6) throw error;
      console.log(`Waiting for Pages CDN: ${error.message}`);
      await wait(5000);
    }
  }
}

function verifyLive() {
  return verifyPublished(
    process.env.REVIEW_BASE_URL,
    process.env.EXPECTED_HEAD_SHA,
    Number(process.env.EXPECTED_PR_NUMBER),
    fetch,
    expectedCI(),
  );
}

/**
 * The deploy job's own look. Refused by Cloudflare's bot detection it can't
 * tell, and leaves it to the solo live test, which reads every file again from
 * another machine and fails if it can't. Anything else wrong still fails here.
 */
export async function verifyDeployed(options) {
  try {
    await verifyWithRetry(options);
  } catch (error) {
    if (!error.refused) throw error;
    console.log(`::warning::${error.message}. The solo live test checks every file from another machine.`);
  }
}

/** Ends once every file has answered at every look for `quiet` ms; after `longest` it gives up, as the page itself retries. */
export async function settleFiles(urls, { fetcher = fetch, wait = delay, now = Date.now, quiet = 120000, longest = 360000 } = {}) {
  const began = now();
  let since = began;
  for (;;) {
    const there = await Promise.all(
      urls.map((url) =>
        fetcher(url, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(30000) }).then(
          // 403: this machine is refused, not the file missing (refusal above).
          (r) => r.ok || r.status === 403,
          () => false,
        ),
      ),
    );
    const missing = there.filter((ok) => !ok).length;
    if (missing) {
      console.log(`${missing} of ${urls.length} new files are not everywhere yet`);
      since = now();
    } else if (now() - since >= quiet) return true;
    if (now() - began >= longest) return false;
    await wait(5000);
  }
}

async function awaitNewFiles() {
  const files = [...(await staticFiles(incomingDir)).keys()].filter((path) => path.startsWith("assets/"));
  const settled = await settleFiles(files.map((path) => new URL(path, process.env.REVIEW_BASE_URL)));
  if (settled) console.log(`All ${files.length} files of the new build have answered for two minutes`);
  else console.log("::warning::Some files of the new build still go missing; the page goes up anyway and waits for them itself.");
}

// After a failed live test: did a newer run deploy while it played? Deploys take
// turns but the live tests after them don't, so in a burst of merges the site can
// change under a test. The newer run plays its own tests on what is live now.
export async function overtakenBy(base, run, fetcher = fetch) {
  const manifest = await readPublishedManifest(base, {}, (url, options) => {
    url.searchParams.set("now", String(Date.now()));
    return fetcher(url, options);
  });
  return manifest.run > run ? manifest : null;
}

async function reportOvertaken() {
  const newer = await overtakenBy(process.env.REVIEW_BASE_URL, expectedCI().run);
  if (!newer) throw Error("The live test failed on this run's own build");
  console.log(
    `::notice title=A newer deploy took over::Run ${newer.run} put ${newer.head.slice(0, 7)} live during this test and tests it itself.`,
  );
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, "overtaken=true\n");
}

async function verifyCleanup() {
  const root = siteURL(repositoryName(), 0),
    preview = process.env.REVIEW_BASE_URL;
  for (let attempt = 0; ; attempt++) {
    try {
      const production = await fetch(root, { cache: "no-store", signal: AbortSignal.timeout(30000) });
      if (!production.ok) throw Error(`Production unavailable after cleanup: HTTP ${production.status}`);
      if (Number(process.env.EXPECTED_PR_NUMBER)) {
        const removed = await fetch(`${preview}?cleanup=${process.env.GITHUB_RUN_ID}`, {
          cache: "no-store",
          signal: AbortSignal.timeout(30000),
        });
        if (removed.status !== 404) throw Error(`Closed preview still available: HTTP ${removed.status}`);
      }
      return;
    } catch (error) {
      if (attempt === 11) throw error;
      console.log(`Waiting for cleanup: ${error.message}`);
      await delay(5000);
    }
  }
}

export async function reportPreview(env = process.env) {
  const prNumber = Number(env.PREVIEW_PR),
    head = env.PREVIEW_HEAD;
  if (!Number.isSafeInteger(prNumber) || prNumber < 1) throw Error("Invalid PR number");
  const pr = await api(`pulls/${prNumber}`),
    cleanup = env.PREVIEW_CLEANUP === "true";
  if (cleanup ? pr.state === "open" : !isCurrentPR(pr, repositoryName(), head)) return;
  if (!cleanup && env.PREVIEW_STAGED === "true") {
    // The Pages snapshot may have been replaced while a read-only Chrome job
    // ran. A new CI attempt can supersede it even at the same PR head SHA.
    const file = await api(`contents/pr-preview/pr-${prNumber}/revision.json?ref=${stateBranch}`, { missing: true });
    if (!file) return;
    if (file.encoding !== "base64") throw Error("Invalid published revision encoding");
    const manifest = JSON.parse(Buffer.from(file.content, "base64").toString());
    const { run, attempt } = expectedCI(env);
    if (manifest.head !== head || manifest.run !== run || manifest.attempt !== attempt) return;
  }
  const ready = env.PUBLISH_RESULT === "success" && env.VERIFY_RESULT === "success";
  const runURL = `https://github.com/${repositoryName()}/actions/runs/${env.GITHUB_RUN_ID}`;
  const url = siteURL(repositoryName(), prNumber);
  if (url !== env.PREVIEW_URL) throw Error("Unexpected preview link");
  if (!cleanup)
    await status(
      head,
      ready ? "success" : "failure",
      ready ? "Playable preview passed deployed asset and browser checks" : "Preview not ready; see publication and browser checks",
    );
  const text = cleanup
    ? ready
      ? "This PR is closed; its playable preview has been removed."
      : `Preview cleanup failed. [Publication log](${runURL}).`
    : ready
      ? `**[Play this PR](${url})**\n\nRevision: \`${head}\`. Deployed asset hashes and the deployed browser combat check passed. Tests run in CI alongside; the \`checks-passed\` check shows their result. Map renders run on main, or on this PR with the \`render-maps\` label.\n\n[Browser screenshots and deployment log](${runURL}). New commits update this link; closing the PR removes the preview.`
      : `The preview is **not ready for the latest revision** (\`${head}\`). ${env.PREVIEW_REASON || "Publication or deployed browser verification failed."}\n\n[Check the publication log](${runURL}). An older version may still be visible at the preview URL.`;
  let comment;
  for (let page = 1; ; page++) {
    const comments = await api(`issues/${prNumber}/comments?per_page=100&page=${page}`);
    comment = comments.find((c) => c.user?.login === "github-actions[bot]" && c.body.includes(marker)) ?? comment;
    if (comments.length < 100) break;
  }
  await api(comment ? `issues/comments/${comment.id}` : `issues/${prNumber}/comments`, {
    method: comment ? "PATCH" : "POST",
    body: { body: `${marker}\n${text}` },
  });
}

// Reports each preview a publication carried along, from its verify-batch job:
// a PR whose browser check passed left a batch-verified/pr-<n> marker.
export async function reportBatch(env = process.env, verifiedDir = "playtest-artifacts/batch-verified") {
  const batch = JSON.parse(env.BATCH || "[]"),
    failures = [];
  for (const entry of batch) {
    let verified = false;
    try {
      await lstat(join(verifiedDir, `pr-${Number(entry.pr)}`));
      verified = true;
    } catch {}
    try {
      await reportPreview({
        ...env,
        PREVIEW_PR: String(entry.pr),
        PREVIEW_HEAD: entry.head,
        PREVIEW_URL: entry.url,
        PREVIEW_REASON: "",
        PREVIEW_CLEANUP: "false",
        PREVIEW_STAGED: "true",
        EXPECTED_CI_RUN: String(entry.run),
        EXPECTED_CI_ATTEMPT: String(entry.attempt),
        PUBLISH_RESULT: "success",
        VERIFY_RESULT: verified ? "success" : "failure",
      });
    } catch (error) {
      failures.push(`PR #${entry.pr}: ${error.message}`);
    }
  }
  if (failures.length) throw Error(`Batch report failed: ${failures.join("; ")}`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const command = process.argv[2];
  const commands = {
    stamp,
    resolve: resolveContext,
    "resolve-current": () => resolveCurrentRun(),
    stage: stageSite,
    held: reportHeld,
    "stage-production": () => stageSite({ previews: false }),
    "await-files": awaitNewFiles,
    verify: () => verifyWithRetry(),
    "verify-deployed": () => verifyDeployed(),
    "verify-cleanup": verifyCleanup,
    overtaken: reportOvertaken,
    report: () => reportPreview(),
    "report-batch": () => reportBatch(),
  };
  if (!commands[command])
    throw Error(
      "Expected stamp, resolve, resolve-current, held, stage, stage-production, await-files, verify, verify-deployed, verify-cleanup, overtaken, report or report-batch",
    );
  await commands[command]();
}
