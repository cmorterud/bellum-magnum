// A listening clip of the landing page's soundscape, rendered offline through
// its own voices in headless Chromium (tools/landing-audio-clip/page.ts).
//
//   node tools/landing-audio-clip.mjs [--out file.wav] [--root checkout] [--seconds 40] [--near 1] [--seed 7]
//
// --root renders another checkout (for a before/after).
import { createServer } from "vite";
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const out = resolve(flag("--out", "playtest-artifacts/landing-sound.wav"));
const root = resolve(flag("--root", "."));
const seconds = Number(flag("--seconds", "40")),
  near = Number(flag("--near", "1")),
  seed = Number(flag("--seed", "7"));

// An older checkout has no harness of its own: lend it this one.
if (root !== resolve(".")) {
  mkdirSync(join(root, "tools/landing-audio-clip"), { recursive: true });
  for (const f of ["index.html", "page.ts"])
    copyFileSync(resolve("tools/landing-audio-clip", f), join(root, "tools/landing-audio-clip", f));
}
mkdirSync(dirname(out), { recursive: true });
// Playwright is not a dependency of the game: use the one installed with the browser.
const { chromium } = createRequire(import.meta.url)("playwright");
const server = await createServer({
  root,
  configFile: join(root, "vite.config.ts"),
  server: { port: 0, host: "127.0.0.1" },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("page error:", e.message));
  await page.goto(`${server.resolvedUrls.local[0]}tools/landing-audio-clip/index.html`);
  await page.waitForFunction(() => "renderClip" in window, null, { timeout: 120000 });
  const clip = await page.evaluate(([s, n, d]) => window.renderClip(s, n, d), [seconds, near, seed]);
  const n = clip.channels[0].length,
    data = Buffer.alloc(44 + n * 4);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + n * 4, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(clip.rate, 24);
  data.writeUInt32LE(clip.rate * 4, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    data.writeInt16LE(clip.channels[0][i], 44 + i * 4);
    data.writeInt16LE(clip.channels[1][i], 46 + i * 4);
  }
  writeFileSync(out, data);
  console.log(`${out}: ${seconds} s,`, clip.counts);
} finally {
  await browser.close();
  await server.close();
}
