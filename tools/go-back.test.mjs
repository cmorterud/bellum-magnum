import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { addedClasses, pick, readConfig, releaseFiles, releases, withShells } from "./go-back.mjs";
import { heldBack } from "./pages-preview.mjs";

const [a, b, c] = ["a", "b", "c"].map((x) => x.repeat(40));
const commits = (...messages) => messages.map((message, i) => ({ sha: String(i), commit: { message } }));
const back = (to, from, run = 50) => `Go back to production ${to} from ${from} (run ${run})`;

test("goes to the release before, and from there to the one before that", () => {
  const list = releases(
    commits(`Publish production ${c}`, `Publish production ${b}`, "Remove closed PR previews", `Publish production ${a}`),
  );
  assert.equal(pick(list, c).head, b);
  const again = releases(commits(back(b, c), `Publish production ${c}`, `Publish production ${b}`, `Publish production ${a}`));
  assert.equal(pick(again, b).head, a);
  assert.equal(pick(again, b, c.slice(0, 7)).head, c);
  assert.throws(() => pick(again, b, b.slice(0, 7)), /live already/);
  assert.throws(() => pick(again, b, "1234567"), /No release/);
  assert.throws(() => pick(again, a), /No release before/);
});

test("the nightly release and one begun before going back wait; one started by hand since then doesn't", () => {
  assert.equal(heldBack(back(a, b, 50), { event: "schedule", run: 60 }), true);
  assert.equal(heldBack(back(a, b, 50), { event: "workflow_dispatch", run: 40 }), true);
  assert.equal(heldBack(back(a, b, 50), { event: "workflow_dispatch", run: 60 }), false);
  assert.equal(heldBack(`Publish production ${a}`, { event: "schedule", run: 60 }), false);
});

const live = readFileSync(new URL("../worker/wrangler.jsonc", import.meta.url), "utf8");
test("an older version keeps storage added since as shells, and refuses what can't be undone", () => {
  const now = readConfig(live);
  assert.equal(withShells(live, now), null);
  const last = now.migrations.at(-1);
  const older = live.replace(new RegExp(`,\\s*\\{ "tag": "${last.tag}"[^\\n]*`), "");
  assert.equal(readConfig(older).migrations.length, now.migrations.length - 1);
  const fitted = withShells(older, now);
  assert.deepEqual(fitted.added, last.new_sqlite_classes);
  assert.deepEqual(readConfig(fitted.config).migrations, now.migrations);
  assert.match(fitted.entry, new RegExp(`export class ${last.new_sqlite_classes[0]} extends Shell`));
  assert.match(fitted.entry, /export \* from ".\/coop"/);
  assert.match(fitted.config, /^.*"binding": "BATTLES".*$/m);
  assert.throws(() => addedClasses(now, { migrations: [...now.migrations, { tag: "x", deleted_classes: ["WarOffice"] }] }), /mend main/);
  assert.throws(() => addedClasses(now, { migrations: now.migrations.slice(1) }), /common start/);
});

test("reads comments and links in a wrangler.jsonc", () => {
  assert.deepEqual(readConfig('{ // note\n "url": "https://x.y/*", /* more */ "a": [1, 2,], }'), { url: "https://x.y/*", a: [1, 2] });
});

test("takes a release's own files only, each as it went out", async () => {
  const dir = await mkdtemp(join(tmpdir(), "go-back-"));
  await mkdir(join(dir, "assets"));
  await writeFile(join(dir, "index.html"), "page");
  await writeFile(join(dir, "assets/old.js"), "from the release before");
  const files = { "index.html": createHash("sha256").update("page").digest("hex") };
  const revision = { version: 1, repository: "o/r", source: a, head: a, pr: 0, run: 1, attempt: 1, base: "/", files };
  await writeFile(join(dir, "revision.json"), JSON.stringify(revision));
  assert.deepEqual([...(await releaseFiles(dir, { repository: "o/r", head: a })).keys()], ["revision.json", "index.html"]);
  await writeFile(join(dir, "index.html"), "changed");
  await assert.rejects(releaseFiles(dir, { repository: "o/r", head: a }), /hash mismatch/);
});

test("going back deploys with the settings a release does", () => {
  const read = (name) => readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), "utf8");
  const settings = (text) =>
    [...text.matchAll(/--var "[^"]+"|--old-asset-ttl \d+|(?:COOP_(?!URL)|CLOUDFLARE_)\w+: \$\{\{.*\}\}/g)]
      .map((m) => m[0].replace("GITHUB_SHA", "BUILD"))
      .sort();
  const ci = read("ci.yml");
  const deploys = ci.slice(ci.indexOf("  battles:\n"), ci.indexOf("  live-check:\n"));
  assert.deepEqual([...new Set(settings(read("go-back.yml")))], [...new Set(settings(deploys))]);
});
