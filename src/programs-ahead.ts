// Has the graphics driver make a battlefield's programs (shaders) while a
// visitor reads the website. The browser keeps what the driver made, whoever
// asked, so the game's own request is answered at once: 0.8 s sooner to the
// start button on the graphics test machine. A visitor who comes straight to a
// battle gains nothing from it (timed there too): the page and its workers
// already keep every processor busy, and the driver makes them no sooner.

/** Begins on a battlefield's programs, away from the page. To be stopped before the page opens graphics of its own: that would wait behind them. */
export function makeProgramsAhead(map: string): Worker {
  const worker = new Worker(new URL("./programs-ahead.worker.ts", import.meta.url), { type: "module" });
  // The game makes them itself then.
  worker.onerror = () => worker.terminate();
  worker.postMessage(map);
  return worker;
}
