// Temporary: does Safari on this Mac draw a battle, with and without ?phone=1?
import { execFileSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { launchSafari } from "./safari-page.mjs";
const base = "http://127.0.0.1:4173",
  out = "playtest-artifacts/phone";
await mkdir(out, { recursive: true });
const browser = await launchSafari();
const page = await browser.newPage({ viewport: { width: 852, height: 393 } });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message.slice(0, 300)));
page.on("console", (m) => /error|warning/.test(m.type()) && console.log("CONSOLE", m.text().slice(0, 300)));
const look = () =>
  page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => {
          const told = [];
          for (const c of [...document.querySelectorAll("canvas")].slice(0, 6)) {
            const t = { id: c.id || c.className || c.parentElement?.id, size: [c.width, c.height], box: [c.clientWidth, c.clientHeight] };
            try {
              const s = document.createElement("canvas");
              s.width = 32;
              s.height = 16;
              const x = s.getContext("2d");
              x.drawImage(c, 0, 0, 32, 16);
              const d = x.getImageData(0, 0, 32, 16).data,
                seen = new Set();
              for (let i = 0; i < d.length; i += 4) seen.add(d[i] + "," + d[i + 1] + "," + d[i + 2]);
              t.colours = seen.size;
            } catch (e) {
              t.error = String(e);
            }
            if (c.id === "game")
              try {
                const g = c.getContext("webgl2");
                t.lost = g?.isContextLost();
                t.code = g?.getError();
              } catch (e) {
                t.glError = String(e);
              }
            told.push(t);
          }
          done(told);
        }),
      ),
  );
const cases = {
  control: "/?map=railhead&play=1&quality=low&difficulty=recruit",
  full: "/?map=railhead&play=1&quality=high&difficulty=recruit",
  phone: "/?phone=1",
  small: "/?phone=1&pixels=50&shadows=0",
};
for (const [name, address] of Object.entries(cases)) {
  try {
    await page.goto(base + address);
    await delay(2000);
    await page.evaluate(() => document.querySelector(".phone-go")?.click());
    await page.waitForFunction(() => !!document.querySelector(".loading-cover.ready"), null, { timeout: 90000 });
    console.log(name, "ready", JSON.stringify(await look()));
    await page.evaluate(() => document.querySelector(".cover-go").click());
    for (const s of [2, 6, 12]) {
      await delay(s === 2 ? 2000 : 5000);
      console.log(name, s, JSON.stringify(await look()), JSON.stringify(await page.evaluate(() => window.__matchState())));
      execFileSync("screencapture", ["-x", `${out}/${name}-${s}.png`]);
    }
  } catch (e) {
    console.log(name, "FAILED", String(e).slice(0, 400));
  }
}
await page.drain();
await browser.close();
