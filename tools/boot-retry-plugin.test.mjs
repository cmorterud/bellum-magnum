import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";
import { bootRetryHash, bootRetryPlugin, bootRetrySnippet } from "./boot-retry-plugin.mjs";

const boot = { nodeName: "SCRIPT", src: "https://site.test/assets/boot-1.js" },
  style = { nodeName: "LINK", href: "https://site.test/assets/boot-1.css" };

// The snippet on a page whose files answer as `present(seconds)` says.
async function page({ present, state = null, seconds = 90, events = [["error", { target: boot }]] }) {
  let now = 0,
    timers = [];
  const listeners = [],
    seen = { reloads: 0, looks: 0, at: 0 };
  const history = { state, replaceState: (s) => (history.state = s) };
  vm.runInNewContext(bootRetrySnippet, {
    history,
    Date: { now: () => now },
    location: { reload: () => (seen.reloads++, (seen.at = now / 1000)) },
    document: { querySelectorAll: () => [boot, style] },
    fetch: async () => (seen.looks++, { ok: present(now / 1000) }),
    setTimeout: (run, ms) => timers.push({ run, at: now + ms }),
    addEventListener: (type, run) => listeners.push({ type, run }),
    removeEventListener: (type, run) => {
      const i = listeners.findIndex((l) => l.type === type && l.run === run);
      if (i >= 0) listeners.splice(i, 1);
    },
  });
  for (const [type, event] of events) for (const l of [...listeners]) if (l.type === type) l.run(event);
  for (; now <= seconds * 1000 && !seen.reloads; now += 500) {
    const due = timers.filter((t) => t.at <= now);
    timers = timers.filter((t) => t.at > now);
    for (const t of due) await t.run();
  }
  return { ...seen, state: history.state };
}

test("a page whose boot script is missing loads again once its files are there", async () => {
  const late = await page({ present: (s) => s >= 15, state: { game: true } });
  assert.equal(late.reloads, 1);
  assert.ok(late.at >= 15 && late.at <= 18, `reloaded at ${late.at} s`);
  assert.deepEqual({ ...late.state }, { game: true, bootRetry: 1 });
});

test("it stops: after a minute of missing files, and after three reloads", async () => {
  const gone = await page({ present: () => false });
  assert.equal(gone.reloads, 0);
  assert.ok(gone.looks > 20 && gone.looks < 70, `looked ${gone.looks} times`);
  assert.equal((await page({ present: () => true, state: { bootRetry: 3 } })).reloads, 0);
});

test("a loaded page, another site's script and a script error never reload", async () => {
  const present = () => true;
  const events = [
    [
      ["load", {}],
      ["error", { target: boot }],
    ],
    [["error", { target: { nodeName: "SCRIPT", src: "https://counter.test/count.js" } }]],
    [["error", { target: {} }]],
  ];
  for (const list of events) assert.equal((await page({ present, events: list })).reloads, 0);
});

test("the page gets the snippet the security policy allows", async () => {
  const html = bootRetryPlugin().transformIndexHtml.handler('<head>\n    <meta charset="UTF-8" />\n    <title>x</title>');
  assert.ok(html.indexOf(bootRetrySnippet) > html.indexOf("charset"));
  assert.ok(!bootRetrySnippet.includes("</"));
  const headers = await readFile(new URL("../worker/_headers", import.meta.url), "utf8");
  assert.ok(headers.includes(`script-src 'self' '${bootRetryHash}'`), `worker/_headers needs '${bootRetryHash}'`);
});
