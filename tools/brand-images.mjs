// Generates the browser icons and the link preview (og:image / twitter:image).
//   node tools/brand-images.mjs                 icons + public/social-preview.png (1200x630)
//   node tools/brand-images.mjs --github        .github/social-preview.png (1280x640, under 1 MB),
//                                               uploaded by hand under Settings > General > Social preview
//   node tools/brand-images.mjs --out <dir>     write somewhere else
// Icons are rasterized from public/favicon.svg. The preview is composited
// from real battle stills in docs/media/social, so it takes seconds and needs
// no build. Re-film those with `node tools/readme-media.mjs --social` when the
// game's look changes (tools/readme-set-pieces.mjs frames them).
// A new name or address needs no code change (npm run brand does both sizes):
//   BRAND_NAME="Over the Bags" SITE_URL=https://overthebags.com/ node tools/brand-images.mjs
// (tools/site.mjs holds the defaults the page head uses too).
// Needs Chrome: CHROME_PATH overrides.
import { createServer } from "node:http";
import { readFile, writeFile, rm, mkdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { launchChrome } from "./chrome-launch.mjs";
import { siteConfig } from "./site.mjs";

const argv = process.argv.slice(2),
  github = argv.includes("--github");
const outAt = argv.indexOf("--out"),
  out = resolve(outAt >= 0 ? argv[outAt + 1] : github ? ".github" : "public");
const size = github ? { width: 1280, height: 640 } : { width: 1200, height: 630 };
const site = siteConfig();
const brand = {
  name: site.name,
  url: site.displayUrl,
  eyebrow: process.env.BRAND_EYEBROW ?? "First World War · Free in your browser",
  tagline: process.env.BRAND_TAGLINE ?? "Zero hour, the creeping barrage, and the stretcher bearers bringing your mates back in.",
  // The memorial-capitals wordmark (docs/brand) replaces the typed name when it belongs to this name.
  // BRAND_WORDMARK=none types the name instead, e.g. while trying out another name.
  wordmark: process.env.BRAND_WORDMARK ?? (site.name === "Bellum Magnum" ? "docs/brand/wordmark-stacked-light.svg" : "none"),
};
// The hero fills the frame; the four tiles are the fronts and the wounded.
const stills = resolve("docs/media/social");
const hero = { file: "zero-hour.jpg", caption: "Zero hour · Spring Offensive, 1918" };
const tiles = [
  { file: "verdun.jpg", caption: "Verdun · Fleury in ruins" },
  { file: "ypres.jpg", caption: "Ypres · in the rain" },
  { file: "gallipoli.jpg", caption: "Gallipoli · Anzac Cove" },
  { file: "stretcher.jpg", caption: "Stretcher bearers" },
];
const chromePath =
  process.env.CHROME_PATH ??
  (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome");
const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const dataUrl = async (file, type) => `data:${type};base64,${(await readFile(file)).toString("base64")}`;

const pages = new Map();
const server = createServer((req, res) => {
  const page = pages.get(new URL(req.url, "http://localhost").pathname);
  if (!page) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(page);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const { chrome, port, profile } = await launchChrome(
  chromePath,
  ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--mute-audio", "--hide-scrollbars", "about:blank"],
  { prefix: "sector-control-brand-" },
);
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page");
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let seq = 0;
const pending = new Map();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
});
const send = (method, params = {}) =>
  new Promise((ok, fail) => {
    const id = ++seq;
    pending.set(id, (m) => (m.error ? fail(Error(method + ": " + m.error.message)) : ok(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const until = async (expression, ms = 30000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if (await evaluate(expression)) return;
    } catch (e) {
      if (!/context/.test(String(e))) throw e;
    }
    await delay(100);
  }
  throw Error("Timed out: " + expression);
};
const viewport = (width, height, scale = 1) =>
  send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false });
const capture = async () => Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64");
const show = async (html) => {
  const path = `/${pages.size + 1}.html`;
  pages.set(path, html);
  await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}${path}` });
  await until(`document.readyState==='complete'&&[...document.images].every(i=>i.complete)`);
  await evaluate("document.fonts.ready.then(()=>true)");
};

function preview({ width, height }, images) {
  const mark = images.wordmark ? `<img class="mark" alt="${escape(brand.name)}" src="${images.wordmark}">` : "";
  // Every length scales with the frame so 1200x630 and 1280x640 match.
  const u = width / 1280,
    px = (n) => `${Math.round(n * u)}px`;
  const words = brand.name.trim().split(/\s+/),
    lines =
      words.length > 1
        ? [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")]
        : words;
  const longest = Math.max(...lines.map((l) => l.length)),
    title = Math.min(96, Math.floor(560 / (longest * 0.62)));
  return `<!doctype html><meta charset="utf-8"><style>
  html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden;background:#2a221b}
  body{font-family:Inter,"Helvetica Neue",Arial,sans-serif;color:#edf0e7;position:relative}
  .hero{position:absolute;top:0;left:${px(120)};width:${px(1280)};height:${height}px;object-fit:cover}
  .shade{position:absolute;inset:0;background:linear-gradient(90deg,#2a221b 0,#2a221b ${px(330)},#2a221be0 ${px(500)},#2a221b60 ${px(720)},#2a221b00 ${px(900)}),linear-gradient(0deg,#2a221bcc 0,#2a221b00 ${px(170)})}
  .copy{position:absolute;left:${px(56)};top:${px(46)};width:${px(600)}}
  .eyebrow{font-size:${px(17)};letter-spacing:.2em;font-weight:700;color:#d9a441;text-transform:uppercase}
  .mark{display:block;width:${px(430)};margin:${px(-6)} 0 ${px(-6)} ${px(-33)}}
  h1{margin:${px(12)} 0 ${px(14)};font-size:${px(title)};line-height:.92;font-weight:800;letter-spacing:-.02em;text-transform:uppercase}
  p{margin:0;width:${px(470)};font-size:${px(25)};line-height:1.28;color:#d5d9ce}
  .tiles{position:absolute;left:${px(56)};bottom:${px(64)};display:grid;grid-template-columns:repeat(4,${px(204)});gap:${px(12)}}
  figure{margin:0;position:relative;height:${px(128)};border-radius:${px(7)};overflow:hidden;border:${px(2)} solid #edf0e733;box-shadow:0 ${px(6)} ${px(18)} #0008}
  figure img{width:100%;height:100%;object-fit:cover;display:block}
  figcaption{position:absolute;left:0;right:0;bottom:0;padding:${px(18)} ${px(10)} ${px(7)};font-size:${px(15)};font-weight:700;background:linear-gradient(0deg,#1c1611ee,#1c161100)}
  .heroCaption{position:absolute;right:${px(28)};top:${px(24)};font-size:${px(15)};font-weight:700;letter-spacing:.04em;padding:${px(6)} ${px(11)};background:#2a221bbb;border-radius:${px(5)};color:#d9a441}
  .url{position:absolute;left:${px(56)};bottom:${px(24)};font-size:${px(18)};color:#b8c4c0;letter-spacing:.02em}
  .url b{color:#edf0e7;font-weight:700}
 </style>
 <img class="hero" src="${images.hero}"><div class="shade"></div>
 <div class="heroCaption">${escape(hero.caption)}</div>
 <div class="copy"><div class="eyebrow">${escape(brand.eyebrow)}</div>${mark || `<h1>${lines.map(escape).join("<br>")}</h1>`}<p>${escape(brand.tagline)}</p></div>
 <div class="tiles">${tiles.map((t, i) => `<figure><img src="${images.tiles[i]}"><figcaption>${escape(t.caption)}</figcaption></figure>`).join("")}</div>
 <div class="url"><b>Play free</b> · ${escape(brand.url)}</div>`;
}

try {
  await mkdir(out, { recursive: true });
  if (!github) {
    // Icons: transparent outside the rounded square.
    const svg = await readFile(resolve("public/favicon.svg"), "utf8");
    await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
    for (const [name, side] of [
      ["favicon-32.png", 32],
      ["apple-touch-icon.png", 180],
      ["icon-192.png", 192],
      ["icon-512.png", 512],
    ]) {
      await viewport(side, side);
      await show(
        `<style>html,body{margin:0;background:transparent}img{display:block;width:${side}px;height:${side}px}</style><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}">`,
      );
      await writeFile(join(out, name), await capture());
    }
    await send("Emulation.setDefaultBackgroundColorOverride", {});
  }
  const images = {
    hero: await dataUrl(join(stills, hero.file), "image/jpeg"),
    tiles: await Promise.all(tiles.map((t) => dataUrl(join(stills, t.file), "image/jpeg"))),
    wordmark: brand.wordmark === "none" ? null : await dataUrl(resolve(brand.wordmark), "image/svg+xml"),
  };
  await viewport(size.width, size.height);
  await show(preview(size, images));
  const png = await capture();
  if (github && png.length > 1_000_000)
    throw Error(`GitHub's social preview must be under 1 MB; this one is ${Math.round(png.length / 1024)} KB`);
  await writeFile(join(out, "social-preview.png"), png);
  console.log(
    `Wrote ${github ? "the GitHub social preview" : "icons and the link preview"} to ${out} (${Math.round(png.length / 1024)} KB)`,
  );
} finally {
  ws.close();
  chrome.kill();
  server.close();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
