#!/usr/bin/env node
// Players' field reports from Workers Analytics Engine (dataset
// field_reports, written by worker/field-reports.ts, kept three months):
// script errors grouped by message, and how smoothly battles ran, by map,
// quality, GPU, browser and build.
//
//   CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... \
//     node tools/field-reports.mjs [--hours 168] [--build <sha>] [--out dir]
//
// The token needs Account > Account Analytics > Read. Prints a Markdown
// report; --out also saves every row as JSON.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chipName } from "../worker/chip-name.ts";
import { rows } from "./analytics-engine.mjs";

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const hours = Math.min(24 * 92, Math.max(1, Number(option("hours", "168")) || 168));
const build = option("build", "");
const out = option("out", "");
if (build && !/^[A-Za-z0-9.+-]{1,64}$/.test(build)) throw new Error("--build takes letters, digits, dots and dashes");

// Blob and double order: worker/field-reports.ts dataPoint.
const shared = `blob2 AS build, blob3 AS platform, blob4 AS map, blob5 AS mode, blob6 AS quality, blob7 AS gpu,
  blob8 AS browser, blob9 AS os, blob10 AS country, double1 AS coop, double2 AS teamSize, double3 AS dpr, double4 AS cores, double5 AS memory`;
const where = `timestamp > NOW() - INTERVAL '${hours}' HOUR${build ? ` AND blob2 = '${build}'` : ""}`;
const queries = {
  errors: `SELECT timestamp, ${shared}, blob11 AS message, blob12 AS location, blob13 AS stack, double6 AS at, double7 AS count, _sample_interval AS weight
    FROM field_reports WHERE index1 = 'error' AND ${where} ORDER BY timestamp DESC LIMIT 5000`,
  battles: `SELECT timestamp, ${shared}, double6 AS seconds, double7 AS frames, double8 AS h100, double9 AS h250, double10 AS h500,
    double11 AS h1000, double12 AS worstMs, double13 AS p50, double14 AS p95, double15 AS p99, double16 AS pageReadyMs,
    double17 AS worstAt, double18 AS worstWorkMs, double19 AS worstDrawMs, _sample_interval AS weight
    FROM field_reports WHERE index1 = 'battle' AND ${where} ORDER BY timestamp DESC LIMIT 10000`,
  // Pages that crashed (src/open-pages.ts) and the server's own errors (worker/server-faults.ts).
  lost: `SELECT timestamp, ${shared}, blob11 AS message, double6 AS at, _sample_interval AS weight
    FROM field_reports WHERE index1 = 'lost' AND ${where} ORDER BY timestamp DESC LIMIT 5000`,
  server: `SELECT timestamp, blob2 AS build, blob4 AS map, blob11 AS message, blob12 AS location, blob13 AS stack, double6 AS tick
    FROM field_reports WHERE index1 = 'server' AND ${where} ORDER BY timestamp DESC LIMIT 5000`,
  // What the Content Security Policy (worker/_headers) blocked: worker/csp-reports.ts.
  csp: `SELECT blob2 AS directive, blob3 AS blocked, blob4 AS page, blob5 AS sample, blob6 AS browser, SUM(_sample_interval) AS reports,
    MAX(timestamp) AS last FROM field_reports WHERE index1 = 'csp' AND timestamp > NOW() - INTERVAL '${hours}' HOUR
    GROUP BY directive, blocked, page, sample, browser ORDER BY reports DESC LIMIT 200`,
};

const n = (v) => Number(v) || 0;
const errors = await rows(queries.errors);
const battles = await rows(queries.battles);
const csp = await rows(queries.csp);
const lost = await rows(queries.lost);
const server = await rows(queries.server);
// Rows from before 2026-12-30 hold the driver too.
for (const row of [...errors, ...battles, ...lost]) row.gpu = chipName(row.gpu ?? "");
const median = (values) => {
  const s = values.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)] : 0;
};
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : "-");
// A Markdown table cell: backslashes first, then the pipes that would split the cell.
const cell = (s) =>
  String(s ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\n/g, " ")
    .slice(0, 120);

const lines = [`# Field reports, last ${hours} h${build ? ` on build ${build}` : ""}`, ""];

// Battles: hitches a minute (any frame over 100 ms), and the share of battles with a 1 s freeze.
function battleTable(title, key) {
  const groups = new Map();
  for (const b of battles) {
    const k = key(b);
    groups.set(k, [...(groups.get(k) ?? []), b]);
  }
  const list = [...groups].sort((a, b) => b[1].length - a[1].length).slice(0, 15);
  lines.push(
    `## ${title}`,
    "",
    "| | Battles | Minutes | Hitches/min | Over 0.5 s /min | Battles with a 1 s freeze | Median p95 frame | Median p99 frame | Worst |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
  );
  for (const [k, list2] of list) {
    const minutes = list2.reduce((s, b) => s + n(b.seconds), 0) / 60;
    const hitches = list2.reduce((s, b) => s + n(b.h100) + n(b.h250) + n(b.h500) + n(b.h1000), 0);
    const big = list2.reduce((s, b) => s + n(b.h500) + n(b.h1000), 0);
    const frozen = list2.filter((b) => n(b.h1000) > 0).length;
    lines.push(
      `| ${cell(k) || "(unknown)"} | ${list2.length} | ${Math.round(minutes)} | ${(hitches / Math.max(1e-9, minutes)).toFixed(2)} | ${(big / Math.max(1e-9, minutes)).toFixed(2)} | ${pct(frozen, list2.length)} | ${median(list2.map((b) => n(b.p95)))} ms | ${median(list2.map((b) => n(b.p99)))} ms | ${Math.max(...list2.map((b) => n(b.worstMs)))} ms |`,
    );
  }
  lines.push("");
}

lines.push(
  `${battles.length} battle summaries, ${errors.length} error reports, ${lost.length} crashed pages, ${server.length} server errors.`,
  "",
);
if (battles.length) {
  const ready = battles.map((b) => n(b.pageReadyMs)).filter((v) => v > 0);
  lines.push(`Page open to first frame: median ${Math.round(median(ready) / 100) / 10} s over ${ready.length} pages.`, "");
  battleTable("By battlefield", (b) => `${b.map}${n(b.coop) ? " (co-op)" : ""}`);
  battleTable("By quality", (b) => b.quality);
  battleTable("By GPU", (b) => b.gpu);
  battleTable("By browser", (b) => `${b.browser} on ${b.os}`);
  battleTable("By build", (b) => b.build);
  battleTable("By platform", (b) => b.platform);
}

// Each battle that stood still for half a second: when, and whose doing it was.
const frozen = battles.filter((b) => n(b.worstMs) > 500).sort((a, b) => n(b.worstMs) - n(a.worstMs));
if (frozen.length) {
  lines.push(
    "## Longest freezes",
    "",
    "Game and drawing are the page's own time in that frame; the rest was the browser's or the graphics driver's. Builds before 2026-12-29 sent neither.",
    "",
    "| Freeze | Seconds into play | Game | Drawing | Battlefield | Mode | Quality | Browser | Build |",
    "| ---: | ---: | ---: | ---: | --- | --- | --- | --- | --- |",
  );
  for (const b of frozen.slice(0, 20))
    lines.push(
      `| ${n(b.worstMs)} ms | ${n(b.worstAt)} | ${n(b.worstWorkMs)} ms | ${n(b.worstDrawMs)} ms | ${cell(b.map)}${n(b.coop) ? " (co-op)" : ""} | ${cell(b.mode)} | ${cell(b.quality)} | ${cell(`${b.browser} on ${b.os}`)} | ${cell(b.build)} |`,
    );
  lines.push("");
}

if (errors.length) {
  const groups = new Map();
  for (const e of errors) {
    const k = `${e.message}|${e.location}`;
    const g = groups.get(k) ?? { e, pages: 0, total: 0, builds: new Set(), browsers: new Set(), maps: new Set(), last: e.timestamp };
    g.pages++;
    g.total += n(e.count);
    g.builds.add(e.build);
    g.browsers.add(e.browser);
    g.maps.add(e.map);
    groups.set(k, g);
  }
  lines.push(
    "## Errors",
    "",
    "| Pages | Message | Where | Builds | Browsers | Maps | Last seen |",
    "| ---: | --- | --- | --- | --- | --- | --- |",
  );
  for (const g of [...groups.values()].sort((a, b) => b.pages - a.pages).slice(0, 40))
    lines.push(
      `| ${g.pages} | ${cell(g.e.message)} | ${cell(g.e.location)} | ${cell([...g.builds].slice(0, 3).join(", "))} | ${cell([...g.browsers].join(", "))} | ${cell([...g.maps].slice(0, 4).join(", "))} | ${cell(g.last)} |`,
    );
  lines.push("", "Stacks of the most common errors:", "");
  for (const g of [...groups.values()].sort((a, b) => b.pages - a.pages).slice(0, 5))
    lines.push("```", `${g.e.message}`, g.e.stack || "(no stack)", "```", "");
}

if (lost.length) {
  lines.push(
    "## Crashed pages",
    "",
    "Pages that were on screen and went without a word: a crashed tab, one closed while it hung, or a power cut. Reported on the next visit.",
    "",
    "| Reported | What | Seconds in | Battlefield | Mode | Quality | GPU | Browser | Build |",
    "| --- | --- | ---: | --- | --- | --- | --- | --- | --- |",
  );
  for (const p of lost.slice(0, 40))
    lines.push(
      `| ${cell(p.timestamp)} | ${cell(p.message)} | ${n(p.at) < 0 ? "-" : n(p.at)} | ${cell(p.map)}${n(p.coop) ? " (co-op)" : ""} | ${cell(p.mode)} | ${cell(p.quality)} | ${cell(p.gpu)} | ${cell(`${p.browser} on ${p.os}`)} | ${cell(p.build)} |`,
    );
  lines.push("");
}
if (server.length) {
  lines.push("## Server errors", "", "| When | Message | Where | Battlefield | Tick | Build |", "| --- | --- | --- | --- | ---: | --- |");
  for (const e of server.slice(0, 40))
    lines.push(`| ${cell(e.timestamp)} | ${cell(e.message)} | ${cell(e.location)} | ${cell(e.map)} | ${n(e.tick)} | ${cell(e.build)} |`);
  lines.push("", "Stacks of the latest:", "");
  for (const e of server.slice(0, 5)) lines.push("```", `${e.message}`, e.stack || "(no stack)", "```", "");
}

// Browser-written text (samples, paths): shown as table cells only, never followed.
if (csp.length) {
  lines.push(
    "## Content Security Policy",
    "",
    "What the policy blocked. Browser extensions show up here too; anything the game itself needs must be allowed in worker/_headers.",
    "",
    "| Reports | Directive | Blocked | Page | Sample | Browser | Last seen |",
    "| ---: | --- | --- | --- | --- | --- | --- |",
  );
  for (const r of csp.slice(0, 40))
    lines.push(
      `| ${n(r.reports)} | ${cell(r.directive)} | ${cell(r.blocked)} | ${cell(r.page)} | ${cell(r.sample)} | ${cell(r.browser)} | ${cell(r.last)} |`,
    );
  lines.push("");
}

console.log(lines.join("\n"));
if (out) {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "errors.json"), JSON.stringify(errors, null, 1));
  writeFileSync(join(out, "battles.json"), JSON.stringify(battles, null, 1));
  writeFileSync(join(out, "csp.json"), JSON.stringify(csp, null, 1));
  writeFileSync(join(out, "lost.json"), JSON.stringify(lost, null, 1));
  writeFileSync(join(out, "server.json"), JSON.stringify(server, null, 1));
}
