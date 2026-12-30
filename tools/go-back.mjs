// The quick way back: puts an earlier release's website, live Worker and battle
// servers live again (.github/workflows/go-back.yml, docs/DEPLOY.md).
//
// Every release's files are a commit on the pages-content branch, checked when
// it went out, so nothing is built or tested again here. The Worker and the
// battle servers are bundled from that release's own source.
//
//   node tools/go-back.mjs resolve            which release, from TARGET (blank = the one before the live one)
//   node tools/go-back.mjs stage              its files, from the checkouts ./back-files and ./live-files
//   node tools/go-back.mjs storage            fits the checkout ./back to storage added since that release
//   node tools/go-back.mjs settle             waits for files that weren't live
import { appendFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  api,
  coverageBadgePath,
  filesFirst,
  gitHash,
  readState,
  replaceBuild,
  safePath,
  settleFiles,
  siteURL,
  stagedRevision,
  stateBranch,
  validateBuild,
  writeRef,
} from "./pages-preview.mjs";

const published = /^(Publish|Go back to) production ([a-f0-9]{40})/;
const siteDir = "playtest-artifacts/pages-site",
  firstDir = "playtest-artifacts/pages-first";

/** The releases on the pages-content branch, newest first; `back` for one that was put back rather than new. */
export function releases(commits) {
  return commits.flatMap(({ sha, commit }) => {
    const [, how, head] = published.exec(commit.message) ?? [];
    return head ? [{ snapshot: sha, head, back: how !== "Publish" }] : [];
  });
}

/** The release to put back: the one named by commit (its first 7 letters or more), or the one that was live before this one came out. */
export function pick(list, live, wanted = "") {
  const out = list.filter((r) => !r.back);
  if (wanted) {
    const found = out.find((r) => r.head.startsWith(wanted));
    if (!found) throw Error(`No release ${wanted} among the last ${out.length}`);
    if (found.head === live) throw Error(`${wanted} is live already`);
    return found;
  }
  const at = out.findIndex((r) => r.head === live);
  const before = at < 0 ? undefined : out.slice(at + 1).find((r) => r.head !== live);
  if (!before) throw Error("No release before the live one is known");
  return before;
}

/** A wrangler.jsonc as an object. */
export function readConfig(text) {
  const bare = text.replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "$1").replace(/,(\s*[\]}])/g, "$1");
  return JSON.parse(bare);
}

/**
 * Storage classes the live version added since. Cloudflare keeps what they hold only while the Worker still
 * has them, so the older one gets each as an empty shell. Anything but an addition can't be undone.
 */
export function addedClasses(older, live) {
  const [had, has] = [older.migrations ?? [], live.migrations ?? []];
  if (had.some((m, i) => JSON.stringify(m) !== JSON.stringify(has[i])))
    throw Error("The storage of the two versions has no common start: mend main and release that instead");
  return has.slice(had.length).flatMap((step) => {
    const { tag, new_sqlite_classes: added, ...other } = step;
    if (!tag || !added || Object.keys(other).length)
      throw Error(`Storage step ${tag} changed or removed something: mend main and release that instead`);
    return added;
  });
}

/** The older version's wrangler.jsonc and entry with those shells, or null when it needs none. */
export function withShells(olderText, live) {
  const older = readConfig(olderText),
    added = addedClasses(older, live);
  if (!added.length) return null;
  const config = olderText
    .replace(/"main":\s*"[^"]+"/, '"main": "./back-entry.ts"')
    .replace(/"migrations":\s*\[[\s\S]*?\n {2}\]/, `"migrations": ${JSON.stringify(live.migrations)}`);
  const now = readConfig(config);
  if (now.main !== "./back-entry.ts" || JSON.stringify(now.migrations) !== JSON.stringify(live.migrations))
    throw Error("Could not fit the older wrangler.jsonc");
  const from = JSON.stringify(older.main.replace(/\.ts$/, ""));
  const entry = `import { DurableObject } from "cloudflare:workers";
export * from ${from};
export { default } from ${from};
// Storage of the version we went back from. An alarm set there waits for it to return.
class Shell extends DurableObject {
  async alarm() {
    await this.ctx.storage.setAlarm(Date.now() + 3_600_000);
  }
}
${added.map((name) => `export class ${name} extends Shell {}`).join("\n")}
`;
  return { config, entry, added };
}

const output = async (values) => {
  const lines = Object.entries(values).map(([key, value]) => `${key}=${value}\n`);
  console.log(lines.join("").trim());
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, lines.join(""));
};

async function resolveTarget() {
  const wanted = (process.env.TARGET ?? "").trim().toLowerCase();
  if (wanted && !/^[a-f0-9]{7,40}$/.test(wanted)) throw Error("Name the release by its commit, as in the game's corner, or leave it blank");
  const live = await stagedRevision((await readState()).files, 0);
  if (!live) throw Error("What is live can't be read");
  const list = releases(await api(`commits?sha=${stateBranch}&per_page=100`));
  const target = pick(list, live.head, wanted);
  const file = await api(`contents/revision.json?ref=${target.snapshot}`);
  const revision = JSON.parse(Buffer.from(file.content, "base64").toString());
  if (revision.head !== target.head) throw Error("That release's record names another commit");
  await output({
    head: target.head,
    snapshot: target.snapshot,
    from: live.head,
    live_snapshot: (await readState()).parent,
    run: revision.run,
    attempt: revision.attempt,
    url: siteURL(process.env.GITHUB_REPOSITORY, 0),
  });
}

/** A release's own files, each checked against the hash it went out with. */
export async function releaseFiles(dir, { repository, head }) {
  const text = await readFile(join(dir, "revision.json"));
  const revision = JSON.parse(text.toString());
  validateBuild(revision, { repository, head, pr: 0, run: revision.run, attempt: revision.attempt });
  const files = new Map([["revision.json", { bytes: text, sha: gitHash(text) }]]);
  for (const [path, hash] of Object.entries(revision.files)) {
    const bytes = await readFile(join(dir, safePath(path)));
    if (createHash("sha256").update(bytes).digest("hex") !== hash) throw Error(`Asset hash mismatch: ${path}`);
    files.set(path, { bytes, sha: gitHash(bytes) });
  }
  return files;
}

async function lay(dir, files, liveDir) {
  await rm(dir, { recursive: true, force: true });
  for (const [path, file] of files) {
    file.bytes ??= await readFile(join(liveDir, safePath(path)));
    if (gitHash(file.bytes) !== file.sha) throw Error(`Not the live file: ${path}`);
    await mkdir(dirname(join(dir, path)), { recursive: true });
    await writeFile(join(dir, path), file.bytes);
  }
}

async function stage() {
  const { GITHUB_REPOSITORY: repository, HEAD: head, FROM: from, URL: url } = process.env;
  const rehearse = process.env.REHEARSE === "true";
  const live = await readState();
  const revision = await stagedRevision(live.files, 0);
  if (revision?.head !== from) throw Error(`The live site moved on to ${revision?.head} meanwhile; start again`);
  const back = await releaseFiles("back-files", { repository, head });
  // The version we leave keeps its files for the tabs still open on it.
  const files = replaceBuild(live.files, back, 0, Object.keys(revision.files));
  if (live.files.has(coverageBadgePath)) files.set(coverageBadgePath, live.files.get(coverageBadgePath));
  await lay(siteDir, files, "live-files");
  // Files the live site no longer has go up first, as in a release; usually there are none.
  const assets = [...back.keys()].filter((path) => path.startsWith("assets/"));
  const there = await Promise.all(
    assets.map((path) =>
      fetch(new URL(path, url), { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(30000) }).then(
        (r) => r.ok || r.status === 403,
        () => false,
      ),
    ),
  );
  const missing = assets.filter((_, i) => !there[i]);
  console.log(`${files.size} files; ${missing.length} of ${assets.length} are not live any more`);
  await rm(firstDir, { recursive: true, force: true });
  if (missing.length) {
    await lay(firstDir, filesFirst(live.files, files), "live-files");
    await writeFile("playtest-artifacts/missing.json", JSON.stringify(missing));
  }
  if (rehearse) return;
  const tree = await api("git/trees", {
    method: "POST",
    body: { tree: [...files].map(([path, file]) => ({ path, mode: "100644", type: "blob", sha: file.sha })) },
  });
  const commit = await api("git/commits", {
    method: "POST",
    body: {
      message: `Go back to production ${head} from ${from} (run ${process.env.GITHUB_RUN_ID})`,
      tree: tree.sha,
      parents: [live.parent],
    },
  });
  await writeRef(`git/refs/heads/${stateBranch}`, { method: "PATCH", body: { sha: commit.sha, force: false } });
}

async function storage() {
  for (const dir of ["worker", "worker/battles"]) {
    const path = join("back", dir, "wrangler.jsonc");
    const file = await api(`contents/${dir}/wrangler.jsonc?ref=${process.env.FROM}`);
    const fitted = withShells(await readFile(path, "utf8"), readConfig(Buffer.from(file.content, "base64").toString()));
    if (!fitted) continue;
    await writeFile(path, fitted.config);
    await writeFile(join("back", dir, "back-entry.ts"), fitted.entry);
    console.log(`${dir}: keeps the storage of ${fitted.added.join(", ")}, which that release didn't have`);
  }
}

async function settle() {
  const missing = JSON.parse(await readFile("playtest-artifacts/missing.json", "utf8"));
  // Shorter than a release waits: the page is broken for players meanwhile.
  const there = await settleFiles(
    missing.map((path) => new URL(path, process.env.URL)),
    { quiet: 20_000, longest: 90_000 },
  );
  if (!there) console.log("::warning::Some files still go missing; the page goes back anyway and waits for them itself.");
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const run = { resolve: resolveTarget, stage, storage, settle }[process.argv[2]];
  if (!run) throw Error("Expected resolve, stage, storage or settle");
  await run();
}
