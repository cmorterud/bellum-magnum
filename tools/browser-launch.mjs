// One way to open every browser the playable check and browser unit tests
// cover: Playwright's own builds (chromium, firefox, webkit), the installed
// Chrome and Edge (chrome, msedge: the Windows runner), and real Safari
// through safaridriver (safari: the macOS runner).
import { chromium, firefox, webkit } from "playwright-core";
import { launchSafari } from "./safari-page.mjs";

export const browserNames = ["chromium", "chrome", "msedge", "firefox", "webkit", "safari"];

/** The engine a browser name runs: chrome and msedge are Chromium, safari is WebKit. */
export const engineOf = (name) => ({ chrome: "chromium", msedge: "chromium", safari: "webkit" })[name] ?? name;

/**
 * Opens `name` with Playwright launch options (ignored for Safari).
 * CHROME_PATH=/usr/bin/google-chrome runs that Chrome for chromium.
 */
export async function launchBrowser(name, options = {}) {
  if (name === "safari") return launchSafari();
  if (name === "chrome" || name === "msedge") return chromium.launch({ ...options, channel: name });
  const engine = { chromium, firefox, webkit }[name];
  if (!engine) throw Error(`Unknown browser ${name} (${browserNames.join(", ")})`);
  const chromePath = name === "chromium" ? process.env.CHROME_PATH : undefined;
  return engine.launch({ ...options, ...(chromePath ? { executablePath: chromePath } : {}) });
}
