// Pages site for the game's old address, codymorterud.com/sector-control/.
// Every page forwards to the same path on bellummagnum.com, keeping the query
// and hash, so old links and co-op invites (?coop=...) still land in the game.
// Usage: node tools/old-address.mjs <output dir>
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { siteConfig } from "./site.mjs";

// Where a visitor at `location` on the old address belongs.
// It runs in the page as written (no imports), so keep it self-contained.
export function forwardURL(location, site) {
  const prefix = "/sector-control";
  const path = location.pathname === prefix || location.pathname.startsWith(prefix + "/") ? location.pathname.slice(prefix.length) : "/";
  return new URL(path.replace(/^\/+/, ""), site).href + location.search + location.hash;
}

// The game's settings and service record live in this origin's localStorage,
// which bellummagnum.com cannot read. The page hands them over once, in the
// hash (never sent to a server): src/carry-over.ts on the new address takes
// what it doesn't already have and folds the service records together.
// Self-contained like forwardURL; only keys starting sector-control-.
export function carryHash(storage) {
  const carried = {};
  let size = 0;
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith("sector-control-")) continue;
      const value = storage.getItem(key);
      if (typeof value !== "string" || (size += key.length + value.length) > 48000) continue;
      carried[key] = value;
    }
  } catch (e) {
    return "";
  }
  if (!Object.keys(carried).length) return "";
  const bytes = new TextEncoder().encode(JSON.stringify(carried));
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return "#carry=" + btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function forwardPage(site = siteConfig().url, name = siteConfig().name) {
  const escaped = site.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<meta name="bellum-magnum-forward" content="${escaped}">
<meta name="bellum-magnum-carry" content="1">
<link rel="canonical" href="${escaped}">
<title>${name} has moved</title>
<script>
${forwardURL}
${carryHash}
var target = forwardURL(location, ${JSON.stringify(site)});
var carry = '';
try { carry = location.hash ? '' : carryHash(localStorage); } catch (e) { carry = ''; }
location.replace(target + carry);
</script>
<noscript><meta http-equiv="refresh" content="0; url=${escaped}"></noscript>
</head>
<body style="background:#2a221b;color:#ece4d0;font:18px Georgia,serif;text-align:center;padding-top:20vh">
<p>${name} has moved to <a style="color:#d9a441" href="${escaped}">${site.replace(/^https:\/\/|\/$/g, "")}</a>.</p>
</body>
</html>
`;
}

export async function writeOldAddress(dir) {
  const page = forwardPage();
  // index.html for the root, armory/ for its own page, 404.html for any other path.
  for (const file of ["index.html", "armory/index.html", "404.html"]) {
    await mkdir(join(dir, file, ".."), { recursive: true });
    await writeFile(join(dir, file), page);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  if (!process.argv[2]) throw Error("Usage: node tools/old-address.mjs <output dir>");
  await writeOldAddress(process.argv[2]);
}
