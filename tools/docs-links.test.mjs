import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const docs = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "*.md"], { cwd: root, encoding: "utf8" }).trim().split("\n");
const read = (file) => readFileSync(join(root, file), "utf8");

test("every relative link in the docs leads to a file", () => {
  const broken = docs
    .filter((file) => existsSync(join(root, file)))
    .flatMap((file) =>
      [...read(file).matchAll(/\]\((?!https?:|mailto:|#)([^)#\s]+)(?:#[^)]*)?\)/g)]
        .filter(([, target]) => !existsSync(join(root, dirname(file), target)))
        .map(([, target]) => `${file}: ${target}`),
    );
  assert.deepEqual(broken, []);
});

// The rules every coding session reads: a path or script renamed under them sends it the wrong way.
test("CLAUDE.md names only files and npm scripts that exist", () => {
  const text = read("CLAUDE.md");
  const { scripts } = JSON.parse(read("package.json"));
  const paths = [...text.matchAll(/(?<![\w/])((?:src|tools|docs|worker)\/[\w./-]*\w)/g)].map((m) => m[1]);
  assert.ok(paths.length > 5);
  assert.deepEqual(
    paths.filter((path) => !existsSync(join(root, path))),
    [],
  );
  assert.deepEqual(
    [...text.matchAll(/npm run ([\w:-]+)/g)].map((m) => m[1]).filter((name) => !scripts[name]),
    [],
  );
});
