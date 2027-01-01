import { launchBrowser } from "./browser-launch.mjs";
import http from "node:http";
const server = http.createServer((_, r) => { r.setHeader("content-type", "text/html"); r.end("<!doctype html><title>x</title>"); }).listen(4990);
const browser = await launchBrowser("safari");
const page = await browser.newPage();
await page.goto("http://127.0.0.1:4990/");
console.log("SAYS " + JSON.stringify(await page.evaluate(() => {
  const look = (gl) => { if (!gl) return null; const d = gl.getExtension("WEBGL_debug_renderer_info");
    return { name: gl.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : gl.RENDERER), ext: gl.getSupportedExtensions(), size: gl.getParameter(gl.MAX_TEXTURE_SIZE), samples: gl.getParameter(gl.MAX_SAMPLES) }; };
  return { ua: navigator.userAgent, cores: navigator.hardwareConcurrency, page: look(document.createElement("canvas").getContext("webgl2")), off: look(new OffscreenCanvas(1, 1).getContext("webgl2")) };
}), null, 1));
await browser.close(); server.close(); process.exit(0);
