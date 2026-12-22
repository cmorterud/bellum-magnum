// Listening clips of the battle's weapon sounds, rendered through the game's
// own mixer (tools/audio-clips/page.ts) in headless Chromium.
//
//   node tools/weapon-audio-clips.mjs [--out dir] [--root checkout] [--old] [scene ...]
// The score is music[:army], or music-battle[:army] with a fight under it.
//
// --root renders another checkout (for a before/after); --old renders it as
// the mixer before the sound bank, leaving out what it never voiced.
import { createServer } from "vite";
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};
const out = resolve(flag("--out") ?? "playtest-artifacts/audio-clips");
const root = resolve(flag("--root") ?? ".");
const old = args.includes("--old") ? (args.splice(args.indexOf("--old"), 1), true) : false;
const scenes = args.length
  ? args
  : ["rifles", "machine-guns", "pistols-tankgewehr", "handling", "distance", "under-fire", "artillery", "spaces", "flamethrower", "battle"];

// An older checkout has no harness of its own: lend it this one.
if (root !== resolve(".")) {
  mkdirSync(join(root, "tools/audio-clips"), { recursive: true });
  for (const f of ["index.html", "page.ts"]) copyFileSync(resolve("tools/audio-clips", f), join(root, "tools/audio-clips", f));
}
mkdirSync(out, { recursive: true });
// Playwright is not a dependency of the game: use the one installed with the browser.
const { chromium } = createRequire(import.meta.url)("playwright");
const server = await createServer({
  root,
  configFile: join(root, "vite.config.ts"),
  server: { port: 0, host: "127.0.0.1" },
  logLevel: "error",
});
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("page error:", e.message));
  await page.goto(`${url}tools/audio-clips/index.html`);
  await page.waitForFunction(() => "renderScene" in window, null, { timeout: 120000 });
  for (const name of scenes) {
    const started = Date.now();
    const clip = await page.evaluate(([n, o]) => window.renderScene(n, o), [name, old]);
    const samples = Buffer.from(clip.pcm, "base64"),
      n = samples.length / 4,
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
    samples.copy(data, 44);
    writeFileSync(join(out, `${name.replace(":", "-")}.wav`), data);
    console.log(
      `${name}: ${((Date.now() - started) / 1000).toFixed(1)} s, played ${clip.stats.played}, dropped ${clip.stats.dropped}, peak voices ${clip.stats.peakVoices}${clip.music ? `, music ${JSON.stringify(clip.music)}, bank ${JSON.stringify(clip.bank)}` : ""}`,
    );
  }
} finally {
  await browser.close();
  await server.close();
}
