import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink, link } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import {
  basePath,
  safePath,
  staticFiles,
  gitHash,
  stamp,
  validateBuild,
  isCurrentPR,
  replaceBuild,
  verifyPublished,
  withoutEdgeInjection,
  overtakenBy,
  readPublishedManifest,
  awaitPublishedManifest,
  resolveContext,
  filesFirst,
  settleFiles,
  verifyDeployed,
  verifyWithRetry,
  stageSite,
  api,
  writeRef,
  writeTree,
  reportPreview,
  reportBatch,
  readyPreviews,
  coverageBadge,
  coverageBadgePath,
  newerPublication,
} from "./pages-preview.mjs";

const repository = "cmorterud/bellum-magnum",
  head = "a".repeat(40),
  source = "b".repeat(40);
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const manifest = () => ({
  version: 1,
  repository,
  head,
  source,
  pr: 42,
  run: 123,
  attempt: 1,
  base: "/pr-preview/pr-42/",
  files: { "index.html": hash("game") },
});
const context = () => ({ repository, head, pr: 42, run: 123, attempt: 1 });
async function temporary(fn) {
  const root = await mkdtemp(join(tmpdir(), "sector-pages-test-"));
  try {
    return await fn(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("production and numbered previews get independent asset bases", () => {
  assert.equal(basePath(repository), "/");
  assert.equal(basePath(repository, 42), "/pr-preview/pr-42/");
  for (const pr of [-1, 0.5, "42", NaN]) assert.throws(() => basePath(repository, pr));
  assert.throws(() => basePath("owner/repo/../other", 42));
});

test("static paths reject traversal, credentials, executable hooks and hidden content", () => {
  for (const path of [
    "../index.html",
    "/index.html",
    "assets/../../index.html",
    ".git/config",
    ".github/workflows/publish.yml",
    "assets/.env",
    "a//b.js",
    "assets\\file.js",
    "https://evil.example/a.js",
    "a.sh",
    "a.js?x",
    "a.js\nindex.html",
  ]) {
    assert.throws(() => safePath(path), path);
  }
  assert.equal(safePath("models/README.md"), "models/README.md");
  assert.equal(safePath("assets/index-Abc_123.js"), "assets/index-Abc_123.js");
  assert.equal(safePath("manifest.webmanifest"), "manifest.webmanifest");
  // The landing page's clips of the game (src/landing-clips.ts).
  assert.equal(safePath("clips/gameplay.mp4"), "clips/gameplay.mp4");
});

test("publishing a PR preserves production and sibling previews and deletes obsolete PR assets", () => {
  const existing = new Map([
    ["index.html", "production"],
    ["assets/main.js", "main"],
    ["pr-preview/pr-42/index.html", "old"],
    ["pr-preview/pr-42/assets/old.js", "obsolete"],
    ["pr-preview/pr-43/index.html", "sibling"],
  ]);
  const next = replaceBuild(
    existing,
    new Map([
      ["index.html", "new"],
      ["assets/new.js", "new-js"],
    ]),
    42,
  );
  assert.equal(next.get("index.html"), "production");
  assert.equal(next.get("assets/main.js"), "main");
  assert.equal(next.get("pr-preview/pr-43/index.html"), "sibling");
  assert.equal(next.get("pr-preview/pr-42/index.html"), "new");
  assert.equal(next.has("pr-preview/pr-42/assets/old.js"), false);
  assert.equal(existing.get("pr-preview/pr-42/index.html"), "old");
});

test("production replacement preserves every PR while dropping old production assets", () => {
  const existing = new Map([
    ["index.html", "old"],
    ["assets/old.js", "obsolete"],
    ["pr-preview/pr-42/index.html", "preview"],
  ]);
  const next = replaceBuild(
    existing,
    new Map([
      ["index.html", "new"],
      ["assets/main.js", "new-js"],
    ]),
    0,
  );
  assert.equal(next.get("index.html"), "new");
  assert.equal(next.has("assets/old.js"), false);
  assert.equal(next.get("pr-preview/pr-42/index.html"), "preview");
});

test("a build cannot overwrite sibling previews or bootstrap a production-less site", () => {
  const existing = new Map([["index.html", "production"]]);
  assert.throws(() => replaceBuild(existing, new Map([["pr-preview/pr-43/index.html", "bad"]]), 42));
  assert.throws(() => replaceBuild(new Map(), new Map([["index.html", "preview"]]), 42));
});

test("only an open same-repository PR at the tested head targeting main is current", () => {
  const pr = {
    state: "open",
    head: { sha: head, repo: { full_name: repository } },
    base: { ref: "main", repo: { full_name: repository } },
  };
  assert.equal(isCurrentPR(pr, repository, head), true);
  assert.equal(isCurrentPR({ ...pr, state: "closed" }, repository, head), false);
  assert.equal(isCurrentPR(pr, repository, source), false);
  assert.equal(isCurrentPR({ ...pr, head: { ...pr.head, repo: { full_name: "someone/fork" } } }, repository, head), false);
  assert.equal(isCurrentPR({ ...pr, base: { ...pr.base, ref: "other" } }, repository, head), false);
  assert.equal(isCurrentPR({ ...pr, base: { ...pr.base, repo: { full_name: "someone/other" } } }, repository, head), false);
});

test("manifest must match the exact run, attempt, PR, repository, revision and base", () => {
  assert.doesNotThrow(() => validateBuild(manifest(), context()));
  for (const change of [
    { version: 2 },
    { head: source },
    { repository: "someone/fork" },
    { pr: 43 },
    { run: 122 },
    { attempt: 2 },
    { source: "not-a-sha" },
    { base: "/" },
    { files: {} },
    { files: { "../index.html": hash("bad") } },
    { files: { "pr-preview/pr-43/index.html": hash("bad") } },
    { files: { "revision.json": hash("bad") } },
  ]) {
    assert.throws(() => validateBuild({ ...manifest(), ...change }, context()), JSON.stringify(change));
  }
});

test("static collection rejects symlinks, hard links and hidden empty directories", async () => {
  await temporary(async (root) => {
    await writeFile(join(root, "index.html"), "game");
    await symlink(join(root, "index.html"), join(root, "linked.html"));
    await assert.rejects(staticFiles(root), /regular static file/);
    await rm(join(root, "linked.html"));
    await link(join(root, "index.html"), join(root, "linked.html"));
    await assert.rejects(staticFiles(root), /Linked/);
    await rm(join(root, "linked.html"));
    await mkdir(join(root, ".github"));
    await assert.rejects(staticFiles(root), /Unsafe/);
  });
});

test("stamp records the tested merge SHA, PR head and hashes without executing JS", async () => {
  await temporary(async (root) => {
    await writeFile(join(root, "index.html"), '<script src="/pr-preview/pr-42/assets/main.js"></script>');
    await mkdir(join(root, "assets"));
    await writeFile(join(root, "assets/main.js"), 'throw Error("must never run in publisher")');
    const env = {
      GITHUB_EVENT_NAME: "pull_request",
      GITHUB_REPOSITORY: repository,
      GITHUB_SHA: source,
      GITHUB_RUN_ID: "123",
      GITHUB_RUN_ATTEMPT: "1",
      PAGES_BASE_PATH: "/pr-preview/pr-42/",
    };
    const result = await stamp(root, env, { number: 42, pull_request: { head: { sha: head } } });
    validateBuild(result, context());
    assert.equal(result.source, source);
    assert.equal(result.files["assets/main.js"], hash('throw Error("must never run in publisher")'));
    assert.equal(result.files["revision.json"], undefined);
    assert.deepEqual(JSON.parse(await readFile(join(root, "revision.json"), "utf8")), result);
    await assert.rejects(stamp(root, { ...env, PAGES_BASE_PATH: "/" }, { number: 42, pull_request: { head: { sha: head } } }));
  });
});

test("Git blob identity uses the Git header and content bytes", () => {
  assert.equal(gitHash(Buffer.from("hello\n")), "ce013625030ba8dba906f756967f9e9ca394464a");
});

test("a failed live test counts as overtaken only when a newer run is live", async () => {
  const original = process.env.GITHUB_REPOSITORY;
  process.env.GITHUB_REPOSITORY = repository;
  try {
    // manifest() is run 123's.
    const base = "https://example.com/pr-preview/pr-42/",
      live = async (url) => new Response(url.searchParams.has("now") ? JSON.stringify(manifest()) : "", { status: 200 });
    assert.equal((await overtakenBy(base, 122, live)).run, 123);
    assert.equal(await overtakenBy(base, 123, live), null);
    assert.equal(await overtakenBy(base, 124, live), null);
    await assert.rejects(
      overtakenBy(base, 122, async () => new Response("", { status: 503 })),
      /HTTP 503/,
    );
  } finally {
    if (original === undefined) delete process.env.GITHUB_REPOSITORY;
    else process.env.GITHUB_REPOSITORY = original;
  }
});

test("deployed verification rejects stale revisions and altered/missing assets", async () => {
  const original = process.env.GITHUB_REPOSITORY;
  process.env.GITHUB_REPOSITORY = repository;
  try {
    const base = "https://example.com/pr-preview/pr-42/";
    let calls = [];
    const fetcher = async (url) => {
      calls.push(url.href);
      return new Response(url.pathname.endsWith("revision.json") ? JSON.stringify(manifest()) : "game");
    };
    await verifyPublished(base, head, 42, fetcher);
    assert.equal(calls[1], base + "index.html");
    await assert.rejects(verifyPublished(base, source, 42, fetcher), /provenance/);
    await assert.rejects(verifyPublished(base, head, 43, fetcher), /provenance/);
    await verifyPublished(base, head, 42, fetcher, { run: 123, attempt: 1 });
    await assert.rejects(verifyPublished(base, head, 42, fetcher, { run: 123, attempt: 2 }), /provenance/);
    await assert.rejects(verifyPublished(base, head, 42, fetcher, { run: 122, attempt: 1 }), /provenance/);
    await assert.rejects(readPublishedManifest(base, { head, source: head, run: 123, attempt: 1 }, fetcher), /merge revision changed/);
    const altered = async (url) => new Response(url.pathname.endsWith("revision.json") ? JSON.stringify(manifest()) : "changed");
    await assert.rejects(verifyPublished(base, head, 42, altered), /missing or stale/);
    await assert.rejects(
      verifyPublished(base, head, 42, async () => new Response("", { status: 404 })),
      /HTTP 404/,
    );
    await assert.rejects(verifyPublished("https://example.com/?redirect=evil", head, 42, fetcher), /Invalid verification/);
  } finally {
    if (original === undefined) delete process.env.GITHUB_REPOSITORY;
    else process.env.GITHUB_REPOSITORY = original;
  }
});

test("a completed browser replay cannot report after a newer publication at the same PR head", async () => {
  const oldFetch = globalThis.fetch;
  const settings = {
    GITHUB_REPOSITORY: repository,
    GITHUB_RUN_ID: "456",
    GH_TOKEN: "fake-test-token",
    PAGES_SITE_URL: "https://example.com/",
    PREVIEW_PR: "42",
    PREVIEW_HEAD: head,
    PREVIEW_URL: "https://example.com/pr-preview/pr-42/",
    PREVIEW_CLEANUP: "false",
    PREVIEW_STAGED: "true",
    EXPECTED_CI_RUN: "123",
    EXPECTED_CI_ATTEMPT: "1",
    PUBLISH_RESULT: "success",
    VERIFY_RESULT: "success",
  };
  const oldEnv = Object.fromEntries(Object.keys(settings).map((key) => [key, process.env[key]]));
  Object.assign(process.env, settings);
  try {
    for (const attempt of [2, 1]) {
      const writes = [];
      globalThis.fetch = async (url, options) => {
        const path = String(url).split(`/repos/${repository}/`)[1];
        if (options.method !== "GET") writes.push(JSON.parse(options.body));
        if (path === "pulls/42")
          return Response.json({
            state: "open",
            head: { sha: head, repo: { full_name: repository } },
            base: { ref: "main", repo: { full_name: repository } },
          });
        if (path === "contents/pr-preview/pr-42/revision.json?ref=pages-content")
          return Response.json({ encoding: "base64", content: Buffer.from(JSON.stringify({ ...manifest(), attempt })).toString("base64") });
        if (path === `statuses/${head}`) return Response.json({});
        if (path.startsWith("issues/42/comments")) return Response.json([]);
        throw Error("Unexpected test request " + path);
      };
      await reportPreview();
      assert.equal(writes.length, attempt === 2 ? 0 : 2);
      if (attempt === 1) assert.equal(writes[0].state, "success");
    }
  } finally {
    globalThis.fetch = oldFetch;
    for (const [key, value] of Object.entries(oldEnv))
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
  }
});

test("a ref write waits for GitHub to see the new commit, and only for that", async () => {
  const unseen = Error('GitHub PATCH git/refs/heads/pages-content: 422 {"message":"Object does not exist"}');
  const run = async (errors) => {
    const waited = [];
    let calls = 0;
    const call = async () => {
      const error = errors[calls++];
      if (error) throw error;
      return "written";
    };
    const result = await writeRef("git/refs/heads/pages-content", {}, { call, wait: async (ms) => waited.push(ms), waits: [1, 2] }).catch(
      (error) => error,
    );
    return { result, waited, calls };
  };
  assert.deepEqual(await run([unseen]), { result: "written", waited: [1], calls: 2 });
  assert.deepEqual(await run([unseen, unseen, unseen]), { result: unseen, waited: [1, 2], calls: 3 });
  const moved = Error('GitHub PATCH git/refs/heads/pages-content: 422 {"message":"Update is not a fast forward"}');
  assert.deepEqual(await run([moved]), { result: moved, waited: [], calls: 1 });
});

test("a request GitHub refuses for coming too fast is sent again after a wait, and any other refusal is not", async () => {
  const oldFetch = globalThis.fetch;
  const env = { GITHUB_REPOSITORY: process.env.GITHUB_REPOSITORY, GH_TOKEN: process.env.GH_TOKEN };
  Object.assign(process.env, { GITHUB_REPOSITORY: repository, GH_TOKEN: "test" });
  const fast = (headers) => new Response('{"message":"You have exceeded a secondary rate limit."}', { status: 403, headers });
  const run = async (answers) => {
    const waited = [];
    let calls = 0;
    globalThis.fetch = async () => answers[calls++] ?? Response.json({ sha: "sent" });
    const options = { method: "POST", body: { content: "game" } };
    const result = await api("git/blobs", options, { wait: async (ms) => waited.push(ms / 1000), waits: [60, 120] }).catch(
      (error) => error.message,
    );
    return { result, waited, calls };
  };
  try {
    assert.deepEqual(await run([fast()]), { result: { sha: "sent" }, waited: [60], calls: 2 });
    assert.deepEqual((await run([fast({ "retry-after": "90" }), fast({ "retry-after": "5" })])).waited, [90, 120]);
    const gaveUp = await run([fast(), fast(), fast()]);
    assert.match(gaveUp.result, /403 .*secondary rate limit/);
    assert.deepEqual([gaveUp.waited, gaveUp.calls], [[60, 120], 3]);
    assert.equal((await run([fast({ "retry-after": "3600" })])).calls, 1);
    const denied = await run([new Response('{"message":"Resource not accessible by integration"}', { status: 403 })]);
    assert.match(denied.result, /403 .*not accessible/);
    assert.equal(denied.calls, 1);
  } finally {
    globalThis.fetch = oldFetch;
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("the site's list of files goes to GitHub in parts, and a part it was too slow for goes again", async () => {
  const files = new Map(Array.from({ length: 5 }, (_, i) => [`assets/${i}.js`, { sha: `blob ${i}` }]));
  const slow = Error('GitHub POST git/trees: 422 {"message":"Sorry, your request timed out."}');
  const run = async (failures) => {
    const bodies = [];
    const call = async (_, { body }) => {
      bodies.push(body);
      const error = failures[bodies.length - 1];
      if (error) throw error;
      return { sha: `tree ${bodies.length}` };
    };
    const result = await writeTree(files, { call, wait: async () => {}, waits: [1, 2], part: 2 }).catch((error) => error);
    return { result, bodies };
  };
  const { result, bodies } = await run([, slow]);
  assert.deepEqual(result, { sha: "tree 4" });
  assert.deepEqual(
    bodies.map((b) => [b.base_tree, b.tree.map((f) => f.path)]),
    [
      [undefined, ["assets/0.js", "assets/1.js"]],
      ["tree 1", ["assets/2.js", "assets/3.js"]],
      ["tree 1", ["assets/2.js", "assets/3.js"]],
      ["tree 3", ["assets/4.js"]],
    ],
  );
  assert.equal((await run([slow, slow, slow])).result, slow);
  const refused = Error('GitHub POST git/trees: 422 {"message":"tree.sha is not a valid blob"}');
  assert.equal((await run([refused])).bodies.length, 1);
});

test("trusted publisher carries production and siblings through a PR update, prunes closed PRs, and uses non-forced writes", async () => {
  await temporary(async (root) => {
    const cwd = process.cwd(),
      oldFetch = globalThis.fetch;
    const envKeys = ["GITHUB_REPOSITORY", "GH_TOKEN", "GITHUB_STEP_SUMMARY"];
    const env = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
    // PR 42's current build lists kept.js; old.js was already retained once from the build before it.
    const existing = new Map([
      ["index.html", Buffer.from("production")],
      ["assets/main.js", Buffer.from("production JS")],
      ["pr-preview/pr-41/index.html", Buffer.from("closed preview")],
      ["pr-preview/pr-42/assets/old.js", Buffer.from("obsolete")],
      ["pr-preview/pr-42/assets/kept.js", Buffer.from("previous build JS")],
      ["pr-preview/pr-42/revision.json", Buffer.from(JSON.stringify({ files: { "index.html": "x", "assets/kept.js": "y" } }))],
      ["pr-preview/pr-43/index.html", Buffer.from("sibling")],
    ]);
    const blobs = new Map([...existing.values()].map((bytes) => [gitHash(bytes), bytes]));
    const writes = [];
    try {
      process.chdir(root);
      process.env.GITHUB_REPOSITORY = repository;
      process.env.GH_TOKEN = "fake-test-token";
      process.env.GITHUB_STEP_SUMMARY = join(root, "summary.md");
      await mkdir("playtest-artifacts/pages-incoming/assets", { recursive: true });
      await writeFile("playtest-artifacts/pages-incoming/index.html", '<script src="/pr-preview/pr-42/assets/new.js"></script>');
      await writeFile("playtest-artifacts/pages-incoming/assets/new.js", 'throw Error("static data only")');
      const files = await staticFiles("playtest-artifacts/pages-incoming");
      const build = { ...manifest(), files: Object.fromEntries([...files].map(([path, file]) => [path, hash(file.bytes)])) };
      await writeFile("playtest-artifacts/pages-incoming/revision.json", JSON.stringify(build));
      await writeFile("playtest-artifacts/pages-context.json", JSON.stringify({ ...context(), cleanup: false }));
      globalThis.fetch = async (url, options) => {
        const path = String(url).split(`/repos/${repository}/`)[1],
          body = options.body && JSON.parse(options.body);
        if (options.method !== "GET") writes.push({ path, method: options.method, body });
        let data;
        if (path === "git/ref/heads/pages-content") data = { object: { sha: source } };
        else if (path === `git/commits/${source}`) data = { tree: { sha: head } };
        else if (path === `git/trees/${head}?recursive=1`)
          data = {
            truncated: false,
            tree: [...existing].map(([path, bytes]) => ({ path, type: "blob", mode: "100644", size: bytes.length, sha: gitHash(bytes) })),
          };
        else if (path.startsWith("pulls?")) data = [];
        else if (path.startsWith("pulls/"))
          data = {
            number: Number(path.split("/")[1]),
            state: path === "pulls/41" ? "closed" : "open",
            head: { sha: head, repo: { full_name: repository } },
            base: { ref: "main", repo: { full_name: repository } },
          };
        else if (path.startsWith("git/blobs/"))
          data = { encoding: "base64", content: blobs.get(path.slice("git/blobs/".length)).toString("base64") };
        else if (path === "git/blobs") data = { sha: gitHash(Buffer.from(body.content, "base64")) };
        else if (path === "git/trees" || path === "git/commits") data = { sha: head };
        else if (path === "git/refs/heads/pages-content") data = {};
        else throw Error(`Unexpected API request: ${options.method} ${path}`);
        return new Response(JSON.stringify(data));
      };
      await stageSite();
      assert.equal(await readFile("playtest-artifacts/pages-site/index.html", "utf8"), "production");
      assert.equal(await readFile("playtest-artifacts/pages-site/pr-preview/pr-43/index.html", "utf8"), "sibling");
      await assert.rejects(readFile("playtest-artifacts/pages-site/pr-preview/pr-41/index.html"), /ENOENT/);
      await assert.rejects(readFile("playtest-artifacts/pages-site/pr-preview/pr-42/assets/old.js"), /ENOENT/);
      // A page cached from the replaced build still finds its bundle for one more deployment.
      assert.equal(await readFile("playtest-artifacts/pages-site/pr-preview/pr-42/assets/kept.js", "utf8"), "previous build JS");
      assert.deepEqual(
        JSON.parse(await readFile("playtest-artifacts/pages-site/pr-preview/pr-42/revision.json", "utf8")).files,
        build.files,
      );
      assert.equal(
        await readFile("playtest-artifacts/pages-site/pr-preview/pr-42/assets/new.js", "utf8"),
        'throw Error("static data only")',
      );
      const tree = writes.find((w) => w.path === "git/trees").body.tree;
      assert.ok(tree.some((entry) => entry.path === "assets/main.js"));
      assert.ok(tree.some((entry) => entry.path === "pr-preview/pr-42/index.html"));
      assert.ok(tree.every((entry) => !entry.path.startsWith("pr-preview/pr-41/")));
      assert.equal(writes.at(-1).body.force, false);
      assert.deepEqual(writes.find((w) => w.path === "git/commits").body.parents, [source]);
    } finally {
      globalThis.fetch = oldFetch;
      process.chdir(cwd);
      for (const key of envKeys)
        if (env[key] === undefined) delete process.env[key];
        else process.env[key] = env[key];
    }
  });
});

test("publication resolver refuses failed, stale, fork and wrong-workflow runs before artifact access", async () => {
  await temporary(async (root) => {
    const cwd = process.cwd(),
      oldFetch = globalThis.fetch;
    const keys = ["GITHUB_REPOSITORY", "GH_TOKEN", "GITHUB_EVENT_PATH", "GITHUB_OUTPUT", "PAGES_SITE_URL", "GITHUB_RUN_ID"];
    const env = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
    try {
      process.chdir(root);
      process.env.GITHUB_REPOSITORY = repository;
      process.env.GH_TOKEN = "fake-test-token";
      process.env.GITHUB_EVENT_PATH = join(root, "event.json");
      process.env.GITHUB_OUTPUT = join(root, "output.txt");
      process.env.PAGES_SITE_URL = "https://example.com/";
      process.env.GITHUB_RUN_ID = "456";
      await writeFile("event.json", JSON.stringify({ workflow_run: { id: 123 } }));
      const run = {
        id: 123,
        run_attempt: 1,
        head_sha: head,
        path: ".github/workflows/ci.yml",
        head_repository: { full_name: repository },
        event: "pull_request",
        conclusion: "success",
        pull_requests: [{ number: 42 }],
      };
      const pr = {
        number: 42,
        state: "open",
        head: { sha: head, repo: { full_name: repository } },
        base: { ref: "main", repo: { full_name: repository } },
      };
      for (const scenario of [
        { run, pr, publish: true, number: 42 },
        { run: { ...run, conclusion: "failure" }, pr, publish: false, number: 42 },
        { run, pr: { ...pr, head: { ...pr.head, sha: source } }, publish: false, number: 0 },
        { run, pr: { ...pr, state: "closed" }, publish: false, number: 0 },
        { run, pr: { ...pr, head: { ...pr.head, repo: { full_name: "someone/fork" } } }, publish: false, number: 0 },
        { run: { ...run, path: ".github/workflows/evil.yml" }, pr, publish: false, number: 0 },
        // The build-only preview workflow publishes a current PR, never production.
        { run: { ...run, path: ".github/workflows/preview.yml" }, pr, publish: true, number: 42 },
        { run: { ...run, path: ".github/workflows/preview.yml", conclusion: "failure" }, pr, publish: false, number: 42 },
        { run: { ...run, path: ".github/workflows/preview.yml" }, pr: { ...pr, state: "closed" }, publish: false, number: 0 },
        { run: { ...run, path: ".github/workflows/preview.yml", event: "push", head_branch: "main" }, pr, publish: false, number: 0 },
        // A preview run that dispatched its own publication is awaited until it completes.
        {
          run: { ...run, path: ".github/workflows/preview.yml", status: "completed" },
          before: [{ ...run, path: ".github/workflows/preview.yml", status: "in_progress", conclusion: null }],
          pr,
          publish: true,
          number: 42,
        },
        { run: { ...run, path: ".github/workflows/preview.yml", status: "in_progress", conclusion: null }, pr, publish: false, number: 42 },
      ]) {
        const requests = [],
          before = [...(scenario.before ?? [])];
        globalThis.fetch = async (url, options) => {
          const path = String(url).split(`/repos/${repository}/`)[1];
          requests.push(path);
          if (path === "git/ref/heads/pages-content") return new Response("", { status: 404 });
          return new Response(
            JSON.stringify(path === "actions/runs/123" ? (before.shift() ?? scenario.run) : path === "pulls/42" ? scenario.pr : {}),
          );
        };
        await resolveContext({ poll: async () => {} });
        const result = JSON.parse(await readFile("playtest-artifacts/pages-context.json", "utf8"));
        assert.equal(result.publish, scenario.publish);
        assert.equal(result.pr, scenario.number);
        assert.equal(
          requests.some((path) => /artifacts|git\/blobs|git\/refs/.test(path)),
          false,
        );
        assert.equal(
          requests.some((path) => path.startsWith("statuses/")),
          scenario.publish,
        );
      }
    } finally {
      globalThis.fetch = oldFetch;
      process.chdir(cwd);
      for (const key of keys)
        if (env[key] === undefined) delete process.env[key];
        else process.env[key] = env[key];
    }
  });
});

test("production deploys the site and co-op Worker in one Cloudflare deploy, then forwards the old address", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  const job = (name) =>
    workflow.slice(workflow.indexOf(`\n  ${name}:\n`), workflow.indexOf("\n\n  ", workflow.indexOf(`\n  ${name}:\n`) + 3));
  const publish = job("publish");
  // The staged site is the Worker's static assets: one deploy ships both.
  assert.match(publish, /wrangler deploy --config worker\/wrangler\.jsonc --assets "\$1" \\\n *--old-asset-ttl/);
  // The new build's files go up first, beside the live pages; the new pages once those are everywhere.
  assert.match(
    publish,
    /deploy playtest-artifacts\/pages-first\n *node tools\/pages-preview\.mjs await-files\n *fi\n *deploy playtest-artifacts\/pages-site\n/,
  );
  // The deploy key may only change this Worker: naming the domain fails the
  // deploy, and without a domain wrangler opens workers.dev unless told not to.
  assert.doesNotMatch(publish, /--domain /);
  const worker = await readFile(new URL("../worker/wrangler.jsonc", import.meta.url), "utf8");
  assert.match(worker, /"workers_dev": false/);
  assert.doesNotMatch(worker, /"routes?":/);
  assert.ok(publish.indexOf("stage-production") < publish.indexOf("wrangler deploy"));
  assert.doesNotMatch(publish, /deploy-pages@|upload-pages-artifact@/);
  assert.doesNotMatch(workflow, /\n  coop-worker:/);
  // Both live tests follow the one deploy, and the release waits for both.
  assert.match(job("live-coop"), /needs: publish\n/);
  assert.match(job("release"), /needs: \[publish, live-check, live-coop\]/);
  // The old address's forwarding page lives in the cmorterud.github.io repo now.
  assert.doesNotMatch(workflow, /\n  old-address:/);
});

test("a new build's files go up beside the live pages first", () => {
  const live = new Map([
    ["index.html", "live page"],
    ["revision.json", "live revision"],
    ["assets/main-old.js", "old"],
    ["pr-preview/pr-7/index.html", "preview"],
  ]);
  const next = new Map([
    ["index.html", "new page"],
    ["revision.json", "new revision"],
    ["assets/main-new.js", "new"],
  ]);
  assert.deepEqual(Object.fromEntries(filesFirst(live, next)), {
    "index.html": "live page",
    "revision.json": "live revision",
    "assets/main-old.js": "old",
    "assets/main-new.js": "new",
  });
  // The very first publication has no live page to keep.
  assert.equal(filesFirst(new Map(), next), null);
});

test("new files count as everywhere only after answering at every look for two minutes", async () => {
  let time = 0;
  const wait = async (ms) => void (time += ms);
  const now = () => time;
  // Missing until 40 s, and once more at 100 s, when an old location answers.
  const fetcher = async () => ({ ok: time >= 40000 && time !== 100000 });
  assert.equal(await settleFiles(["https://example.com/assets/a.js"], { fetcher, wait, now }), true);
  assert.equal(time, 220000);
  time = 0;
  const never = async () => Promise.reject(Error("offline"));
  assert.equal(await settleFiles(["https://example.com/assets/a.js"], { fetcher: never, wait, now }), false);
  assert.equal(time, 360000);
});

test("a deploy whose machine Cloudflare refuses leaves the check to the live test, and hides nothing else", async () => {
  const wait = async () => {};
  const failing = (status, calls) => async () => {
    calls.push(status);
    const base = "https://example.com/";
    return readPublishedManifest(base, {}, async () => new Response("", { status }));
  };
  const refused = [],
    missing = [];
  await verifyDeployed({ check: failing(403, refused), wait });
  assert.equal(refused.length, 6);
  await assert.rejects(verifyWithRetry({ check: failing(403, []), wait }), /refused this machine/);
  await assert.rejects(verifyDeployed({ check: failing(404, missing), wait }), /HTTP 404/);
  assert.equal(missing.length, 36);
  let time = 0;
  const settled = settleFiles(["https://example.com/assets/a.wasm"], {
    fetcher: async () => new Response("", { status: 403 }),
    wait: async (ms) => (time += ms),
    now: () => time,
  });
  assert.equal(await settled, true);
  assert.equal(time, 120000);
});

test("a replaced build keeps only its own hashed bundle files, for one deployment", () => {
  const file = (name) => ({ sha: name });
  const existing = new Map([
    ["index.html", file("old html")],
    ["assets/main-OLD.js", file("old js")],
    ["assets/main-OLDER.js", file("older js")],
    ["previews/map.jpg", file("old image")],
    ["pr-preview/pr-7/assets/app-OLD.js", file("pr js")],
    ["pr-preview/pr-7/index.html", file("pr html")],
  ]);
  const incoming = new Map([
    ["index.html", file("new html")],
    ["assets/main-NEW.js", file("new js")],
  ]);
  // The replaced production build listed main-OLD.js; main-OLDER.js was a leftover from the build before.
  const listed = [
    "index.html",
    "assets/main-OLD.js",
    "previews/map.jpg",
    "assets/../index.html",
    "assets/nested/x.js",
    "assets/missing.js",
    7,
  ];
  const next = replaceBuild(existing, incoming, 0, listed);
  assert.deepEqual([...next.keys()].sort(), [
    "assets/main-NEW.js",
    "assets/main-OLD.js",
    "index.html",
    "pr-preview/pr-7/assets/app-OLD.js",
    "pr-preview/pr-7/index.html",
  ]);
  assert.equal(next.get("index.html").sha, "new html");
  // The next production publish lists only main-NEW.js as the replaced build's file, so main-OLD.js goes.
  const after = replaceBuild(
    next,
    new Map([
      ["index.html", file("newest html")],
      ["assets/main-NEWEST.js", file("newest js")],
    ]),
    0,
    ["index.html", "assets/main-NEW.js"],
  );
  assert.deepEqual([...after.keys()].filter((path) => !path.startsWith("pr-preview/")).sort(), [
    "assets/main-NEW.js",
    "assets/main-NEWEST.js",
    "index.html",
  ]);
  // A preview keeps its own replaced bundle and never touches production or siblings.
  const preview = replaceBuild(
    existing,
    new Map([
      ["index.html", file("pr new")],
      ["assets/app-NEW.js", file("pr new js")],
    ]),
    7,
    ["assets/app-OLD.js", "assets/main-OLD.js"],
  );
  assert.deepEqual([...preview.keys()].filter((path) => path.startsWith("pr-preview/pr-7/")).sort(), [
    "pr-preview/pr-7/assets/app-NEW.js",
    "pr-preview/pr-7/assets/app-OLD.js",
    "pr-preview/pr-7/index.html",
  ]);
  assert.equal(preview.get("assets/main-OLD.js").sha, "old js");
  // An incoming file of the same name always wins over the retained one.
  assert.equal(
    replaceBuild(
      existing,
      new Map([
        ["index.html", file("h")],
        ["assets/main-OLD.js", file("rebuilt")],
      ]),
      0,
      ["assets/main-OLD.js"],
    ).get("assets/main-OLD.js").sha,
    "rebuilt",
  );
});

test("a lagging Pages edge is retried with fresh URLs, but a different publication still fails", async () => {
  const base = "https://example.com/pr-preview/pr-42/";
  const current = manifest(),
    previous = { ...manifest(), run: 122 };
  const expected = { head, source, run: 123, attempt: 1 };
  const urls = [],
    logs = [];
  let waits = 0;
  // Two answers from an edge still serving the previous build, then the expected one.
  const lagging = async (url) => {
    urls.push(String(url));
    return new Response(JSON.stringify(urls.length < 3 ? previous : current));
  };
  const options = {
    wait: async () => {
      waits++;
    },
    log: (line) => logs.push(line),
  };
  assert.deepEqual(await awaitPublishedManifest(base, expected, { ...options, fetcher: lagging }), current);
  assert.deepEqual([urls.length, waits, logs.length], [3, 2, 2]);
  assert.equal(new Set(urls).size, 3, "every attempt asks a URL no cache has seen");
  for (const url of urls) assert.match(url, /revision\.json\?revision=a{40}&run=123&attempt=1&check=/);
  // A newer publication never matches: it fails after the last attempt, not before.
  let asked = 0;
  const replaced = async () => {
    asked++;
    return new Response(JSON.stringify({ ...manifest(), run: 124 }));
  };
  await assert.rejects(awaitPublishedManifest(base, expected, { ...options, attempts: 4, fetcher: replaced }), /provenance mismatch/);
  assert.equal(asked, 4);
  // A bad target is a caller error, not lag.
  asked = 0;
  await assert.rejects(
    awaitPublishedManifest("http://example.com/x", expected, { ...options, fetcher: replaced }),
    /Invalid verification target/,
  );
  assert.equal(asked, 0);
});

test("coverage badges are accepted only in the exact endpoint shape and republished canonically", () => {
  const good = { schemaVersion: 1, label: "coverage", message: "73.4%", color: "yellowgreen" };
  assert.deepEqual(
    JSON.parse(coverageBadge(Buffer.from(JSON.stringify({ color: "yellowgreen", message: "73.4%", label: "coverage", schemaVersion: 1 })))),
    good,
  );
  for (const message of ["100%", "0%", "9.9%"]) assert.ok(coverageBadge(Buffer.from(JSON.stringify({ ...good, message }))));
  for (const bad of [
    { ...good, message: "101%" },
    { ...good, message: "73.45%" },
    { ...good, message: "<svg onload=x>" },
    { ...good, color: "url(#x)" },
    { ...good, label: "tests" },
    { ...good, schemaVersion: 2 },
    { ...good, logoSvg: "<svg/>" },
    [good],
    null,
  ]) {
    assert.throws(() => coverageBadge(Buffer.from(JSON.stringify(bad))), /Invalid coverage badge/, JSON.stringify(bad));
  }
  assert.throws(() => coverageBadge(Buffer.from("not json")), /Invalid coverage badge/);
});

test("a production publication carries its coverage badge, or keeps the live one when its run has none", async () => {
  for (const withBadge of [true, false]) {
    await temporary(async (root) => {
      const cwd = process.cwd(),
        oldFetch = globalThis.fetch;
      const envKeys = ["GITHUB_REPOSITORY", "GH_TOKEN", "GITHUB_STEP_SUMMARY"];
      const env = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
      const oldBadge = Buffer.from('{"schemaVersion":1,"label":"coverage","message":"50%","color":"orange"}\n');
      const existing = new Map([
        ["index.html", Buffer.from("old production")],
        [coverageBadgePath, oldBadge],
        ["pr-preview/pr-7/index.html", Buffer.from("preview")],
      ]);
      const blobs = new Map([...existing.values()].map((bytes) => [gitHash(bytes), bytes]));
      try {
        process.chdir(root);
        process.env.GITHUB_REPOSITORY = repository;
        process.env.GH_TOKEN = "fake-test-token";
        process.env.GITHUB_STEP_SUMMARY = join(root, "summary.md");
        await mkdir("playtest-artifacts/pages-incoming", { recursive: true });
        await writeFile("playtest-artifacts/pages-incoming/index.html", '<script src="/assets/main.js"></script>');
        await mkdir("playtest-artifacts/pages-incoming/assets");
        await writeFile("playtest-artifacts/pages-incoming/assets/main.js", "new script");
        const files = await staticFiles("playtest-artifacts/pages-incoming");
        const build = {
          ...manifest(),
          pr: 0,
          base: "/",
          files: Object.fromEntries([...files].map(([path, file]) => [path, hash(file.bytes)])),
        };
        await writeFile("playtest-artifacts/pages-incoming/revision.json", JSON.stringify(build));
        await writeFile("playtest-artifacts/pages-context.json", JSON.stringify({ ...context(), pr: 0, cleanup: false }));
        if (withBadge) {
          await mkdir("playtest-artifacts/pages-coverage", { recursive: true });
          await writeFile(
            "playtest-artifacts/pages-coverage/coverage.json",
            JSON.stringify({ color: "yellow", message: "64.2%", label: "coverage", schemaVersion: 1 }, null, 2),
          );
        }
        globalThis.fetch = async (url, options) => {
          const path = String(url).split(`/repos/${repository}/`)[1],
            body = options.body && JSON.parse(options.body);
          let data;
          if (path === "git/ref/heads/pages-content") data = { object: { sha: source } };
          else if (path === "git/ref/heads/main") data = { object: { sha: head } };
          else if (path === `git/commits/${source}`) data = { tree: { sha: head } };
          else if (path === `git/trees/${head}?recursive=1`)
            data = {
              truncated: false,
              tree: [...existing].map(([path, bytes]) => ({ path, type: "blob", mode: "100644", size: bytes.length, sha: gitHash(bytes) })),
            };
          else if (path.startsWith("pulls?")) data = [];
          else if (path.startsWith("pulls/"))
            data = {
              number: 7,
              state: "open",
              head: { sha: head, repo: { full_name: repository } },
              base: { ref: "main", repo: { full_name: repository } },
            };
          else if (path.startsWith("git/blobs/"))
            data = { encoding: "base64", content: blobs.get(path.slice("git/blobs/".length)).toString("base64") };
          else if (path === "git/blobs") data = { sha: gitHash(Buffer.from(body.content, "base64")) };
          else if (path === "git/trees" || path === "git/commits") data = { sha: head };
          else if (path === "git/refs/heads/pages-content") data = {};
          else throw Error(`Unexpected API request: ${options.method} ${path}`);
          return new Response(JSON.stringify(data));
        };
        await stageSite();
        const published = JSON.parse(await readFile(`playtest-artifacts/pages-site/${coverageBadgePath}`, "utf8"));
        assert.equal(published.message, withBadge ? "64.2%" : "50%");
        assert.equal(await readFile("playtest-artifacts/pages-site/pr-preview/pr-7/index.html", "utf8"), "preview");
        // Production's own staging: the live page beside the new build's files, and no previews.
        await stageSite({ previews: false });
        const first = await staticFiles("playtest-artifacts/pages-first");
        assert.deepEqual([...first.keys()].sort(), ["assets/main.js", coverageBadgePath, "index.html"]);
        assert.equal(String(first.get("index.html").bytes), "old production");
        assert.deepEqual(first.get(coverageBadgePath).bytes, oldBadge);
        assert.match(await readFile("playtest-artifacts/pages-site/index.html", "utf8"), /main\.js/);
      } finally {
        globalThis.fetch = oldFetch;
        process.chdir(cwd);
        for (const key of envKeys)
          if (env[key] === undefined) delete process.env[key];
          else process.env[key] = env[key];
      }
    });
  }
});

// Fake API for one open PR 42 publishing while PRs 43, 44 and 45 are open.
function batchAPI({ existing, runs, writes = [], blobs = new Map() }) {
  const open = (number) => ({
    number,
    state: "open",
    head: { sha: String(number).padStart(2, "0").repeat(20), repo: { full_name: repository } },
    base: { ref: "main", repo: { full_name: repository } },
  });
  for (const bytes of existing.values()) blobs.set(gitHash(bytes), bytes);
  return async (url, options = {}) => {
    const path = String(url).split(`/repos/${repository}/`)[1],
      body = options.body && JSON.parse(options.body);
    if (options.method && options.method !== "GET") writes.push({ path, method: options.method, body });
    let data;
    if (path === "git/ref/heads/pages-content") data = { object: { sha: source } };
    else if (path === `git/commits/${source}`) data = { tree: { sha: head } };
    else if (path === `git/trees/${head}?recursive=1`)
      data = {
        truncated: false,
        tree: [...existing].map(([path, bytes]) => ({ path, type: "blob", mode: "100644", size: bytes.length, sha: gitHash(bytes) })),
      };
    else if (path.startsWith("pulls?"))
      data = [
        { ...open(42), head: { sha: head, repo: { full_name: repository } } },
        open(43),
        open(44),
        { ...open(45), head: { ...open(45).head, repo: { full_name: "someone/fork" } } },
      ];
    else if (path === "pulls/42") data = { ...open(42), head: { sha: head, repo: { full_name: repository } } };
    else if (path.startsWith("pulls/")) data = open(Number(path.split("/")[1]));
    else if (path.startsWith("actions/workflows/preview.yml/runs")) data = { workflow_runs: runs };
    else if (path.startsWith("git/blobs/"))
      data = { encoding: "base64", content: blobs.get(path.slice("git/blobs/".length)).toString("base64") };
    else if (path === "git/blobs") data = { sha: gitHash(Buffer.from(body.content, "base64")) };
    else if (path === "git/trees" || path === "git/commits") data = { sha: head };
    else if (path === "git/refs/heads/pages-content") data = {};
    else if (path.startsWith("statuses/")) data = {};
    else throw Error(`Unexpected API request: ${options.method} ${path}`);
    return new Response(JSON.stringify(data));
  };
}
const previewRun = (pr, id, extra = {}) => ({
  id,
  run_attempt: 1,
  head_sha: String(pr).padStart(2, "0").repeat(20),
  path: ".github/workflows/preview.yml",
  event: "pull_request",
  conclusion: "success",
  head_repository: { full_name: repository },
  ...extra,
});

test("a publication carries every other ready preview, skipping staged, unbuilt, failed and fork PRs", async () => {
  await temporary(async (root) => {
    const cwd = process.cwd(),
      oldFetch = globalThis.fetch;
    const envKeys = ["GITHUB_REPOSITORY", "GH_TOKEN", "GITHUB_STEP_SUMMARY", "GITHUB_OUTPUT", "PAGES_SITE_URL"];
    const env = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
    // PR 43 already holds its newest preview; PR 44 has a newer one waiting.
    const staged43 = {
      version: 1,
      repository,
      head: "43".repeat(20),
      source,
      pr: 43,
      run: 700,
      attempt: 1,
      base: "/pr-preview/pr-43/",
      files: {},
    };
    const existing = new Map([
      ["index.html", Buffer.from("production")],
      ["pr-preview/pr-43/index.html", Buffer.from("43")],
      ["pr-preview/pr-43/revision.json", Buffer.from(JSON.stringify(staged43))],
    ]);
    const runs = [
      previewRun(43, 700),
      previewRun(44, 800),
      previewRun(44, 801, { conclusion: "failure" }),
      previewRun(44, 799),
      previewRun(45, 900, { head_repository: { full_name: "someone/fork" } }),
    ];
    const writes = [],
      downloads = [];
    try {
      process.chdir(root);
      Object.assign(process.env, {
        GITHUB_REPOSITORY: repository,
        GH_TOKEN: "fake-test-token",
        GITHUB_STEP_SUMMARY: join(root, "summary.md"),
        GITHUB_OUTPUT: join(root, "output.txt"),
        PAGES_SITE_URL: "https://example.com/",
      });
      await mkdir("playtest-artifacts/pages-incoming", { recursive: true });
      await writeFile("playtest-artifacts/pages-incoming/index.html", '<script src="/pr-preview/pr-42/assets/a.js"></script>');
      const own = Object.fromEntries(
        [...(await staticFiles("playtest-artifacts/pages-incoming"))].map(([path, file]) => [path, hash(file.bytes)]),
      );
      await writeFile("playtest-artifacts/pages-incoming/revision.json", JSON.stringify({ ...manifest(), files: own }));
      await writeFile("playtest-artifacts/pages-context.json", JSON.stringify({ ...context(), cleanup: false }));
      globalThis.fetch = batchAPI({ existing, runs, writes });
      const download = async (entry, dir) => {
        downloads.push(entry.run);
        await mkdir(dir, { recursive: true });
        await writeFile(join(dir, "index.html"), `<script src="/pr-preview/pr-${entry.pr}/assets/b.js"></script>`);
        const files = Object.fromEntries([...(await staticFiles(dir))].map(([path, file]) => [path, hash(file.bytes)]));
        await writeFile(
          join(dir, "revision.json"),
          JSON.stringify({
            version: 1,
            repository,
            head: entry.head,
            source,
            pr: entry.pr,
            run: entry.run,
            attempt: entry.attempt,
            base: `/pr-preview/pr-${entry.pr}/`,
            files,
          }),
        );
      };
      await stageSite({ download });
      assert.deepEqual(downloads, [800]);
      const batch = JSON.parse(await readFile("playtest-artifacts/pages-batch.json", "utf8"));
      assert.deepEqual(batch, [{ pr: 44, head: "44".repeat(20), run: 800, attempt: 1, url: "https://example.com/pr-preview/pr-44/" }]);
      assert.match(await readFile("playtest-artifacts/pages-site/pr-preview/pr-44/index.html", "utf8"), /pr-44/);
      assert.equal(await readFile("playtest-artifacts/pages-site/pr-preview/pr-43/index.html", "utf8"), "43");
      assert.match(await readFile("playtest-artifacts/pages-site/pr-preview/pr-42/index.html", "utf8"), /pr-42/);
      assert.match(writes.find((w) => w.path === "git/commits").body.message, /with PRs #44$/);
      assert.deepEqual(
        writes.filter((w) => w.path.startsWith("statuses/")).map((w) => [w.path, w.body.state]),
        [[`statuses/${"44".repeat(20)}`, "pending"]],
      );
      assert.match(await readFile("output.txt", "utf8"), /^batch=\[\{"pr":44/m);
    } finally {
      globalThis.fetch = oldFetch;
      process.chdir(cwd);
      for (const key of envKeys)
        if (env[key] === undefined) delete process.env[key];
        else process.env[key] = env[key];
    }
  });
});

test("cleanup carries nothing, and a carried build stamped for another run is left to its own publication", async () => {
  await temporary(async (root) => {
    const cwd = process.cwd(),
      oldFetch = globalThis.fetch;
    const envKeys = ["GITHUB_REPOSITORY", "GH_TOKEN", "GITHUB_STEP_SUMMARY", "PAGES_SITE_URL"];
    const env = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
    const existing = () => new Map([["index.html", Buffer.from("production")]]);
    try {
      process.chdir(root);
      Object.assign(process.env, {
        GITHUB_REPOSITORY: repository,
        GH_TOKEN: "fake-test-token",
        GITHUB_STEP_SUMMARY: join(root, "summary.md"),
        PAGES_SITE_URL: "https://example.com/",
      });
      await mkdir("playtest-artifacts", { recursive: true });
      await writeFile(
        "playtest-artifacts/pages-context.json",
        JSON.stringify({ repository, pr: 0, head: "", run: 0, attempt: 0, cleanup: true }),
      );
      globalThis.fetch = batchAPI({ existing: existing(), runs: [previewRun(44, 800)] });
      await stageSite({
        download: async () => {
          throw Error("no download expected");
        },
      });
      assert.deepEqual(JSON.parse(await readFile("playtest-artifacts/pages-batch.json", "utf8")), []);
      assert.deepEqual(
        (await readyPreviews(new Map(), repository, 42)).map((entry) => entry.pr),
        [44],
      );
      // Production publication; PR 44's artifact claims a different run than the one listed.
      await mkdir("playtest-artifacts/pages-incoming", { recursive: true });
      await writeFile("playtest-artifacts/pages-incoming/index.html", '<script src="/assets/a.js"></script>');
      const own = Object.fromEntries(
        [...(await staticFiles("playtest-artifacts/pages-incoming"))].map(([path, file]) => [path, hash(file.bytes)]),
      );
      await writeFile("playtest-artifacts/pages-incoming/revision.json", JSON.stringify({ ...manifest(), pr: 0, base: "/", files: own }));
      await writeFile("playtest-artifacts/pages-context.json", JSON.stringify({ ...context(), pr: 0, cleanup: false }));
      const api = batchAPI({ existing: existing(), runs: [previewRun(44, 800)] });
      globalThis.fetch = async (url, options) =>
        String(url).endsWith("git/ref/heads/main") ? Response.json({ object: { sha: head } }) : api(url, options);
      await stageSite({
        download: async (entry, dir) => {
          await mkdir(dir, { recursive: true });
          await writeFile(join(dir, "index.html"), '<script src="/pr-preview/pr-44/assets/b.js"></script>');
          const files = Object.fromEntries([...(await staticFiles(dir))].map(([path, file]) => [path, hash(file.bytes)]));
          await writeFile(
            join(dir, "revision.json"),
            JSON.stringify({
              version: 1,
              repository,
              head: entry.head,
              source,
              pr: 44,
              run: 9999,
              attempt: 1,
              base: "/pr-preview/pr-44/",
              files,
            }),
          );
        },
      });
      assert.deepEqual(JSON.parse(await readFile("playtest-artifacts/pages-batch.json", "utf8")), []);
      await assert.rejects(readFile("playtest-artifacts/pages-site/pr-preview/pr-44/index.html"), /ENOENT/);
      assert.equal(await readFile("playtest-artifacts/pages-site/index.html", "utf8"), '<script src="/assets/a.js"></script>');
    } finally {
      globalThis.fetch = oldFetch;
      process.chdir(cwd);
      for (const key of envKeys)
        if (env[key] === undefined) delete process.env[key];
        else process.env[key] = env[key];
    }
  });
});

test("a batch report marks each carried preview by its own browser check", async () => {
  await temporary(async (root) => {
    const oldFetch = globalThis.fetch,
      statuses = [];
    await mkdir(join(root, "verified"), { recursive: true });
    await writeFile(join(root, "verified", "pr-44"), "ok");
    const entry = (pr) => ({ pr, head: String(pr).repeat(20), run: 800 + pr, attempt: 1, url: `https://example.com/pr-preview/pr-${pr}/` });
    globalThis.fetch = async (url, options = {}) => {
      const path = String(url).split(`/repos/${repository}/`)[1],
        pr = Number(/^(?:pulls|issues)\/(\d+)/.exec(path)?.[1] ?? /pr-(\d+)/.exec(path)?.[1]);
      if (path.startsWith("pulls/"))
        return Response.json({
          state: "open",
          head: { sha: String(pr).repeat(20), repo: { full_name: repository } },
          base: { ref: "main", repo: { full_name: repository } },
        });
      if (path.startsWith("contents/"))
        return Response.json({
          encoding: "base64",
          content: Buffer.from(JSON.stringify({ head: String(pr).repeat(20), run: 800 + pr, attempt: 1 })).toString("base64"),
        });
      if (path.startsWith("statuses/")) {
        statuses.push([path.slice(9, 11), JSON.parse(options.body).state]);
        return Response.json({});
      }
      if (path.startsWith("issues/")) return Response.json([]);
      throw Error("Unexpected test request " + path);
    };
    const settings = {
      GITHUB_REPOSITORY: repository,
      GITHUB_RUN_ID: "456",
      GH_TOKEN: "fake-test-token",
      PAGES_SITE_URL: "https://example.com/",
    };
    const oldEnv = Object.fromEntries(Object.keys(settings).map((key) => [key, process.env[key]]));
    Object.assign(process.env, settings);
    try {
      await reportBatch({ ...process.env, BATCH: JSON.stringify([entry(44), entry(46)]) }, join(root, "verified"));
      assert.deepEqual(statuses, [
        ["44", "success"],
        ["46", "failure"],
      ]);
    } finally {
      globalThis.fetch = oldFetch;
      for (const [key, value] of Object.entries(oldEnv))
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }
  });
});

test("a PR run whose exact build an earlier publication carried and checked is not published or reported again", async () => {
  await temporary(async (root) => {
    const cwd = process.cwd(),
      oldFetch = globalThis.fetch;
    const keys = ["GITHUB_REPOSITORY", "GH_TOKEN", "GITHUB_EVENT_PATH", "GITHUB_OUTPUT", "PAGES_SITE_URL", "GITHUB_RUN_ID"];
    const env = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
    try {
      process.chdir(root);
      Object.assign(process.env, {
        GITHUB_REPOSITORY: repository,
        GH_TOKEN: "fake-test-token",
        GITHUB_EVENT_PATH: join(root, "event.json"),
        GITHUB_OUTPUT: join(root, "output.txt"),
        PAGES_SITE_URL: "https://example.com/",
        GITHUB_RUN_ID: "456",
      });
      await writeFile("event.json", JSON.stringify({ workflow_run: { id: 123 } }));
      for (const [attempt, carried, already] of [
        [1, "success", true],
        [1, "pending", true],
        [1, "failure", false],
        [2, "success", false],
      ]) {
        const revision = Buffer.from(JSON.stringify({ ...manifest(), attempt }));
        const api = batchAPI({
          existing: new Map([
            ["index.html", Buffer.from("production")],
            ["pr-preview/pr-42/revision.json", revision],
          ]),
          runs: [],
        });
        const requests = [];
        globalThis.fetch = async (url, options = {}) => {
          const path = String(url).split(`/repos/${repository}/`)[1];
          requests.push(path);
          if (path === "actions/runs/123")
            return Response.json({
              id: 123,
              run_attempt: 1,
              status: "completed",
              head_sha: head,
              path: ".github/workflows/preview.yml",
              head_repository: { full_name: repository },
              event: "pull_request",
              conclusion: "success",
              pull_requests: [{ number: 42 }],
            });
          if (path.startsWith("statuses/")) return Response.json({});
          if (path.startsWith(`commits/${head}/statuses`))
            return Response.json([
              { context: "preview-ready", state: carried },
              { context: "preview-ready", state: "pending" },
            ]);
          return api(url, options);
        };
        await resolveContext({ poll: async () => {} });
        const result = JSON.parse(await readFile("playtest-artifacts/pages-context.json", "utf8"));
        // Attempt 1 staged and passed (or still being checked) is left alone; a failed
        // check, or a different staged attempt, publishes this run again.
        assert.equal(result.already, already);
        assert.equal(result.publish, !already);
        assert.equal(
          requests.some((path) => path.startsWith("statuses/")),
          !already,
        );
      }
    } finally {
      globalThis.fetch = oldFetch;
      process.chdir(cwd);
      for (const key of keys)
        if (env[key] === undefined) delete process.env[key];
        else process.env[key] = env[key];
    }
  });
});

test("ci.yml publishes its own run's build whenever it is newer than the live site", async () => {
  const { resolveCurrentRun } = await import("./pages-preview.mjs");
  await temporary(async (root) => {
    const cwd = process.cwd(),
      oldFetch = globalThis.fetch,
      saved = { ...process.env };
    process.chdir(root);
    let live = null,
      compare = "ahead";
    globalThis.fetch = async (url) => {
      const path = String(url).replace(`https://api.github.com/repos/${repository}/`, "");
      if (path === "git/ref/heads/pages-content")
        return live ? Response.json({ object: { sha: "c1" } }) : new Response("", { status: 404 });
      if (path === "git/commits/c1") return Response.json({ tree: { sha: "t1" } });
      if (path === "git/trees/t1?recursive=1")
        return Response.json({ tree: [{ path: "revision.json", type: "blob", mode: "100644", size: 10, sha: "b1" }] });
      if (path === "git/blobs/b1") return Response.json({ content: Buffer.from(JSON.stringify({ head: live })).toString("base64") });
      if (path.startsWith("compare/")) return Response.json({ status: compare });
      return new Response("", { status: 404 });
    };
    Object.assign(process.env, { GITHUB_REPOSITORY: repository, GH_TOKEN: "token" });
    try {
      await mkdir("playtest-artifacts/pages-incoming", { recursive: true });
      await writeFile("playtest-artifacts/pages-incoming/revision.json", JSON.stringify({ run: 77, attempt: 1, head }));
      const env = { GITHUB_SHA: head, GITHUB_RUN_ID: "77", GITHUB_REF: "refs/heads/main" };
      // Nothing live yet; a re-run of only the publish job keeps attempt 1's build.
      assert.deepEqual(await resolveCurrentRun(env).then((c) => [c.publish, c.head, c.run, c.attempt]), [true, head, 77, 1]);
      // An older build is live: publish, even if main has moved on since.
      live = source;
      assert.equal((await resolveCurrentRun(env)).publish, true);
      // The live site already has this commit, or one after it.
      compare = "behind";
      assert.deepEqual(await resolveCurrentRun(env).then((c) => [c.publish, c.reason]), [
        false,
        "The live site already has this commit or a newer one",
      ]);
      live = head;
      assert.equal((await resolveCurrentRun(env)).publish, false);
      assert.equal((await resolveCurrentRun({ ...env, GITHUB_REF: "refs/heads/other" })).publish, false);
      await assert.rejects(resolveCurrentRun({ ...env, GITHUB_RUN_ID: "78" }), /not from this run/);
      await assert.rejects(resolveCurrentRun({ ...env, GITHUB_SHA: source }), /not from this run/);
    } finally {
      globalThis.fetch = oldFetch;
      process.chdir(cwd);
      for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
      Object.assign(process.env, saved);
    }
  });
});

test("a newer production publication during the live check is reported, not failed", async (t) => {
  const base = "https://example.com/";
  const ours = { head: "a".repeat(40), run: 123 };
  const answer = (body) => async () => new Response(JSON.stringify(body));
  const original = process.env.GITHUB_REPOSITORY;
  process.env.GITHUB_REPOSITORY = repository;
  t.after(() => {
    if (original === undefined) delete process.env.GITHUB_REPOSITORY;
    else process.env.GITHUB_REPOSITORY = original;
  });
  const live = { repository, pr: 0, head: "b".repeat(40), run: 124 };
  assert.deepEqual(await newerPublication(base, ours, answer(live)), live);
  // An older run, the same commit, a PR preview or another repository is no excuse.
  assert.equal(await newerPublication(base, ours, answer({ ...live, run: 122 })), null);
  assert.equal(await newerPublication(base, ours, answer({ ...live, head: ours.head })), null);
  assert.equal(await newerPublication(base, ours, answer({ ...live, pr: 7 })), null);
  assert.equal(await newerPublication(base, ours, answer({ ...live, repository: "someone/else" })), null);
  assert.equal(await newerPublication(base, ours, async () => new Response("", { status: 404 })), null);
});

test("deployed verification ignores only Cloudflare's injected bot-detection script", async () => {
  const page = "<!doctype html><html><body><main></main>\n  </body>\n</html>\n";
  const injected = page.replace(
    "</body>",
    "<script>window.__CF$cv$params={r:'a6ce',t:'MTc5'};(function(){if(!document.body)return;var s=document.createElement('script');document.head.appendChild(s);})();</script></body>",
  );
  assert.equal(withoutEdgeInjection("armory/index.html", Buffer.from(injected)).toString(), page);
  assert.equal(withoutEdgeInjection("assets/a.js", Buffer.from(injected)).toString(), injected);
  const other = page.replace("</body>", "<script>alert(1)</script></body>");
  assert.equal(withoutEdgeInjection("index.html", Buffer.from(other)).toString(), other);

  const original = process.env.GITHUB_REPOSITORY;
  process.env.GITHUB_REPOSITORY = repository;
  try {
    const base = "https://example.com/pr-preview/pr-42/";
    const build = { ...manifest(), files: { "index.html": hash(page) } };
    const serve = (body) => async (url) => new Response(url.pathname.endsWith("revision.json") ? JSON.stringify(build) : body);
    await verifyPublished(base, head, 42, serve(injected));
    await assert.rejects(verifyPublished(base, head, 42, serve(other)), /missing or stale/);
  } finally {
    if (original === undefined) delete process.env.GITHUB_REPOSITORY;
    else process.env.GITHUB_REPOSITORY = original;
  }
});
