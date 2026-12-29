import assert from "node:assert/strict";
import { test } from "node:test";
import { likeliest, rows, together } from "./analytics-engine.mjs";

const at = (second, message = "x") => ({ timestamp: `2026-12-29 03:05:${second}`, message });

test("reports missing from some answers are all found, and none is counted twice", async () => {
  const a = at("39"),
    b = at("42"),
    c = at("30", "y");
  // b came in twice within a second; one copy of the database holds everything double.
  const answers = [[], [b, b, a], [a], [b, b, b, b, a, a, c, c], [b, b, a, c], [c]];
  assert.deepEqual(together(answers), [b, b, a, c]);
  // Found as often once as twice: once.
  assert.deepEqual(together([[a, a], [a]]), [a]);
  let asked = 0;
  const found = await rows("SELECT timestamp FROM field_reports", {}, async () => answers[asked++] ?? []);
  assert.equal(asked, 10);
  assert.deepEqual(found, [b, b, a, c]);
});

test("totals come from the answer given most often, and never from an empty one while there is another", async () => {
  const right = [{ page: "/", reports: 12 }],
    less = [{ page: "/", reports: 3 }];
  assert.deepEqual(likeliest([[], [], [], less, right, right]), right);
  assert.deepEqual(likeliest([[], []]), []);
  let asked = 0;
  const same = async () => (asked++, right);
  assert.deepEqual(await rows("SELECT page, SUM(x) AS reports FROM t GROUP BY page", {}, same), right);
  assert.equal(asked, 4);
});
