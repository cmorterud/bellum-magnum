#!/usr/bin/env node
// Records which programs (shaders) each battlefield draws with, for
// src/program-list.json: the browser then makes them while a visitor still
// reads the website (src/programs-ahead.ts).
//
//   npm run programs [-- <map> ...]
//
// Run it after a change to a shader, a material or a map's look. A list that is
// out of date breaks nothing: the first visit is slower by the programs missing.
// It needs no graphics card: the page asks for its programs and draws nothing.
// CHROME_PATH names the browser. A few seconds a map after the build.
import { execFileSync } from "node:child_process";
import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { preview } from "vite";
import { listed, listPrograms, programsOf } from "../src/program-list.ts";
import { CDP } from "./cdp.mjs";
import { launchChrome } from "./chrome-launch.mjs";
import { programWatcher } from "./program-watcher.mjs";

const root = resolve(import.meta.dirname, ".."),
  file = join(root, "src/program-list.json"),
  outDir = "dist-programs";
const every = (await readdir(join(root, "src/layouts"))).filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5)),
  asked = process.argv.slice(2).filter((name) => !name.startsWith("-")),
  // Newcomers' own first: a battlefield the list doesn't know gets the first one's.
  first = (map) => (map === "spring-offensive" ? 0 : 1);
const unknown = asked.filter((map) => !every.includes(map));
if (unknown.length) throw Error(`No such map: ${unknown.join(", ")}`);

/** The page's draws, left out: software drawing takes a minute a map, and the programs are asked for all the same. */
const drawNothing = `for (const name of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced", "drawRangeElements"])
  WebGL2RenderingContext.prototype[name] = () => {};`;

execFileSync(process.execPath, [join(root, "node_modules/vite/bin/vite.js"), "build", "--outDir", outDir, "--logLevel", "warn"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, BUNDLE_BUDGET: "off" },
});
const server = await preview({ root, preview: { port: 0, host: "127.0.0.1" }, build: { outDir }, logLevel: "warn" }),
  base = server.resolvedUrls.local[0];
const { chrome, port, profile } = await launchChrome(process.env.CHROME_PATH ?? "/usr/bin/google-chrome", [
  "--headless=new",
  "--remote-debugging-port=0",
  "--use-angle=swiftshader",
  "--enable-unsafe-swiftshader",
  "--window-size=1600,900",
  "about:blank",
]);

/** What a battlefield asks for at a graphics level. A laptop with built-in graphics starts at Low, whose programs are its own. */
async function record(map, quality) {
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json(),
    socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done) => socket.addEventListener("open", done, { once: true }));
  const page = new CDP(socket);
  await page.send("Page.enable");
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: programWatcher + ";" + drawNothing });
  await page.send("Page.navigate", { url: `${base}?map=${map}&play=1&quality=${quality}&earlyprograms=0` });
  const until = Date.now() + 180_000;
  while (!(await page.evaluate("!!document.querySelector('.cover-go:not([hidden])')").catch(() => false))) {
    if (Date.now() > until) throw Error(`${map}: the start button never came`);
    await delay(250);
  }
  const programs = JSON.parse(await page.evaluate("JSON.stringify(window.__programs)"));
  await page.send("Page.close");
  return programs;
}

try {
  const before = JSON.parse(await readFile(file, "utf8")),
    seen = {};
  for (const quality of ["high", "low"])
    for (const map of every.toSorted((a, b) => first(a) - first(b))) {
      const name = listed(map, quality);
      if (asked.length && !asked.includes(map) && before.maps[name]) seen[name] = programsOf(before, name);
      else {
        seen[name] = await record(map, quality);
        const known = new Set(before.maps[name] ? programsOf(before, name).map((program) => JSON.stringify(Object.values(program))) : []),
          fresh = seen[name].filter(
            ({ vertex, fragment, attributes }) => !known.has(JSON.stringify([vertex, fragment, attributes])),
          ).length;
        console.log(`${name}: ${seen[name].length} programs, ${fresh} of them new`);
      }
    }
  // A line of the list on each line of the file, so that a search or a change shows only its own.
  const { lines, programs, maps } = listPrograms(seen),
    rows = (list) => `[\n${list.map((row) => JSON.stringify(row)).join(",\n")}\n]`;
  await writeFile(file, `{"maps":${JSON.stringify(maps)},\n"lines":${rows(lines)},\n"programs":${rows(programs)}}\n`);
} finally {
  chrome.kill("SIGKILL");
  await server.close();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
  await rm(join(root, outDir), { recursive: true, force: true });
}
