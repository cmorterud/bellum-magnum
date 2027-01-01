// Where a loading's time went, in one line for the visit (src/visits.ts): when
// each step was done ("load:…" marks, src/main.ts), and the longest the page
// stood still. Two visitors' pages stood still for 39 and 65 s (2026-12-29),
// and nothing said at what.

const mark = "load:";
const seconds = (ms: number) => (ms / 1000).toFixed(1);

/** What the building of the battlefield showed (src/app/slow-start.ts), said at the head of the line. */
export const buildNote = { text: "" };

/** Watches one loading, from now on; `end` stops it and gives the line. */
export function watchLoading(from = performance.now()) {
  let longest = { startTime: 0, duration: 0 },
    observer: PerformanceObserver | undefined;
  const keep = (entries: PerformanceEntryList) => {
    for (const e of entries) if (e.duration > longest.duration) longest = e;
  };
  try {
    // Chrome and its like only; the steps are there without it.
    observer = new PerformanceObserver((list) => keep(list.getEntries()));
    observer.observe({ type: "longtask" });
  } catch {
    observer = undefined;
  }
  return {
    end() {
      keep(observer?.takeRecords() ?? []);
      observer?.disconnect();
      const parts = performance
        .getEntriesByType("mark")
        .filter((e) => e.name.startsWith(mark) && e.startTime >= from)
        .map((e) => `${e.name.slice(mark.length)} ${seconds(e.startTime - from)}`);
      if (buildNote.text) parts.unshift(buildNote.text);
      if (longest.duration >= 1000) parts.unshift(`stood still ${seconds(longest.duration)} from ${seconds(longest.startTime - from)}`);
      return parts.join(", ").slice(0, 160);
    },
  };
}
