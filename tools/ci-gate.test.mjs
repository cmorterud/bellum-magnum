// PRs run a short list of checks and production every one (Cody, 2026-12-27).
// This runs the real script of ci.yml's checks-passed job, so a check moved
// off PRs can't also stop guarding the deploy.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
const step = workflow.slice(workflow.indexOf("- name: Require every check this run owes"));
const script = step
  .slice(step.indexOf("run: |\n") + 7)
  .split("\n")
  .reduce(
    (lines, line) => (lines.done || (line && !line.startsWith("          ")) ? Object.assign(lines, { done: true }) : [...lines, line]),
    [],
  )
  .join("\n");

const passes = (env) => spawnSync("bash", ["-e", "-c", script], { env: { PATH: process.env.PATH, ...env } }).status === 0;

const production = {
  GITHUB_EVENT_NAME: "schedule",
  BUILD_RESULT: "success",
  TEST_RESULT: "success",
  COOP_RESULT: "success",
  PLAYABLE_RESULT: "success",
  FIRST_BATTLE_RESULT: "success",
  RENDER_RESULT: "success",
  QUICK_PLAY_RESULT: "skipped",
  SPEED_RESULT: "skipped",
  DRAWING_RESULT: "skipped",
  HUD_RESULT: "skipped",
  DEPLOY_NOW: "false",
  SKIP_TESTS: "false",
};
const pr = {
  ...production,
  GITHUB_EVENT_NAME: "pull_request",
  RENDER_MAPS: "false",
  COOP_RESULT: "skipped",
  PLAYABLE_RESULT: "skipped",
  FIRST_BATTLE_RESULT: "skipped",
  RENDER_RESULT: "skipped",
  QUICK_PLAY_RESULT: "success",
  SPEED_RESULT: "success",
  DRAWING_RESULT: "success",
  HUD_RESULT: "success",
};

test("a deploy needs every check to pass", () => {
  assert.ok(passes(production));
  for (const check of ["BUILD", "TEST", "COOP", "PLAYABLE", "FIRST_BATTLE", "RENDER"])
    for (const result of ["failure", "skipped", "cancelled"])
      assert.ok(!passes({ ...production, [`${check}_RESULT`]: result }), `${check} ${result}`);
});

test("a PR needs its short list, and the maps only with the label", () => {
  assert.ok(passes(pr));
  for (const check of ["BUILD", "TEST", "QUICK_PLAY", "SPEED", "DRAWING", "HUD"])
    for (const result of ["failure", "skipped", "cancelled"])
      assert.ok(!passes({ ...pr, [`${check}_RESULT`]: result }), `${check} ${result}`);
  assert.ok(!passes({ ...pr, RENDER_MAPS: "true" }));
  assert.ok(passes({ ...pr, RENDER_MAPS: "true", RENDER_RESULT: "success" }));
  // The labels couldn't be read: the maps run, and count.
  assert.ok(!passes({ ...pr, RENDER_MAPS: "" }));
});

test("a PR's quick battle never stands in for a deploy's play checks", () => {
  const record = workflow.slice(workflow.indexOf("- name: Record that this source tree was played"));
  assert.match(
    record.slice(0, record.indexOf("uses:")),
    /needs\.playable\.result == 'success' && needs\.first-battle\.result == 'success' && needs\.coop-browser\.result == 'success'/,
  );
});

test("nothing passes before the shards are shown to have run every test file", () => {
  const job = workflow.slice(workflow.indexOf("  checks-passed:")),
    guard = job.indexOf("node tools/test-timings.mjs --files");
  assert.ok(guard > 0 && guard < job.indexOf("- name: Name the source tree that passed"));
  const step = job.slice(job.lastIndexOf("\n      - ", guard), guard);
  assert.match(step, /if: needs\.tests\.result == 'success'\n/);
  assert.doesNotMatch(step, /continue-on-error/);
});
