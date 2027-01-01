import type * as pc from "playcanvas";
import { giveBack, onCardOnly } from "./give-back";

// A page that is left stays in memory until the browser next clears up, and
// the next page of the same site shares that memory: a battle opened after
// another began with 1.9 GB in use instead of 0.9, and clearing the first one
// away held a picture up for 0.3 s, 23 s into the second (Verdun, graphics test
// machine, 2026-12-28; 0.1 s on a laptop). Its largest parts are given back
// as it is left: the page's copies of buffers and textures, and all that is on
// the graphics card.

type Buffer = { lock?(): unknown };
type Held = {
  buffers: Set<Buffer>;
  textures: Set<{ _levels?: unknown[] }>;
  gl?: WebGL2RenderingContext;
  on(name: "destroy", run: () => void): void;
};

/** Gives back what a graphics device holds when its page is left for good. */
export function giveBackOnLeaving(device: pc.GraphicsDevice, page: EventTarget = window) {
  const leave = (event: Event) => {
    // Kept whole for the Back button.
    if (!(event as PageTransitionEvent).persisted) empty(device as unknown as Held);
  };
  page.addEventListener("pagehide", leave);
  device.on("destroy", () => page.removeEventListener("pagehide", leave));
}

function empty({ buffers, textures, gl }: Held) {
  for (const buffer of buffers) if (!onCardOnly(buffer)) give(buffer.lock?.());
  for (const texture of textures) for (const level of texture._levels?.flat() ?? []) give(level);
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
}

function give(memory: unknown) {
  if (!(memory instanceof ArrayBuffer) && !ArrayBuffer.isView(memory)) return;
  try {
    giveBack(memory);
  } catch {
    // Memory that cannot be given away, as the physics engine's: it goes with the page.
  }
}
