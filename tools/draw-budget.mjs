// How much the graphics chip is given to draw on every battlefield, against a
// limit for each (tools/draw-budget.json). A PR that goes over fails: what it
// adds has to be made cheaper, or the limit raised in the same PR with a reason.
//   npm run build && npm run check:drawing            every battlefield
//   npm run check:drawing -- verdun,village           some
//   npm run check:drawing -- verdun --groups          and what the triangles are spent on
//   npm run check:drawing -- verdun --write           sets the limit from what is drawn now
//   npm run check:drawing -- --dist <dir>             another build
//   npm run check:drawing -- spring-offensive --with flagjobs=1   a thing on trial, against today's limit
//
// The player stands at each flag with everybody round him and looks four ways
// (src/app/draw-budget-review.ts), at High, every shadow drawn afresh. The most
// triangles and draw calls in one of those views are what counts. Nothing is
// drawn for it: the page's WebGL draw calls do nothing here, so a battlefield
// takes seconds without a graphics chip, and the machine's speed changes
// nothing. Shell bursts, wrecks and the fallen are not in the scene.
import { spawn } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { glArgs } from "./browser-gl.mjs";
import { launchBrowser } from "./browser-launch.mjs";
import { offeredMapIds } from "./map-ids.mjs";

const limitsFile = fileURLToPath(new URL("draw-budget.json", import.meta.url));
/** Room above what is drawn on the day a limit is set. */
export const headroom = 1.03;
/** A battlefield this far under its limit should have it lowered, or later additions eat what was saved. */
export const slack = 0.85;
const roundUp = (n, step) => Math.ceil(n / step) * step;
export const limitFor = ({ triangles, draws }) => ({
  triangles: roundUp(triangles * headroom, 10_000),
  draws: roundUp(draws * headroom, 5),
});

/** The dearest of a battlefield's views, triangles and draw calls each on their own. */
export const dearest = (views) => ({
  triangles: Math.max(...views.map((v) => v.triangles)),
  draws: Math.max(...views.map((v) => v.draws)),
  at: views.reduce((a, b) => (b.triangles > a.triangles ? b : a)),
});

const k = (n) => `${Math.round(n / 1000)}k`;
/** The table to show, what is over its limit, and which limits could come down. */
export function judge(measured, limits) {
  const over = [],
    roomy = [];
  const rows = measured.map(({ map, triangles, draws, at }) => {
    const limit = limits[map];
    if (!limit) {
      over.push(`${map} has no limit: run "npm run check:drawing -- ${map} --write"`);
      return `| ${map} | ${k(triangles)} | none | | ${draws} | none |`;
    }
    if (triangles > limit.triangles)
      over.push(`${map}: ${k(triangles)} triangles in a frame, limit ${k(limit.triangles)} (at ${at.place}, facing ${at.facing})`);
    if (draws > limit.draws) over.push(`${map}: ${draws} draw calls in a frame, limit ${limit.draws}`);
    if (triangles < limit.triangles * slack || draws < limit.draws * slack) roomy.push(map);
    return `| ${map} | ${k(triangles)} | ${k(limit.triangles)} | ${Math.round((triangles / limit.triangles) * 100)}% | ${draws} | ${limit.draws} |`;
  });
  const table = [
    "| Battlefield | Triangles | Limit | Used | Draw calls | Limit |",
    "| --- | ---: | ---: | ---: | ---: | ---: |",
    ...rows,
  ].join("\n");
  return { table, over, roomy };
}

const facings = { north: 0, east: Math.PI / 2, south: Math.PI, west: -Math.PI / 2 };

async function count(browser, base, map, extra) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.addInitScript(() => {
      // The same men, faces and grass every time.
      let seed = 1;
      Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const gl = WebGL2RenderingContext.prototype,
        extension = gl.getExtension;
      for (const call of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced", "drawRangeElements"])
        gl[call] = () => {};
      gl.getExtension = function (name) {
        const found = extension.call(this, name);
        if (found && /multi_draw/i.test(name)) for (const call in found) Object.defineProperty(found, call, { value: () => {} });
        return found;
      };
    });
    const options = "view=first&autoplay&playtest&renderReview&profile&video=0&duration=600&quality=high";
    await page.goto(`${base}?map=${map}&${options}${extra ? `&${extra}` : ""}`);
    const ready = { timeout: 120_000, polling: 200 };
    await page.waitForFunction(() => document.querySelector("#primary")?.disabled === false && window.sectorProfile, null, ready);
    // Held from its first moment: a second of fighting, more or less by the machine's speed, changes the count.
    await page.evaluate(() => {
      window.sectorRenderReview.manual();
      document.querySelector("#primary").click();
    });
    await page.waitForFunction(() => window.sectorRenderReview.state().frames >= 2, null, ready);
    const views = await page.evaluate(async (ways) => {
      const review = window.sectorRenderReview.drawBudget,
        views = [];
      for (const place of review.places())
        for (const [i, [facing, yaw]] of Object.entries(ways).entries()) {
          review.stand(place, yaw, !i);
          let last;
          // Grass, shadows and far models are laid a little every frame, so draw until the count stands
          // still. When he only turns, it does at once.
          for (let still = 0, frame = 0; still < (i ? 1 : 8) && frame < 150; frame++) {
            review.draw();
            const { total, groups } = await window.sectorProfile.breakdown();
            const now = { triangles: total.triangles + total.shadowTriangles, draws: total.draws + total.shadowDraws, groups };
            still = last && Math.abs(now.triangles - last.triangles) < 100 ? still + 1 : 0;
            last = now;
          }
          views.push({ place, facing, ...last });
        }
      return views;
    }, facings);
    if (errors.length) throw Error(errors.join("; "));
    const top = dearest(views);
    if (!(top.triangles > 0)) throw Error("nothing was counted");
    return { map, ...top };
  } catch (error) {
    throw Error(`${map}: ${error.message}${errors.length ? ` (${errors.join("; ")})` : ""}`);
  } finally {
    await page.close();
  }
}

async function main() {
  const args = process.argv.slice(2),
    after = (name, otherwise) => (args.includes(name) ? args[args.indexOf(name) + 1] : otherwise),
    maps = args[0] && !args[0].startsWith("--") ? args[0].split(",") : offeredMapIds,
    limits = JSON.parse(readFileSync(limitsFile, "utf8"));
  const unknown = maps.filter((map) => !offeredMapIds.includes(map));
  if (unknown.length) throw Error(`No battlefield called ${unknown.join(", ")}: ${offeredMapIds.join(", ")}`);
  const sitePath = process.env.PAGES_BASE_PATH ?? "/",
    port = Number(process.env.DRAW_BUDGET_PORT ?? 4186),
    base = `http://127.0.0.1:${port}${sitePath}`,
    vite = fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url));
  const server = spawn(
    process.execPath,
    [
      vite,
      "preview",
      "--host",
      "127.0.0.1",
      "--port",
      port,
      "--strictPort",
      "--base",
      sitePath,
      "--outDir",
      resolve(after("--dist", "dist")),
    ].map(String),
    { stdio: ["ignore", "ignore", "inherit"] },
  );
  const measured = [],
    waiting = [...maps];
  try {
    for (let tries = 0; !(await fetch(base).catch(() => undefined))?.ok; tries++) {
      if (tries > 60 || server.exitCode !== null) throw Error(`No game at ${base}: build it first`);
      await delay(500);
    }
    // A browser each: pages of one share the process that stands in for the graphics chip.
    await Promise.all(
      Array.from({ length: Number(after("--jobs", 3)) }, async () => {
        const browser = await launchBrowser("chromium", { args: [...glArgs(), "--mute-audio"] });
        try {
          for (let map = waiting.shift(); map; map = waiting.shift()) {
            const began = Date.now();
            measured.push(await count(browser, base, map, after("--with")));
            console.log(`${map} counted in ${Math.round((Date.now() - began) / 1000)} s`);
          }
        } finally {
          await browser.close();
        }
      }),
    );
  } finally {
    server.kill();
  }
  measured.sort((a, b) => maps.indexOf(a.map) - maps.indexOf(b.map));
  if (args.includes("--write")) {
    for (const m of measured) limits[m.map] = limitFor(m);
    const ordered = Object.fromEntries(offeredMapIds.filter((map) => limits[map]).map((map) => [map, limits[map]]));
    writeFileSync(limitsFile, `${JSON.stringify(ordered, null, 2)}\n`);
  }
  const { table, over, roomy } = judge(measured, limits);
  const say = (text) => {
    console.log(text);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
  };
  say(`### What a frame draws, at its dearest\n\n${table}`);
  if (roomy.length) say(`\nWell under the limit, which can come down (\`--write\`): ${roomy.join(", ")}.`);
  // What the triangles go to, for whoever has to find some to save.
  const show = args.includes("--groups") ? measured : measured.filter((m) => over.some((line) => line.startsWith(`${m.map}:`)));
  for (const { map, at } of show)
    say(
      `\n${map} at ${at.place}, facing ${at.facing}:\n\n| Drawn | Triangles in view | In shadows |\n| --- | ---: | ---: |\n${at.groups
        .slice(0, 12)
        .map((g) => `| ${g.name} | ${k(g.triangles)} | ${k(g.shadowTriangles)} |`)
        .join("\n")}`,
    );
  if (!over.length) return;
  console.error(
    `::error title=Too much to draw::${over.join("; ")}. Make what was added cheaper (docs/CI_PIPELINE.md, "Drawing budget"), or raise the limit in tools/draw-budget.json in this PR and say why.`,
  );
  process.exitCode = 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
