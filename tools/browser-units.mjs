// Browser unit tests: checks whose answer depends on the JavaScript engine,
// run in node (the co-op Worker's V8) and in Chrome, Firefox and WebKit, and
// compared. Born of 2026-12-19, when Safari's Math functions gave map numbers
// different last bits, so its co-op map fingerprint never matched the
// Worker's ("This client has a different game version").
//
//   node tools/browser-units.mjs
//   PLAYABLE_BROWSERS=chromium,firefox,webkit CHROME_PATH=... (as playable-check.mjs)
import { createServer } from "node:http";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { chromium, firefox, webkit } from "playwright-core";

const engines = { chromium, firefox, webkit };
const browsers = (process.env.PLAYABLE_BROWSERS ?? "chromium").split(",").filter(Boolean);
const out = await mkdtemp(join(tmpdir(), "browser-units-"));
await build({
  entryPoints: { units: "tools/browser-units/units.ts" },
  bundle: true,
  splitting: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  outdir: out,
  define: { "import.meta.env": "{}" },
  logLevel: "error",
});

const units = await import(pathToFileURL(join(out, "units.js")).href);
const packets = await units.makePackets();
const run = async (u, packets) => ({
  mapRevisions: await u.mapRevisions(),
  readPackets: u.readPackets(packets),
  numberPrinting: u.numberPrinting(),
});
const expected = await run(units, packets);

const types = { ".js": "text/javascript", ".html": "text/html" };
const server = createServer(async (req, res) => {
  const path = req.url === "/" ? "/index.html" : (req.url ?? "/").split("?")[0];
  if (path === "/index.html") {
    res.writeHead(200, { "content-type": "text/html" });
    res.end(`<!doctype html><script type="module">import * as u from "/units.js"; window.units = u;</script>`);
    return;
  }
  try {
    const body = await readFile(join(out, normalize(path).replace(/^(\.\.[/\\])+/, "")));
    res.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/`;

let failed = false;
function compare(label, name, got, want) {
  if (Array.isArray(want)) {
    const bad = want.flatMap((w, i) => (got?.[i] === w ? [] : [i]));
    if (bad.length) {
      failed = true;
      console.log(`FAIL ${label} ${name}: ${bad.length} of ${want.length} differ from node (first at ${bad[0]})`);
    } else console.log(`ok   ${label} ${name} (${want.length})`);
    return;
  }
  const bad = Object.keys(want).filter((k) => got?.[k] !== want[k]);
  if (bad.length) {
    failed = true;
    console.log(`FAIL ${label} ${name}: ${bad.map((k) => `${k} ${got?.[k]} != node ${want[k]}`).join(", ")}`);
  } else console.log(`ok   ${label} ${name} (${Object.keys(want).length})`);
}

try {
  for (const name of browsers) {
    const engine = engines[name];
    if (!engine) throw Error(`Unknown browser ${name} (chromium, firefox or webkit)`);
    const chromePath = name === "chromium" ? process.env.CHROME_PATH : undefined;
    const browser = await engine.launch(chromePath ? { executablePath: chromePath } : {});
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(url);
      await page.waitForFunction(() => window.units, null, { timeout: 60_000 });
      const got = await page.evaluate(
        async (packets) => ({
          mapRevisions: await window.units.mapRevisions(),
          readPackets: window.units.readPackets(packets),
          numberPrinting: window.units.numberPrinting(),
        }),
        packets,
      );
      for (const key of Object.keys(expected)) compare(name, key, got[key], expected[key]);
      if (errors.length) {
        failed = true;
        console.log(`FAIL ${name} page errors: ${errors.join("; ")}`);
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  server.close();
}
if (failed) {
  console.error("::error::A browser engine disagrees with the co-op Worker (node)");
  process.exit(1);
}
