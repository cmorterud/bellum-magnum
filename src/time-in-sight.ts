/**
 * Done once the page has been in sight for `ms` altogether. In a tab at the back the browser draws no frames and
 * slows the page down, so nothing that waits for a drawing can have been slow there: that time does not count.
 */
export function timeInSight(ms: number, page: Document = document, now = () => performance.now()): Promise<void> {
  return new Promise((done) => {
    let left = ms,
      since = 0,
      timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      if (timer === undefined) return;
      clearTimeout(timer);
      timer = undefined;
      left -= now() - since;
    };
    const look = () => {
      stop();
      if (page.hidden) return;
      since = now();
      timer = setTimeout(
        () => {
          page.removeEventListener("visibilitychange", look);
          done();
        },
        Math.max(0, left),
      );
    };
    page.addEventListener("visibilitychange", look);
    look();
  });
}
