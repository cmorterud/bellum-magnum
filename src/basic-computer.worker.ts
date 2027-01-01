// Asks the browser for the graphics chip's name, away from the page: making a
// graphics context can take a slow computer a fifth of a second (src/basic-computer.ts).
import { isBasicChip } from "./graphics-chips";

let basic: boolean | undefined;
try {
  // Asked for as the game asks, so a laptop with two chips answers with the one that will draw.
  const gl = new OffscreenCanvas(1, 1).getContext("webgl2", { powerPreference: "high-performance" });
  if (gl) {
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    basic = isBasicChip(String(gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), gl.getSupportedExtensions() ?? []);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
} catch {
  /* not known: the page takes it for an able one */
}
postMessage(basic);
self.close();
