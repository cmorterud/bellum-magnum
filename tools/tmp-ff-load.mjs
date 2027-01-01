// TEMPORARY: steps of a loading in Firefox on Windows, on the build in dist/.
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { launchBrowser } from "./browser-launch.mjs";
import { programWatcher } from "./program-watcher.mjs";
const base = "http://127.0.0.1:4187/";
const preview = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", "4187", "--strictPort", "--base", "/"], { stdio: "ignore" });
for (let i = 0; i < 60; i++) { if (await fetch(base).then((r) => r.ok, () => false)) break; await delay(500); }
const [name = "firefox", maps = "zeppelin,verdun", quality = "medium", extra = ""] = process.argv.slice(2);
// Draws left out: the runner has no graphics card, and they would take longer than the programs.
const noDraws = `for (const n of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced","drawRangeElements"]) WebGL2RenderingContext.prototype[n] = () => {};`;
for (const map of maps.split(","))
  for (let run = 0; run < 2; run++) {
    const browser = await launchBrowser(name, { headless: false, firefoxUserPrefs: { "webgl.force-enabled": true, "media.autoplay.default": 0 } });
    const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
    page.on("pageerror", (e) => console.log("   page error", e.message));
    page.on("console", (m) => m.type() === "error" && console.log("   console", m.text().slice(0, 300)));
    await page.addInitScript(programWatcher + ";" + noDraws);
    await page.goto(`${base}?map=${map}&play=1&quality=${quality}${extra}`);
    const went = await page.waitForFunction(() => performance.getEntriesByName("load:ready").length, null, { timeout: 180000 }).then(() => "ready", (e) => e.message);
    const said = await page.evaluate(() => ({ marks: performance.getEntriesByType("mark").filter((m) => m.name.startsWith("load:")).map((m) => `${m.name.slice(5)} ${(m.startTime / 1000).toFixed(1)}`).join(", "), programs: window.__programs.length, distinct: new Set(window.__programs.map((p) => JSON.stringify(p))).size }));
    console.log(`${map} ${quality} run ${run}: ${went}; ${said.marks}; programs ${said.programs} (${said.distinct} distinct)`);
    await browser.close();
  }
preview.kill();
