// A workflow that calls another must grant everything the called one's jobs ask
// for, even jobs it would skip: GitHub refuses to start it otherwise. PR checks
// call nothing, so they stayed green while production couldn't start (2026-12-22).
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

const folder = new URL("../.github/workflows/", import.meta.url);
const rank = { none: 0, read: 1, write: 2 };

/** The `permissions:` block at an indent, as { scope: level }; undefined without one. */
function permissions(lines, indent) {
  const pad = " ".repeat(indent),
    at = lines.findIndex((line) => line.startsWith(`${pad}permissions:`));
  if (at < 0) return undefined;
  const found = {};
  for (const line of lines.slice(at + 1)) {
    if (/^\s*(#.*)?$/.test(line)) continue;
    const [, scope, level] = line.match(new RegExp(`^${pad}  ([\\w-]+): (\\w+)`)) ?? [];
    if (!scope) break;
    found[scope] = level;
  }
  return found;
}
function read(file) {
  const lines = readFileSync(new URL(file, folder), "utf8").split("\n"),
    start = lines.indexOf("jobs:"),
    jobs = [];
  for (const line of lines.slice(start + 1)) {
    const name = line.match(/^ {2}([\w-]+):/)?.[1];
    if (name) jobs.push({ name, lines: [] });
    else jobs.at(-1)?.lines.push(line);
  }
  const own = permissions(lines.slice(0, start), 0);
  return jobs.map((job) => ({
    name: job.name,
    grants: permissions(job.lines, 4) ?? own,
    calls: job.lines.join("\n").match(/^ {4}uses: \.\/\.github\/workflows\/(\S+)/m)?.[1],
  }));
}

test("a workflow grants what the workflow it calls asks for", () => {
  let calls = 0;
  const short = [];
  for (const file of readdirSync(folder).filter((name) => name.endsWith(".yml")))
    for (const job of read(file)) {
      if (!job.calls) continue;
      calls++;
      for (const inner of read(job.calls))
        for (const [scope, level] of Object.entries(inner.grants ?? {}))
          if (rank[level] > rank[job.grants?.[scope] ?? "none"])
            short.push(`${file} (${job.name}) must grant ${scope}: ${level} for ${job.calls} (${inner.name})`);
    }
  assert.ok(calls >= 2, "found the workflows that call others");
  assert.deepEqual(short, []);
});
