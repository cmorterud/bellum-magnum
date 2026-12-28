import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { FrozenPage, watchForFreeze } from "./frozen-page.mjs";

/** A page that answers, or with `frozen` never does; its debugger stops in `spin`. */
function fakePage(frozen, debuggerWorks = true) {
  const cdp = Object.assign(new EventEmitter(), {
    async send(method) {
      if (method === "Debugger.pause")
        cdp.emit("Debugger.paused", {
          callFrames: [
            { functionName: "spin", url: "http://x/assets/main.js", location: { scriptId: "1", lineNumber: 0, columnNumber: 16 } },
          ],
        });
      return method === "Debugger.getScriptSource" ? { scriptSource: "function spin(){for(;;);}" } : {};
    },
  });
  return {
    context: () => ({ newCDPSession: async () => (debuggerWorks ? cdp : Promise.reject(Error("not Chromium"))) }),
    evaluate: (value) => (frozen ? new Promise(() => {}) : Promise.resolve(value)),
  };
}

test("a page that answers is left alone", async () => {
  const page = fakePage(false);
  await watchForFreeze(page, 50);
  assert.equal(await page.evaluate(7), 7);
});

test("a frozen page fails with the function it is in", async () => {
  const page = fakePage(true);
  await watchForFreeze(page, 20);
  await assert.rejects(
    page.evaluate(7),
    (error) => error instanceof FrozenPage && /in spin main\.js:1:17 `.*for\(;;\)/.test(error.message),
  );
});

test("a browser without the debugger still says that it froze", async () => {
  const page = fakePage(true, false);
  await watchForFreeze(page, 20);
  await assert.rejects(page.evaluate(7), /froze.*can't say where/);
});
