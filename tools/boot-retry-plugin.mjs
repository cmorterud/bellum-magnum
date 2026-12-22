// Puts tools/boot-retry-snippet.js inline at the top of every built page. Inline,
// because a file of its own could be missing just as the page's others are. The
// security policy (worker/_headers) allows it by its hash; the test compares them.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const bootRetrySnippet = `\n${readFileSync(new URL("./boot-retry-snippet.js", import.meta.url), "utf8")}`;
export const bootRetryHash = `sha256-${createHash("sha256").update(bootRetrySnippet).digest("base64")}`;

/** @returns {import("vite").Plugin} */
export function bootRetryPlugin() {
  return {
    name: "boot-retry",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      // After the charset, which has to be in the page's first kilobyte.
      handler: (html) => html.replace(/<meta charset=[^>]*>/i, (charset) => `${charset}\n    <script>${bootRetrySnippet}</script>`),
    },
  };
}
