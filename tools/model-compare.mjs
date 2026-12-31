// Today's model beside the one made in Blender (art/), in the real game and
// the comic look: `node tools/model-compare.mjs <out.png> <what> [dist]` on a build.
//   gun:british,rifleman,primary       in the player's hands, at the hip and aimed
//   gun:british,rifleman,primary,0.5   and halfway through a reload; as many moments as you like
//   wreck:mark-iv                      the first such tank in the field, destroyed
//   at:x,y,z,tx,ty,tz                  a camera, metres above the ground under each point
// COMPARE_MAP picks the battlefield (spring-offensive), CHROME_PATH the browser.
import { mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, resolve, sep } from "node:path";
import { launchBrowser } from "./browser-launch.mjs";

const [out, what = "", dist = "dist"] = process.argv.slice(2);
const [kind, rest = ""] = what.split(":");
if (!out || !["gun", "wreck", "at"].includes(kind)) throw Error("node tools/model-compare.mjs <out.png> gun:…|wreck:…|at:… [dist]");
const root = resolve(dist),
  types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname),
    file = resolve(root, `.${path.endsWith("/") ? `${path}index.html` : path}`);
  try {
    if (!file.startsWith(root + sep)) throw Error("outside");
    const data = await readFile(file);
    res.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" }).end(data);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const open = () =>
  launchBrowser("chromium", {
    args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--mute-audio"],
  });

/** The pictures of one side, as PNG files. */
async function side(query) {
  // A browser each: a page behind another one draws nothing.
  const browser = await open();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", (e) => console.error(e.message));
  const map = process.env.COMPARE_MAP ?? "spring-offensive";
  await page.goto(
    `http://127.0.0.1:${server.address().port}/?map=${map}&view=first&autoplay&playtest&renderReview&video=0&duration=600&quality=high${query}`,
  );
  const wait = { timeout: 300_000 };
  await page.waitForFunction(() => document.querySelector("#primary")?.textContent.trim().startsWith("Play"), null, wait);
  await page.evaluate(() => document.querySelector("#primary").click());
  await page.waitForFunction(() => window.sectorRenderReview?.state().frames >= 2, null, wait);
  await page.addStyleTag({ content: "body *:not(canvas):not(:has(> canvas)):not(:has(canvas)){visibility:hidden!important}" });
  await page.evaluate(() => {
    // The page's own clock stands still between pictures: the battle would go on, and each frame takes a second or more here.
    window.filmClock = performance.now();
    performance.now = () => window.filmClock;
    // Only the battle itself: no minimap, no marks.
    const battle = [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    for (const c of document.querySelectorAll("canvas"))
      if (c !== battle && !battle.parentElement.isSameNode(c.parentElement)) c.parentElement.style.display = "none";
  });
  const shots = [],
    cost = [],
    shoot = async () => {
      shots.push((await page.screenshot({ timeout: 120_000 })).toString("base64"));
      console.log(`${query ? "Blender" : "today"}: picture ${shots.length}`);
    };
  const film = (s) => page.evaluate((s) => void ((window.filmClock += 200), window.sectorRenderReview.film(s, 6)), s);
  /** Long enough for a model asked for by the last picture to come. */
  const settle = () => page.waitForTimeout(1200);
  if (kind === "gun") {
    const [faction, kit, slot = "primary", ...loads] = rest.split(",");
    const pose = async (aimed, load) => {
      await page.evaluate(
        ([f, k, s, a, load]) => {
          const { range } = window.sectorRenderReview;
          if (!load || load.first) range.stand(f, k, s, a, { distance: 25, hp: 100, height: 1.25, still: true });
          if (load) range.load(load.at);
          window.filmClock += 17;
          range.frame(load ? 0.001 : 0.5, 0);
        },
        [faction, kit, slot, aimed, load],
      );
      await settle();
    };
    await pose(false);
    // The hands were made before the model came: wait for it to take its place.
    if (query) {
      const costs = () => page.evaluate(() => JSON.stringify(window.sectorRenderReview.range.cost())),
        before = await costs();
      for (let i = 0; i < 20 && (await costs()) === before; i++) await page.waitForTimeout(250);
      await page.evaluate(() => window.sectorRenderReview.range.frame(0.001, 0));
    }
    for (const aimed of [false, true]) {
      await pose(aimed);
      await shoot();
    }
    for (const [i, at] of loads.entries()) {
      await pose(false, { at: Number(at), first: !i });
      await shoot();
    }
    cost.push(await page.evaluate(() => window.sectorRenderReview.range.cost()));
  } else if (kind === "wreck") {
    await film({ x: 0, y: 3, z: 0, tx: 5, ty: 1, tz: 5, fov: 55 });
    await settle();
    const at = await page.evaluate((m) => window.sectorRenderReview.wreckTank(m), rest);
    // Ahead and to its left, then square on its left side and from above.
    const from = (ahead, left, up) => ({
      x: at.x + Math.sin(at.yaw) * ahead - Math.cos(at.yaw) * left,
      z: at.z - Math.cos(at.yaw) * ahead - Math.sin(at.yaw) * left,
      y: up,
      tx: at.x,
      ty: 1.4,
      tz: at.z,
      fov: 50,
    });
    await film(from(6.5, 7, 2.4));
    await settle();
    for (const view of [from(6.5, 7, 2.4), from(1, 7.5, 4.5)]) {
      await film(view);
      await settle();
      await shoot();
    }
  } else {
    const [x, y, z, tx, ty, tz] = rest.split(",").map(Number);
    for (let i = 0; i < 2; i++) {
      await film({ x, y, z, tx, ty, tz, fov: 50 });
      await settle();
    }
    await shoot();
  }
  await browser.close();
  return { shots, cost: cost[0] };
}

try {
  const [today, blender] = await Promise.all([side(""), side("&blender")]);
  const browser = await open(),
    page = await browser.newPage({ viewport: { width: 1932, height: 600 } });
  const cell = (png) => `<img src="data:image/png;base64,${png}">`;
  const said = (c) => (c ? `<small>: ${c.triangles.toLocaleString("en")} triangles in ${c.draws} pieces</small>` : "");
  await page.setContent(
    `<meta charset="utf-8"><style>body{margin:0;display:grid;grid-template-columns:960px 960px;gap:12px;background:#fff;font:700 28px sans-serif;color:#222}img{width:960px;display:block}p{margin:10px 14px 0}small{font-weight:400}</style>
    <p>Today, made by code${said(today.cost)}</p><p>Made in Blender${said(blender.cost)}</p>${today.shots.map((png, i) => cell(png) + cell(blender.shots[i])).join("")}`,
  );
  await mkdir(dirname(resolve(out)), { recursive: true });
  await page.screenshot({ path: out, fullPage: true });
  await browser.close();
  console.log(out);
} finally {
  server.close();
}
