// The phone page with a two-coloured picture under it and fifty-pixel squares
// fixed over it, for an iPhone to touch (Touches.swift). Every touch is told
// with the square it landed on: that, where it was, and the square drawn there
// must agree, and the picture must start where the screen does.
//
//   node tools/iphone-glass/serve.mjs     serves dist/ at 127.0.0.1:4173, a TOLD line for each touch
//
// &way=late in the address asks for the whole screen late, as the page did until
// 31 December 2026, and lets nothing put it right: the fault, to compare with.
// &way=mended asks late too, but leaves the page to put itself right.
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname } from "node:path";

const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

/** Runs in the page. */
function glass() {
  const query = new URLSearchParams(location.search),
    way = query.get("way");
  if (!query.has("phone")) return;
  if (way) {
    const meta = document.querySelector('meta[name="viewport"]'),
      asked = meta.content;
    meta.content = "width=device-width, initial-scale=1";
    if (way === "late") window.scrollTo = () => {};
    setTimeout(() => {
      meta.content = asked;
    }, 1500);
  }
  const began = Date.now();
  const lay = setInterval(() => {
    // Late enough for the fault to have come.
    if (Date.now() - began < 4000 || !document.querySelector(".phone-start")) return;
    clearInterval(lay);
    document.querySelector(".phone-start").style.visibility = "hidden";
    const picture = document.querySelector("#game"),
      grid = document.createElement("div");
    picture.style.background = "linear-gradient(90deg, #c22 0 50%, #2a2 50%)";
    grid.style.cssText = "position:fixed;inset:0;z-index:99;overflow:hidden;touch-action:none";
    for (let y = 0; y < innerHeight + innerWidth; y += 50)
      for (let x = 0; x < innerHeight + innerWidth; x += 50) {
        const square = document.createElement("button");
        square.dataset.at = `${x},${y}`;
        square.textContent = square.dataset.at;
        square.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:50px;height:50px;box-sizing:border-box;margin:0;padding:0;border:1px solid #fff;background:none;color:#fff;font:9px Arial`;
        grid.append(square);
      }
    grid.insertAdjacentHTML(
      "beforeend",
      '<b style="position:absolute;left:calc(50% - 8px);top:calc(50% - 8px);width:16px;height:16px;background:#00f;pointer-events:none"></b>',
    );
    document.body.append(grid);
    requestAnimationFrame(() => fetch(`/laid?run=${query.get("run")}`));
    grid.addEventListener("pointerdown", (e) => {
      const x = Math.round(e.clientX),
        y = Math.round(e.clientY),
        drawn = `${Math.floor(e.clientX / 50) * 50},${Math.floor(e.clientY / 50) * 50}`,
        picture = document.querySelector("#game").getBoundingClientRect().left;
      e.target.style.background = "#ff0c";
      const told = {
        run: query.get("run"),
        x,
        y,
        landed: e.target.dataset.at,
        drawn,
        picture,
        width: innerWidth,
        scroll: `${scrollX},${scrollY}`,
      };
      fetch(`/told?${new URLSearchParams(told)}`);
    });
  }, 250);
}

createServer(async (req, res) => {
  const url = new URL(req.url, "http://phone");
  if (url.pathname === "/told") {
    console.log("TOLD", JSON.stringify(Object.fromEntries(url.searchParams)));
    return res.writeHead(204).end();
  }
  if (url.pathname === "/laid") {
    // Touches.swift waits for this file: the simulated phone sees the Mac's own folders.
    await writeFile(`/tmp/glass/laid-${url.searchParams.get("run")?.replace(/\W/g, "")}`, "");
    return res.writeHead(204).end();
  }
  const path = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
  try {
    let body = await readFile(`dist${path}`);
    if (path === "/index.html") body = String(body).replace("<body>", `<body><script>(${glass})()</script>`);
    res.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream", "cache-control": "no-store" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(4173, "127.0.0.1");
