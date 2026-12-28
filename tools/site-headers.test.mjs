import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { inlineScriptHashes, localPolicy, siteHeaders } from "./site-headers.mjs";

const root = new URL("../", import.meta.url);

test("the security policy blocks, and lets no unknown inline script through", () => {
  const headers = siteHeaders();
  const policy = headers["Content-Security-Policy"];
  assert.ok(policy, "worker/_headers sends Content-Security-Policy");
  assert.equal(headers["Content-Security-Policy-Report-Only"], undefined);
  const scripts = policy.split(";").find((rule) => rule.trim().startsWith("script-src "));
  assert.doesNotMatch(scripts, /'unsafe-inline'|'unsafe-eval'|\*|http:|data:|blob:/);
  assert.deepEqual(scripts.match(/https:\S+/g), ["https://static.cloudflareinsights.com"]);
});

test("every page's own inline script is on the policy's list, and none runs script from an attribute", async () => {
  const policy = siteHeaders()["Content-Security-Policy"];
  const pages = execFileSync("git", ["ls-files", "*.html"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .filter((page) => page && !page.startsWith("tools/"));
  assert.ok(pages.includes("index.html") && pages.includes("public/armoury/index.html"));
  for (const page of pages) {
    const html = await readFile(new URL(page, root), "utf8");
    for (const hash of inlineScriptHashes(html)) assert.ok(policy.includes(`'${hash}'`), `worker/_headers needs '${hash}' for ${page}`);
    assert.doesNotMatch(html, /<[a-z][^>]*\son[a-z]+\s*=|href\s*=\s*["']?javascript:/i, `${page} runs script from an attribute`);
  }
});

test("a build served here gets the same policy, with this machine's Worker allowed", () => {
  const local = localPolicy()["Content-Security-Policy"];
  assert.match(local, /connect-src 'self' http:\/\/127\.0\.0\.1:\* ws:/);
  assert.doesNotMatch(local, /report-uri/);
  const scripts = (policy) => policy.match(/script-src [^;]*/)[0];
  assert.equal(scripts(local), scripts(siteHeaders()["Content-Security-Policy"]));
});

test("inline scripts are told from data blocks and files", () => {
  assert.deepEqual(inlineScriptHashes(`<script type="application/ld+json">{}</script><script type="module" src="/a.js"></script>`), []);
  assert.equal(inlineScriptHashes("<script>1</script>").length, 1);
  assert.deepEqual(inlineScriptHashes("<script>1</script >"), inlineScriptHashes("<script>1</script>"));
});
