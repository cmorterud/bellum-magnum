import assert from "node:assert/strict";
import test from "node:test";
import { findPassedRun, findTimingsRun } from "./prior-checks.mjs";

const tree = "a".repeat(40);
const repositoryId = 42;
// A fake GitHub API: artifacts by name, and each run's workflow file.
function fakeApi(artifacts, paths) {
  const calls = [];
  const api = async (path) => {
    calls.push(path);
    const name = path.match(/^actions\/artifacts\?name=([^&]+)/)?.[1];
    if (name) return { artifacts: artifacts.filter((a) => a.name === name) };
    const run = path.match(/^actions\/runs\/(\d+)$/)?.[1];
    if (run) return { path: paths[run] };
    throw Error("Unexpected API call " + path);
  };
  return { api, calls };
}
const record = (kind, id, extra = {}) => ({
  name: `${kind}-tree-${tree}`,
  expired: false,
  workflow_run: { id, repository_id: repositoryId, head_repository_id: repositoryId },
  ...extra,
});
const find = (api, kind = "tested", runId = 999) => findPassedRun({ api, repositoryId, runId, tree, kind });

test("reuses a PR checks run that passed the tests on this tree", async () => {
  const { api } = fakeApi([record("tested", 1)], { 1: ".github/workflows/ci.yml" });
  assert.equal(await find(api), "1");
});

test("reuses a Production deploy run too", async () => {
  const { api } = fakeApi([record("rendered", 2)], { 2: ".github/workflows/production.yml" });
  assert.equal(await find(api, "rendered"), "2");
});

test("keeps tests and renders apart: a test pass never skips the renders", async () => {
  const { api } = fakeApi([record("tested", 1)], { 1: ".github/workflows/ci.yml" });
  assert.equal(await find(api, "rendered"), "");
});

test("reuses a run that played this tree, and nothing else stands in for it", async () => {
  const played = fakeApi([record("playable", 7)], { 7: ".github/workflows/ci.yml" });
  assert.equal(await find(played.api, "playable"), "7");
  const tested = fakeApi([record("tested", 1), record("rendered", 2)], { 1: ".github/workflows/ci.yml", 2: ".github/workflows/ci.yml" });
  assert.equal(await find(tested.api, "playable"), "");
});

test("ignores expired records, forks, other workflows and this run itself", async () => {
  const { api } = fakeApi(
    [
      record("tested", 3, { expired: true }),
      record("tested", 4, { workflow_run: { id: 4, repository_id: repositoryId, head_repository_id: 7 } }),
      record("tested", 5),
      record("tested", 999),
    ],
    {
      3: ".github/workflows/ci.yml",
      4: ".github/workflows/ci.yml",
      5: ".github/workflows/visual-comparison.yml",
      999: ".github/workflows/ci.yml",
    },
  );
  assert.equal(await find(api), "");
});

test("looks only for this exact tree", async () => {
  const other = { ...record("tested", 6), name: `tested-tree-${"b".repeat(40)}` };
  const { api, calls } = fakeApi([other], { 6: ".github/workflows/ci.yml" });
  assert.equal(await find(api), "");
  assert.match(calls[0], new RegExp(`name=tested-tree-${tree}&`));
});

test("rejects a malformed tree instead of matching loosely", async () => {
  const { api } = fakeApi([], {});
  await assert.rejects(findPassedRun({ api, repositoryId, runId: 1, tree: "abc", kind: "tested" }), /Invalid tree/);
});

test("finds the newest pipeline run that measured test timings, skipping forks and other workflows", async () => {
  const timings = (id, extra = {}) => ({
    name: "test-timings",
    expired: false,
    workflow_run: { id, repository_id: repositoryId, head_repository_id: repositoryId },
    ...extra,
  });
  const { api } = fakeApi(
    [
      timings(10, { workflow_run: { id: 10, repository_id: repositoryId, head_repository_id: 7 } }),
      timings(11, { expired: true }),
      timings(12),
      timings(13),
    ],
    {
      10: ".github/workflows/ci.yml",
      11: ".github/workflows/ci.yml",
      12: ".github/workflows/coverage.yml",
      13: ".github/workflows/production.yml",
    },
  );
  assert.equal(await findTimingsRun({ api, repositoryId }), "13");
});

test("finds no timings when no run left any", async () => {
  const { api } = fakeApi([], {});
  assert.equal(await findTimingsRun({ api, repositoryId }), "");
});
