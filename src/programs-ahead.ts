// Has the graphics driver make a battlefield's programs (shaders) before the
// game asks for them: while a visitor reads the website, and beside the page
// while it builds the map. The browser keeps what the driver made, whoever
// asked, so the game's own request is answered at once. On the graphics test
// machine a reader gets his start button 1 s sooner, and a visitor who comes
// straight to a battle 0.3 s.

/** Begins on a battlefield's programs, away from the page. `gently`: a few at a time and never waiting for the driver, so that the website runs smoothly beside it and the page can stop it at any time. */
export function makeProgramsAhead(map: string, gently = false): Worker {
  const worker = new Worker(new URL("./programs-ahead.worker.ts", import.meta.url), { type: "module" });
  // The game makes them itself then.
  worker.onerror = () => worker.terminate();
  worker.postMessage({ map, gently });
  return worker;
}
