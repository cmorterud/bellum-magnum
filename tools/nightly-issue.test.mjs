import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { formatBody, parseBody, plan } from "./nightly-issue.mjs";

const run = (workflow, conclusion, day = "21") => ({
  workflow,
  conclusion,
  date: `2026-12-${day}T08:00:00Z`,
  sha: "0123456789abcdef",
  url: `https://github.com/o/r/actions/runs/${day}`,
});
const issue = (body) => ({ number: 7, body });

test("opens an issue on the first failure and counts the next ones on the same line", () => {
  const first = plan(undefined, run("Co-op simulated match (nightly)", "failure", "20"));
  assert.equal(first.action, "open");
  const second = plan(issue(first.body), run("Co-op simulated match (nightly)", "timed_out", "21"));
  assert.equal(second.action, "update");
  assert.deepEqual(parseBody(second.body).get("Co-op simulated match (nightly)"), {
    count: 2,
    since: "2026-12-20",
    date: "2026-12-21",
    sha: "0123456",
    url: "https://github.com/o/r/actions/runs/21",
  });
});

test("a pass removes only its own line, and the last one closes the issue", () => {
  const one = plan(undefined, run("Stall hunt (nightly)", "failure"));
  const two = plan(issue(one.body), run("GPU profile", "failure"));
  const left = plan(issue(two.body), run("Stall hunt (nightly)", "success"));
  assert.equal(left.action, "update");
  assert.deepEqual([...parseBody(left.body).keys()], ["GPU profile"]);
  assert.deepEqual(plan(issue(left.body), run("GPU profile", "success")), { action: "close", number: 7 });
});

test("a pass with nothing listed changes nothing", () => {
  assert.deepEqual(plan(undefined, run("GPU profile", "success")), { action: "none" });
  const body = formatBody(parseBody(plan(undefined, run("GPU profile", "failure")).body));
  assert.deepEqual(plan(issue(body), run("Test coverage", "success")), { action: "none" });
});

test("watches every scheduled workflow", () => {
  const dir = new URL("../.github/workflows/", import.meta.url);
  const read = (file) => readFileSync(new URL(file, dir), "utf8");
  const scheduled = readdirSync(dir)
    .map(read)
    .filter((text) => /^ {2}schedule:/m.test(text))
    .map((text) => text.match(/^name: (.+)$/m)[1]);
  const watched = [...read("nightly-issue.yml").matchAll(/^ {6}- (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(
    scheduled.filter((name) => !watched.includes(name)),
    [],
  );
});
