// What a page and its workers are busy with, for one that takes far too long: the functions
// their time goes to over a few seconds, thread by thread. Chromium only.
import { setTimeout as delay } from "node:timers/promises";

/** The busiest functions of each thread, as lines of text. */
export async function busyThreads(browser, page, ms = 5000) {
  if (!browser.startTracing) return [];
  await browser.startTracing(page, { categories: ["__metadata", "v8", "disabled-by-default-v8.cpu_profiler"] });
  await delay(ms);
  return threadLines(JSON.parse((await browser.stopTracing()).toString()).traceEvents);
}

/** The same from a trace's events. */
export function threadLines(events, atMost = 6) {
  const names = new Map(),
    profiles = new Map();
  for (const { name, pid, tid, id, args } of events) {
    if (name === "thread_name") names.set(`${pid}:${tid}`, args.name);
    if (name === "Profile") profiles.set(`${pid}:${id}`, { thread: `${pid}:${tid}`, nodes: new Map(), time: new Map() });
    if (name !== "ProfileChunk") continue;
    const profile = profiles.get(`${pid}:${id}`),
      { cpuProfile, timeDeltas = [] } = args.data;
    if (!profile) continue;
    for (const node of cpuProfile?.nodes ?? []) profile.nodes.set(node.id, node);
    for (const [i, sample] of (cpuProfile?.samples ?? []).entries())
      profile.time.set(sample, (profile.time.get(sample) ?? 0) + (timeDeltas[i] ?? 0) / 1000);
  }
  const lines = [];
  for (const { thread, nodes, time } of profiles.values()) {
    const spent = new Map();
    for (const [id, ms] of time) {
      // The function and who called it.
      const node = nodes.get(id),
        said = [node, nodes.get(node?.parent), nodes.get(nodes.get(node?.parent)?.parent)].filter(Boolean).map(place);
      if (/^\((idle|program|root)\)/.test(said[0] ?? "")) continue;
      const text = said.join(" < ");
      spent.set(text, (spent.get(text) ?? 0) + ms);
    }
    const most = [...spent].sort((a, b) => b[1] - a[1]).slice(0, atMost);
    if (most.length && most[0][1] > 50)
      lines.push(`${names.get(thread) ?? "thread"} ${thread}`, ...most.map(([text, ms]) => `  ${Math.round(ms)} ms ${text}`));
  }
  return lines;
}
const place = ({ callFrame: { functionName, url, lineNumber, columnNumber } }) =>
  `${functionName || "(no name)"}${url ? ` ${url.split("/").pop()}:${lineNumber + 1}:${columnNumber + 1}` : ""}`;
