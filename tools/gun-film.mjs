// Films every weapon firing one shot at one man, frame by frame, and lays the
// frames side by side: does the shot, the hit mark and the man's flinch land
// as one beat? `node tools/gun-film.mjs [dist] [out] [names, by commas]` on a build.
// Each frame is half a tick (a 60 Hz display). Chrome from CHROME_PATH.
import { createServer } from "node:http";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { launchChrome } from "./chrome-launch.mjs";
import { CDP } from "./cdp.mjs";

// name, army, kit, slot, aimed, metres to the man, his health, where the sights lie (m above his feet), what is fitted to the gun
export const films = [
  ["smle", "british", "rifleman", "primary", true, 25, 100, 1.25],
  ["smle-hip", "british", "rifleman", "primary", false, 8, 100, 1.25],
  ["smle-far", "british", "rifleman", "primary", true, 60, 100, 1.25],
  ["smle-head", "british", "rifleman", "primary", true, 25, 100, 1.68],
  ["smle-kill", "british", "rifleman", "primary", true, 25, 20, 1.25],
  ["gewehr", "german", "rifleman", "primary", true, 25, 100, 1.25],
  ["lebel", "french", "rifleman", "primary", true, 25, 100, 1.25],
  ["scoped", "british", "marksman", "primary", true, 60, 100, 1.25],
  ["lewis", "british", "support", "primary", true, 25, 100, 1.25],
  ["mg08-15", "german", "support", "primary", true, 25, 100, 1.25],
  ["webley", "british", "rifleman", "sidearm", true, 12, 100, 1.25],
  ["luger", "german", "rifleman", "sidearm", true, 12, 100, 1.25],
  ["medic", "german", "medic", "primary", true, 12, 100, 1.25],
  ["sapper", "british", "sapper", "primary", true, 10, 100, 1.25],
  ["chauchat", "french", "support", "primary", true, 25, 100, 1.25],
  ["shotgun", "british", "shotgun", "primary", true, 10, 100, 1.25],
  ["mp18", "german", "smg", "primary", true, 15, 100, 1.25],
  ["farquhar", "british", "assault", "primary", true, 25, 100, 1.25],
  ["mondragon", "german", "assault", "primary", true, 25, 100, 1.25],
  ["winchester", "french", "assault", "primary", true, 25, 100, 1.25],
  ["tankgewehr", "german", "antiTank", "primary", true, 25, 100, 1.25],
  // With something fitted to the gun (src/gun-fittings.ts).
  ["smle-sling", "british", "rifleman", "primary", false, 25, 100, 1.25, "sling"],
  ["smle-magazine", "british", "rifleman", "primary", false, 25, 100, 1.25, "bigMagazine"],
  ["smle-lens", "british", "rifleman", "primary", true, 25, 100, 1.25, "closeSight"],
  ["gewehr-magazine", "german", "rifleman", "primary", false, 25, 100, 1.25, "bigMagazine"],
  ["gewehr-lens", "german", "rifleman", "primary", true, 25, 100, 1.25, "closeSight"],
  ["berthier-lens", "french", "rifleman", "primary", true, 25, 100, 1.25, "closeSight"],
  ["farquhar-magazine", "british", "assault", "primary", false, 25, 100, 1.25, "bigMagazine"],
  ["mondragon-magazine", "german", "assault", "primary", false, 25, 100, 1.25, "bigMagazine"],
  ["winchester-magazine", "french", "assault", "primary", false, 25, 100, 1.25, "bigMagazine"],
  ["winchester-lens", "french", "assault", "primary", true, 25, 100, 1.25, "closeSight"],
  ["lewis-magazine", "british", "support", "primary", false, 25, 100, 1.25, "bigMagazine"],
  ["lewis-aimed", "british", "support", "primary", true, 25, 100, 1.25, "bigMagazine"],
  ["mg08-15-magazine", "german", "support", "primary", false, 25, 100, 1.25, "bigMagazine"],
  ["chauchat-magazine", "french", "support", "primary", false, 25, 100, 1.25, "bigMagazine"],
  ["lewis-sling", "british", "support", "primary", false, 25, 100, 1.25, "sling"],
  ["scoped-sling", "british", "marksman", "primary", false, 25, 100, 1.25, "sling"],
];
const [dist = "dist", out = "playtest-artifacts/gun-film", only = ""] = process.argv.slice(2);
const frames = Number(process.env.FILM_FRAMES ?? 12),
  width = Number(process.env.FILM_WIDTH ?? 960),
  height = Math.round((width * 9) / 16),
  // Degrees a frame the player turns as he fires, for the edges of hands and sights against a moving world.
  turn = (Number(process.env.FILM_TURN ?? 0) * Math.PI) / 180,
  map = process.env.FILM_MAP ?? "spring-offensive";
const root = resolve(dist);
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  const file = resolve(root, `.${path.endsWith("/") ? `${path}index.html` : path}`);
  try {
    if (!file.startsWith(root + sep)) throw Error("outside");
    const data = await readFile(file);
    res.writeHead(200, { "Content-Type": mime[extname(file)] ?? "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
await mkdir(out, { recursive: true });
const { chrome, port, profile } = await launchChrome(process.env.CHROME_PATH ?? "/usr/bin/google-chrome", [
  "--headless=new",
  "--remote-debugging-port=0",
  "--no-first-run",
  "--mute-audio",
  "--use-angle=swiftshader",
  "--enable-unsafe-swiftshader",
  "about:blank",
]);
try {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(),
    ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r, j) => {
    ws.addEventListener("open", r, { once: true });
    ws.addEventListener("error", j, { once: true });
  });
  const client = new CDP(ws);
  client.on(
    "Runtime.consoleAPICalled",
    (p) => p.type === "error" && console.error(p.args.map((a) => a.value ?? a.description ?? "").join(" ")),
  );
  client.on("Runtime.exceptionThrown", (p) => console.error(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text));
  await client.send("Runtime.enable");
  await client.send("Page.enable");
  await client.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  const query = new URLSearchParams({ map, view: "first", autoplay: "", playtest: "", renderReview: "", video: "0", duration: "600" });
  query.set("quality", process.env.FILM_QUALITY ?? "medium");
  await client.send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/?${query}` });
  const until = async (expression, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; ) {
      if (await client.evaluate(expression).catch(() => false)) return;
      await new Promise((r) => setTimeout(r, 300));
    }
    console.error(await client.evaluate(`document.body.innerText.slice(0, 600)`).catch(String));
    throw Error(`Waited too long for ${expression}`);
  };
  await until(
    `document.querySelector('#primary')?.textContent.trim().startsWith('Play') ?? false`,
    Number(process.env.FILM_WAIT ?? 180_000),
  );
  await client.evaluate(`document.querySelector('#primary').click()`);
  await until(`window.sectorRenderReview?.state().frames >= 2`, Number(process.env.FILM_WAIT ?? 180_000));
  if (process.env.FILM_AT) await client.evaluate(`sectorRenderReview.stand(${process.env.FILM_AT})`);
  for (const [name, faction, loadout, slot, aimed, distance, hp, aimAt, fitting] of films.filter(
    (f) => !only || only.split(",").includes(f[0]),
  )) {
    const started = Date.now();
    let armed, shots;
    // The start of the shot, the last picture before it strikes, and what follows. An automatic may need another try.
    for (let tries = 0; tries < (process.env.FILM_HOLD ? 1 : 4) && !shots?.struck; tries++) {
      armed = await client.evaluate(
        `sectorRenderReview.range.stand(${JSON.stringify(faction)},${JSON.stringify(loadout)},${JSON.stringify(slot)},${aimed},{distance:${distance},hp:${hp},height:${aimAt},fitting:${JSON.stringify(fitting)}})`,
      );
      // Drawing a frame takes seconds here: the page's own clock is held to the film's.
      await client.evaluate(`window.filmClock ??= performance.now(); performance.now = () => window.filmClock`);
      if (!process.env.FILM_HOLD) await client.evaluate(`sectorRenderReview.range.trigger(true)`);
      shots = Object.assign([], { struck: false });
      for (let i = 0; i < 30 && shots.length < frames; i++) {
        const now = await client.evaluate(`window.filmClock += 1000 / 60; sectorRenderReview.range.frame(0.5, ${turn})`);
        if (!process.env.FILM_BURST) await client.evaluate(`sectorRenderReview.range.trigger(false)`);
        const { data } = await client.send("Page.captureScreenshot", { format: "jpeg", quality: 90 }, 180_000);
        shots.struck ||= now.hp < hp;
        if (!shots.struck && shots.length === 3 && !process.env.FILM_HOLD) shots.pop();
        shots.push({ data, now });
      }
    }
    for (const [i, s] of shots.entries())
      await writeFile(join(out, `${name}-${String(i).padStart(2, "0")}.jpg`), Buffer.from(s.data, "base64"));
    console.log(
      name,
      armed.weapon,
      shots.map((s) => `${(s.now.tick - armed.tick).toFixed(1)}:${Math.round(s.now.hp)}`).join(" "),
      `${Math.round((Date.now() - started) / 1000)}s`,
    );
  }
} finally {
  chrome.kill();
  server.close();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
