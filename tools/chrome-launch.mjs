// Starts headless Chrome for the capture tools and waits for its DevTools port.
// On a busy hosted runner (a dozen capture jobs starting at once) Chrome can
// take well over 15 s to write DevToolsActivePort, and now and then it never
// does. So each try waits up to a minute, and a stuck Chrome is killed and
// started again with a fresh profile folder.
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

// args must not name --user-data-dir; each try gets its own profile folder.
// Returns {chrome, port, profile, log}: log() gives Chrome's recent stderr.
export async function launchChrome(chromePath, args, { tries = 3, waitMs = 60000, prefix = "sector-control-chrome-" } = {}) {
  let lastLog = "";
  for (let attempt = 1; attempt <= tries; attempt++) {
    const profile = await mkdtemp(join(tmpdir(), prefix));
    const chrome = spawn(chromePath, [`--user-data-dir=${profile}`, ...args], { stdio: ["ignore", "ignore", "pipe"] });
    let chromeLog = "",
      spawnError = null;
    chrome.stderr.on("data", (b) => {
      chromeLog = (chromeLog + b).slice(-20000);
    });
    chrome.on("error", (e) => {
      spawnError = e;
    });
    const end = Date.now() + waitMs;
    let port;
    while (!port && Date.now() < end && chrome.exitCode === null && !spawnError) {
      try {
        port = (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0];
      } catch {
        await delay(100);
      }
    }
    if (port) return { chrome, port, profile, log: () => chromeLog };
    if (spawnError) throw Error(`Could not start Chrome at ${chromePath}: ${spawnError.message}. Set CHROME_PATH.`);
    const why =
      chrome.exitCode !== null ? `exited with code ${chrome.exitCode}` : `wrote no DevTools port in ${Math.round(waitMs / 1000)} s`;
    console.warn(`Chrome ${why} (try ${attempt} of ${tries})`);
    lastLog = chromeLog;
    chrome.kill("SIGKILL");
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
  throw Error(`Chrome did not start after ${tries} tries: ` + lastLog.slice(-2000));
}
