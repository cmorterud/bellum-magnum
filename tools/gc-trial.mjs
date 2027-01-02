import { webkit } from "playwright-core";
const b = await webkit.launch({ logger: { isEnabled: (n) => n === "browser", log: (_n, _s, m) => process.stderr.write(String(m).replace(/^\[pid=\d+\]\[err\] ?/, "") + "\n") } });
const c = await b.newContext({ viewport: { width: 852, height: 393 }, isMobile: true, hasTouch: true });
const p = await c.newPage(); p.on("pageerror", (e) => console.log("ERR", e.message));
await p.goto(`http://127.0.0.1:4173/?phone=1&next=1&map=${process.argv[2]}&automove=1&pixels=10&shadows=0`);
const t0 = Date.now(), at = (m) => { const s = `==== ${((Date.now() - t0) / 1000).toFixed(0)} s ${m}`; console.log(s); process.stderr.write(s + "\n"); };
await p.waitForSelector(".loading-cover.ready", { timeout: 240000 }); at("loaded");
await p.evaluate(() => document.querySelector(".cover-go").click());
await p.waitForTimeout(3000); await p.touchscreen.tap(500, 200);
for (let i = 0; i < 8; i++) { await p.waitForTimeout(15000); at("played " + (await p.evaluate(() => window.__matchState?.().tick))); }
await b.close();
