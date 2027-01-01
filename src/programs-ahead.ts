// Has the graphics driver make a battlefield's programs (shaders) before the
// game asks for them: while a visitor reads the website, and beside the page
// while it builds the map. The browser keeps what the driver made, whoever
// asked, so the game's own request is answered at once. On the graphics test
// machine a reader gets his start button 1 s sooner, and a visitor who comes
// straight to a battle 0.3 s.

import type * as pc from "playcanvas";
import { behind } from "./engine/sliced-work";
import { EarlyPrograms } from "./engine/render/early-programs";
import { chipOf, fitted } from "./program-fit";
import { listed, type ProgramList, programsOf } from "./program-list";
import listURL from "./program-list.json?url";

/** Begins on a battlefield's programs, away from the page. `gently`: a few at a time and never waiting for the driver, so that the website runs smoothly beside it and the page can stop it at any time. */
export function makeProgramsAhead(map: string, quality: string, gently = false): Worker {
  const worker = new Worker(new URL("./programs-ahead.worker.ts", import.meta.url), { type: "module" });
  // The game makes them itself then.
  worker.onerror = () => worker.terminate();
  worker.postMessage({ map: listed(map, quality), gently });
  return worker;
}

/** Firefox: what the driver makes for one context is of no use to another. */
export const madeForOneOnly = (device: pc.GraphicsDevice) => !(device as { extParallelShaderCompile?: unknown }).extParallelShaderCompile;

/** There the page begins on them itself, while it builds the map. Settles once the driver has been given all of them. */
export async function beginOwnPrograms(device: pc.GraphicsDevice, map: string, quality: string) {
  const { gl } = device as unknown as { gl: WebGL2RenderingContext },
    early = new EarlyPrograms(device as unknown as ConstructorParameters<typeof EarlyPrograms>[0], undefined, { atOnce: Number(new URLSearchParams(location.search).get("atonce") ?? 2), atOnceBehind: 1, pauseBehindMs: 60 });
  try {
    const list = (await (await fetch(listURL)).json()) as ProgramList,
      chip = chipOf(gl, navigator.userAgent);
    await early.begin(
      programsOf(list, listed(map, quality)).map((program) => fitted(program, chip)),
      () => behind.on,
    );
  } catch {
    /* the game makes them as it asks for them */
  }
}
