// Temporary: how long Safari stands still when the page becomes 47 pixels lower and higher again.
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { launchBrowser } from "./browser-launch.mjs";
const map = process.argv[2] ?? "railhead";
const preview = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", "4180", "--strictPort", "--base", "/"], { stdio: "ignore" });
for (let i = 0; i < 60 && !(await fetch("http://127.0.0.1:4180").then((r) => r.ok, () => false)); i++) await delay(500);
const browser = await launchBrowser("safari", { headless: true });
const page = await browser.newPage({ viewport: { width: 1300, height: 700 } });
await page.goto(`http://127.0.0.1:4180/?map=${map}&autoplay=1&intro=0&pace=0&quality=medium`);
await delay(40000);
await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.id === "primary" && b.offsetParent)?.click());
await delay(5000);
await page.evaluate(() => {
  const w = (window.__w = { raf: [], page: [] });
  const raf = () => { w.raf.push(performance.now()); requestAnimationFrame(raf); };
  requestAnimationFrame(raf); setInterval(() => w.page.push(performance.now()), 5);
  const lock = () => document.querySelector("#game");
  window.__take = (on) => { Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => (on ? lock() : null) }); if (on) { const stop = (e) => e.stopImmediatePropagation(); document.dispatchEvent(new Event("pointerlockchange")); } };
});
const rect = await browser.command("GET", "/window/rect");
const size = (h) => browser.command("POST", "/window/rect", { ...rect, height: rect.height - h });
const waits = async (label, act) => {
  const from = await page.evaluate(() => performance.now());
  await act(); await delay(4000);
  const r = await page.evaluate((from) => { const now = performance.now(), gap = (l) => { let m = 0, p; for (const t of [...l, now]) { if (p !== undefined && t > from) m = Math.max(m, t - p); p = t; } return Math.round(m); }; const c = document.querySelector("#game"); return { picture: gap(window.__w.raf), page: gap(window.__w.page), pictures: window.__w.raf.filter((t) => t > from).length, inner: document.documentElement.clientHeight, canvas: c.height, held: document.body.style.height }; }, from);
  console.log(label.padEnd(18), JSON.stringify(r));
};
for (let i = 0; i < 4; i++) for (const held of [false, true]) {
  const name = held ? "kept" : "follows";
  await waits(`${name} usual`, async () => {});
  await page.evaluate((on) => window.__take(on), held);
  await waits(`${name} bar up`, () => size(47));
  await waits(`${name} bar gone`, () => size(0));
  await page.evaluate((on) => window.__take(on), false);
}
await browser.close(); preview.kill(); process.exit(0);
