// How clearly a player hears the danger nearest him: real bot battles
// (tools/battle-ear.ts) rendered through the game's own mixer, each dangerous
// sound measured against everything else sounding at that moment.
//
//   node tools/audio-mix.mjs [--root checkout] [--wav dir] ear.json ...
//
// "over" is how far (dB) the danger stands above the rest, "drowned" the share
// below it by 3 dB or more. "squash" is what the limiter takes off the whole mix.
import { createServer } from "vite";
import { createRequire } from "node:module";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { wav } from "./audio-clips/wav.mjs";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};
const root = resolve(flag("--root") ?? "."),
  out = flag("--wav");
if (root !== resolve(".")) {
  mkdirSync(join(root, "tools/audio-clips"), { recursive: true });
  for (const f of ["index.html", "page.ts"]) copyFileSync(resolve("tools/audio-clips", f), join(root, "tools/audio-clips", f));
}
if (out) mkdirSync(out, { recursive: true });
const { chromium } = createRequire(import.meta.url)("playwright");
const server = await createServer({
  root,
  configFile: join(root, "vite.config.ts"),
  // Its own, so several can run side by side.
  cacheDir: join(tmpdir(), `audio-mix-${process.pid}`),
  server: { port: 0, host: "127.0.0.1" },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const middle = (xs, q = 0.5) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))] ?? Number.NaN;
const every = [];
const report = (name, rows) => {
  for (const kind of [...new Set(rows.map((r) => r.kind))].sort()) {
    const over = rows.filter((r) => r.kind === kind).map((r) => r.over);
    console.log(
      `${name.padEnd(20)} ${kind.padEnd(9)} n ${String(over.length).padStart(4)}  over ${middle(over).toFixed(1).padStart(6)} dB  drowned ${((100 * over.filter((x) => x < -3).length) / over.length).toFixed(0).padStart(3)}%  unheard ${rows.filter((r) => r.kind === kind && r.level < -80).length}`,
    );
  }
};
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("page error:", e.message));
  await page.goto(`${server.resolvedUrls.local[0]}tools/audio-clips/index.html`);
  await page.waitForFunction(() => "measureMix" in window, null, { timeout: 120000 });
  for (const file of args) {
    const battle = JSON.parse(readFileSync(file, "utf8")),
      name = basename(file, ".json");
    if (out) {
      const clip = await page.evaluate((b) => window.renderBattle(b), battle);
      writeFileSync(join(out, `${name}.wav`), wav(clip));
      continue;
    }
    const m = await page.evaluate((b) => window.measureMix(b), battle);
    every.push(...m.rows);
    report(name, m.rows);
    console.log(
      `${name.padEnd(20)} squash median ${middle(m.squash).toFixed(1)} dB, worst tenth ${middle(m.squash, 0.1).toFixed(1)} dB; loudness ${m.loud.toFixed(1)}; played ${m.stats.played}, dropped ${m.stats.dropped}, stolen ${m.stats.stolen}`,
    );
  }
  if (!out) report("ALL", every);
} finally {
  await browser.close();
  await server.close();
}
