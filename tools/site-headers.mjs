// The headers production sends with every page (worker/_headers, the /* rule),
// for the servers that show a build here: a policy that would break the game
// then breaks a check first.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const file = new URL("../worker/_headers", import.meta.url);

/** The /* rule's headers, as written. @returns {Record<string, string>} */
export function siteHeaders(text = readFileSync(file, "utf8")) {
  const headers = {};
  let everywhere = false;
  for (const line of text.split("\n")) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    if (!/^\s/.test(line)) everywhere = line.trim() === "/*";
    else if (everywhere) headers[line.slice(0, line.indexOf(":")).trim()] = line.slice(line.indexOf(":") + 1).trim();
  }
  return headers;
}

/**
 * The same security policy for a build served from this machine: its co-op
 * Worker answers on another port, and nobody listens for reports.
 */
export function localPolicy(text) {
  const policy = siteHeaders(text)["Content-Security-Policy"];
  return {
    "Content-Security-Policy": policy
      .replace("connect-src 'self'", "connect-src 'self' http://127.0.0.1:* ws://127.0.0.1:* http://localhost:* ws://localhost:*")
      .replace(/; report-uri [^;]*/, ""),
  };
}

/** The hash a policy needs for each inline script of a page (a data block, such as JSON, isn't run and needs none). */
export function inlineScriptHashes(html) {
  return [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi)]
    .filter(([, attributes]) => !/\bsrc\s*=/i.test(attributes) && !/\btype\s*=\s*["']?application\/(ld\+)?json/i.test(attributes))
    .map(([, , code]) => `sha256-${createHash("sha256").update(code).digest("base64")}`);
}
