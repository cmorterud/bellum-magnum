// A page whose script never ends answers nothing, and Playwright waits for the
// answer for good: on 2026-12-28 one such battle held a Mac for 82 minutes and
// left no word of why. This gives an answer a time limit, and says which
// function the page was in when it ran out.
import { setTimeout as delay } from "node:timers/promises";

export class FrozenPage extends Error {}

/** Has every page.evaluate() of this page fail with the page's call stack once it goes `limitMs` without an answer. */
export async function watchForFreeze(page, limitMs = 60_000) {
  // The debugger has to be in before the page freezes: nothing new attaches after. Chromium only.
  const cdp = await page
    .context()
    .newCDPSession(page)
    .catch(() => undefined);
  await cdp?.send("Debugger.enable");
  const ask = page.evaluate.bind(page);
  page.evaluate = async (...question) => {
    const over = new AbortController(),
      answer = ask(...question);
    try {
      return await Promise.race([
        answer,
        delay(limitMs, undefined, { signal: over.signal }).then(async () => {
          throw new FrozenPage(`the page froze: no answer for ${limitMs / 1000} s ${await whereIsIt(cdp)}`);
        }),
      ]);
    } finally {
      over.abort();
      answer.catch(() => {});
    }
  };
}

async function whereIsIt(cdp) {
  if (!cdp) return "(this browser can't say where)";
  const paused = new Promise((resolve) => cdp.once("Debugger.paused", resolve));
  cdp.send("Debugger.pause").catch(() => {});
  const stop = await Promise.race([paused, delay(5000)]);
  if (!stop) return "(not in its own script: the browser or the graphics driver has it)";
  const frames = [];
  for (const { functionName, location, url } of stop.callFrames.slice(0, 12)) {
    const { scriptSource = "" } = await cdp.send("Debugger.getScriptSource", { scriptId: location.scriptId }).catch(() => ({})),
      // A built file is a few very long lines, so a bit of the code says more than its place.
      line = scriptSource.split("\n")[location.lineNumber] ?? "",
      code = line.slice(Math.max(0, location.columnNumber - 60), location.columnNumber + 60).trim();
    frames.push(
      `${functionName || "(no name)"} ${url.split("/").pop()}:${location.lineNumber + 1}:${location.columnNumber + 1} \`${code}\``,
    );
  }
  cdp.send("Debugger.resume").catch(() => {});
  return `in ${frames.join(" < ")}`;
}

/** Closes a browser, or gives up on one that won't. */
export const closeBrowser = (browser) => Promise.race([browser.close().catch(() => {}), delay(20_000, undefined, { ref: false })]);
