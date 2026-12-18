import test from "node:test";
import assert from "node:assert/strict";
import { despatchesFrom, releaseChanges } from "./despatches.mjs";

const body = (lines) =>
  `Deployed to https://bellummagnum.com/ from \`abc1234\`.\n\n## What's Changed\n${lines.join("\n")}\n\n**Full Changelog**: x`;
const pr = (title, user, n) => `* ${title} by @${user} in https://github.com/o/r/pull/${n}`;
const release = (tag, at, lines) => ({
  tag_name: tag,
  published_at: at,
  html_url: `https://github.com/o/r/releases/tag/${tag}`,
  body: body(lines),
});

test("reads each change a person made, without the reviewer's measurements", () => {
  assert.deepEqual(
    releaseChanges(
      body([
        pr("Gas masks for every army", "cmorterud", 305),
        pr("Re-render the README GIFs", "github-actions[bot]", 303),
        pr("Co-op room: faster route rebuilds (Spring tick p95 22 -> 11 ms)", "cmorterud", 301),
      ]),
    ).map((c) => [c.title, c.pr]),
    [
      ["Gas masks for every army", 305],
      ["Co-op room: faster route rebuilds", 301],
    ],
  );
});

test("the newest three stamped releases with a change, newest first", () => {
  const list = despatchesFrom([
    release("v2026.12.07.9", "2026-12-07T03:27:31Z", [pr("Nine", "a", 9)]),
    release("v2026.12.07.19", "2026-12-07T22:42:48Z", [pr("Nineteen", "a", 19)]),
    release("v2026.12.07.18", "2026-12-07T13:23:04Z", [pr("Renders", "github-actions[bot]", 18)]),
    release("v2026.12.07.17", "2026-12-07T05:49:01Z", [pr("Seventeen", "a", 17)]),
    release("nightly", "2026-12-08T00:00:00Z", [pr("Not a stamp", "a", 20)]),
    { ...release("v2026.12.08.1", "2026-12-08T01:00:00Z", [pr("Draft", "a", 21)]), draft: true },
  ]);
  assert.deepEqual(
    list.map((d) => [d.tag, d.date, d.changes[0].title]),
    [
      ["v2026.12.07.19", "2026-12-07", "Nineteen"],
      ["v2026.12.07.17", "2026-12-07", "Seventeen"],
      ["v2026.12.07.9", "2026-12-07", "Nine"],
    ],
  );
  assert.deepEqual(despatchesFrom({ message: "Bad credentials" }), []);
});
