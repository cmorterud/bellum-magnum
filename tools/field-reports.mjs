#!/usr/bin/env node
// Temporary, on a branch only: one line a loading.
import { rows } from "./analytics-engine.mjs";
const hours = Number(process.argv[3]) || 48;
const got = [];
// In pieces: an answer holds at most so many rows.
for (let to = 0; to < hours; to += 6)
  got.push(
    ...(await rows(`SELECT timestamp, index1 AS visit, blob1 AS step, blob2 AS build, blob3 AS kind, blob4 AS map, blob6 AS browser, blob7 AS os, blob8 AS text, blob9 AS gpu, blob10 AS quality, double1 AS at, double2 AS last, double3 AS load, double5 AS n0, double6 AS n1
  FROM visits WHERE timestamp > NOW() - INTERVAL '${to + 6}' HOUR AND timestamp <= NOW() - INTERVAL '${to}' HOUR ORDER BY timestamp DESC LIMIT 9000`)),
  );
const visits = new Map();
for (const r of got) visits.set(r.visit, [...(visits.get(r.visit) ?? []), r]);
let i = 0;
for (const all of [...visits.values()].sort((a, b) => Math.min(...a.map((r) => r.at)) - Math.min(...b.map((r) => r.at)))) {
  i++;
  all.sort((a, b) => a.at - b.at || a.load - b.load);
  const here = all.find((r) => r.step === "here")?.at,
    gpu = all.map((r) => r.gpu).filter(Boolean).at(-1) ?? "";
  for (const load of new Set(all.filter((r) => r.load > 0).map((r) => r.load))) {
    const mine = all.filter((r) => r.load === load),
      began = mine.find((r) => ["press", "link"].includes(r.step)),
      up = mine.find((r) => ["ready", "battle", "screen"].includes(r.step)),
      shown = mine.find((r) => ["battle", "screen"].includes(r.step)),
      steps = mine.map((r) => r.text).find((t) => /built \d/.test(t)) ?? "";
    console.log(
      "LOAD " +
        JSON.stringify([
          i,
          new Date((began ?? mine[0]).at * 1000).toISOString().slice(5, 16),
          mine[0].build,
          load,
          began?.step ?? "?",
          began && here ? began.at - here : null,
          (began ?? mine[0]).last ? 1 : 0,
          up ? Math.round(up.n0) : null,
          shown ? Math.round(shown.n0) : null,
          mine.at(-1).step,
          mine.filter((r) => r.step === "minute").length,
          mine[0].kind,
          (up ?? mine[0]).map,
          mine.map((r) => r.quality).filter(Boolean)[0] ?? "",
          (up ?? mine[0]).browser,
          (up ?? mine[0]).os,
          gpu.replace(/ANGLE \(|Direct3D11.*|, Unspecified.*/g, "").slice(0, 70),
          steps,
          mine.filter((r) => r.step === "minute").slice(0, 3).map((r) => `${r.n0} ${r.text}`).join(" / ").slice(0, 160),
          up ? "" : mine.map((r) => `${r.step} ${r.n0} ${r.text}`).join("; ").slice(0, 200),
        ]),
    );
  }
}
console.log(got.length, "rows", visits.size, "visits");
