// Has the graphics driver make a battlefield's programs (shaders) before the
// game asks for them: while a visitor reads the website, or while the page
// still builds the map. The browser keeps what the driver made, whoever asked,
// so the game's own request is answered at once. On the graphics test machine
// a first visit spent 2 s more on them than a second one.

/** Begins on a battlefield's programs, away from the page. To be stopped before the page opens graphics of its own: that would wait behind them. */
export function makeProgramsAhead(map: string): Worker {
  const worker = new Worker(new URL("./programs-ahead.worker.ts", import.meta.url), { type: "module" });
  // The game makes them itself then.
  worker.onerror = () => worker.terminate();
  worker.postMessage(map);
  return worker;
}
