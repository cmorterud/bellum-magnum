import assert from "node:assert/strict";
import test from "node:test";
import { alarmRules, pattern } from "../src/error-pattern.ts";
import { code, parseTold, plan, rules } from "./error-alerts.mjs";

const now = Date.parse("2026-12-29T12:00:00Z");
const row = (message, over = {}) => ({
  ...{ timestamp: "2026-12-29 11:00:00", kind: "error", build: "abc1234", map: "ypres", browser: "safari", os: "mac" },
  ...{ message, location: "main-BKq9Bhu5.js:6:68616", stack: "f@main-BKq9Bhu5.js:6:68616", weight: 1 },
  ...over,
});
const many = (n, message, over) => Array.from({ length: n }, () => row(message, over));
const issue = (todo, state = "open") => ({ number: 7, state, body: todo.body });

test("an error keeps its pattern from build to build", () => {
  const a = pattern(
    "error",
    "[frame] TypeError: undefined is not an object (evaluating 'n[n.length-1].topSlope')",
    "z3@main-BKq9Bhu5.js:6:68616",
  );
  const b = pattern("error", "TypeError: undefined is not an object (evaluating 'aB[aB.length-1].topSlope')", "Q@main-D_-5Bh9u.js:9:1");
  assert.equal(a, b);
  assert.notEqual(a, pattern("error", "TypeError: x.leftSlope is undefined", "main-BKq9Bhu5.js:6:1"));
});

test("a new error opens an issue once, and the next new one is a comment", () => {
  const first = plan(undefined, [row("TypeError: boom")], [], now);
  assert.equal(first.action, "open");
  assert.match(first.body, /New: `TypeError: boom`/);
  assert.equal(plan(issue(first), [row("TypeError: boom")], [], now).action, "none");
  const second = plan(issue(first), [row("TypeError: boom"), row("RangeError: other")], [], now);
  assert.equal(second.action, "comment");
  assert.match(second.comment, /RangeError: other/);
  assert.doesNotMatch(second.comment, /boom/);
  assert.match(second.body, /New: `TypeError: boom`/);
  assert.equal(Object.keys(parseTold(second.body)).length, 2);
});

test("a known error is told only when it jumps", () => {
  const history = [row("TypeError: old", { weight: 58 })]; // two a day
  assert.equal(plan(undefined, many(5, "TypeError: old"), history, now).action, "none");
  const jump = plan(undefined, many(6, "TypeError: old"), history, now);
  assert.match(jump.body, /Much more often than usual: `TypeError: old`/);
  assert.equal(plan(issue(jump), many(12, "TypeError: old"), history, now).action, "none");
  assert.equal(plan(issue(jump), many(18, "TypeError: old"), history, now).action, "comment");
});

test("one crashed page or cut-off room is no alarm, three are", () => {
  const lost = (n) => many(n, "The page closed without warning (battle)", { kind: "lost", location: "", stack: "" });
  assert.equal(plan(undefined, lost(alarmRules.newCrash - 1), [], now).action, "none");
  assert.match(plan(undefined, lost(alarmRules.newCrash), [], now).body, /Crashed pages, 3 reports/);
  assert.equal(plan(undefined, [row("[room] The room stopped in the middle of a battle", { kind: "server" })], [], now).action, "none");
});

test("closes after three quiet days, and a later issue doesn't repeat what it told", () => {
  const first = plan(undefined, [row("TypeError: boom")], [], now);
  assert.equal(plan(issue(first), [], [], now + rules.quietMs - 7200e3).action, "none");
  const close = plan(issue(first), [], [], now + rules.quietMs + 1);
  assert.equal(close.action, "close");
  assert.equal(plan(issue(close, "closed"), [row("TypeError: boom")], [], now).action, "none");
  const next = plan(issue(close, "closed"), [row("RangeError: other")], [], now);
  assert.equal(next.action, "open");
  assert.doesNotMatch(next.body.split("<!-- told")[0], /boom/);
  assert.equal(Object.keys(parseTold(next.body)).length, 2);
});

test("report text can't leave its code marks, link or name anyone", () => {
  assert.equal(
    code("a` @someone <b> | https://evil.example/x wss://h/coop/room-key\n# hi"),
    "`a  @someone  b    (address) (address) # hi`",
  );
  assert.equal(code("mail me@example.com"), "`mail (address)`");
  assert.equal(code("z3@main-BKq9Bhu5.js:6:1"), "`z3@main-BKq9Bhu5.js:6:1`");
  const forged = plan(undefined, [row('x --> <!-- told {"a":1} -->')], [], now);
  assert.equal(Object.keys(parseTold(forged.body)).length, 1);
});
