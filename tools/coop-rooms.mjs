#!/usr/bin/env node
// Past co-op rooms from Workers Analytics Engine (dataset coop_room_stats,
// written by worker/coop.ts logStats: one point a minute and one at round
// end, kept three months).
//
//   CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... \
//     node tools/coop-rooms.mjs [--hours 24] [--room <id piece or squad name>] [--out dir] [--logs]
//
// --logs reads Workers Logs instead (SQL API dataset logs.workersLogs): the
// same coopRoom lines from before Analytics Engine, kept only days. Rooms
// there are named by their full Durable Object id.
//
// The token needs Account > Account Analytics > Read. Prints a Markdown
// report (one table per room, minute by minute); --out also saves every
// stats line as JSON for a closer look.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const hours = Math.min(24 * 92, Math.max(1, Number(option("hours", "24")) || 24));
const room = option("room", "");
const out = option("out", "");
if (room && !/^[A-Za-z0-9-]{1,64}$/.test(room)) throw new Error("--room takes letters, digits and dashes");
const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env;
if (!account || !token) throw new Error("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (Account Analytics: Read)");

const fromLogs = argv.includes("--logs");
const api = async (url, init) => {
  const response = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...init?.headers } });
  const text = await response.text();
  return { ok: response.ok, status: response.status, text };
};

// Workers Logs: find the dataset's columns, then pull every coopRoom line.
async function logRows() {
  const intro = await api(`https://api.cloudflare.com/client/v4/analytics/sql/introspection?${new URLSearchParams({
    account_tag: account, dataset_name: "logs.workersLogs", include_columns: "true" })}`);
  if (!intro.ok) throw new Error(`SQL API introspection ${intro.status}: ${intro.text.slice(0, 400)}`);
  const columns = (JSON.parse(intro.text).datasets?.[0]?.columns ?? []).map(c => c.name);
  console.error(`logs.workersLogs columns: ${columns.join(", ")}`);
  const pick = (...names) => names.find(name => columns.includes(name));
  const message = pick("message", "messages", "logMessage", "body", "log") ?? columns.find(c => /message/i.test(c));
  const script = pick("scriptName", "service", "workerName");
  const time = pick("timestamp", "datetime", "eventTimestamp") ?? "timestamp";
  const object = pick("durableObjectId");
  if (!message) throw new Error("No message column in logs.workersLogs (columns above)");
  const query = `SELECT ${time} AS timestamp, ${message} AS line${object ? `, ${object} AS room` : ""} FROM logs.workersLogs
    WHERE accountTag = '${account}' AND ${time} >= NOW() - INTERVAL '${hours}' HOUR${script ? ` AND ${script} = 'sector-control-coop'` : ""}
    AND ${message} LIKE '%coopRoom%' ORDER BY ${time} LIMIT 10000 FORMAT JSON`;
  const result = await api("https://api.cloudflare.com/client/v4/analytics/sql", { method: "POST", body: query });
  if (!result.ok) throw new Error(`SQL API ${result.status}: ${result.text.slice(0, 600)}\n${query}`);
  const parsed = JSON.parse(result.text);
  return (parsed.data ?? parsed.result?.data ?? parsed.result ?? []).flatMap(r => {
    let line;
    try { line = JSON.parse(Array.isArray(r.line) ? r.line[0] : r.line); } catch { return []; }
    if (!line?.coopRoom) return [];
    const c = line.coopRoom, m = line.lastMinute;
    return [{ timestamp: r.timestamp, room: String(r.room ?? "?").slice(0, 16), kind: line.roundEnded ? "roundEnded" : "minute",
      map: c.map ?? "", squad: "", tick: c.tick, teamSize: c.teamSize, players: c.playersConnected,
      pingMax: Math.max(0, ...(c.pings ?? []).filter(Number.isFinite)), tps: m?.ticksPerSecond?.mean ?? 0, tpsMin: m?.ticksPerSecond?.min ?? 0,
      kbOut: m?.kbOutPerSecondPerPlayer ?? 0, bufferedMax: Math.max(0, ...(m?.bufferedMaxBytes ?? [0])), line: JSON.stringify(line) }];
  }).filter(r => !room || r.room.startsWith(room));
}

const where = [`timestamp > NOW() - INTERVAL '${hours}' HOUR`];
if (room) where.push(`(startsWith(index1, '${room}') OR blob3 = '${room}')`);
const sql = `SELECT timestamp, index1 AS room, blob1 AS kind, blob2 AS map, blob3 AS squad, double1 AS tick, double2 AS teamSize,
  double3 AS players, double4 AS pingMax, double5 AS tps, double6 AS tpsMin, double7 AS kbOut, double8 AS bufferedMax, blob4 AS line
  FROM coop_room_stats WHERE ${where.join(" AND ")} ORDER BY timestamp FORMAT JSON`;
async function engineRows() {
  const result = await api(`https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`, { method: "POST", body: sql });
  if (!result.ok) {
    // A dataset nobody has written to yet does not exist.
    if (/unknown table|does not exist/i.test(result.text)) return [];
    throw new Error(`Analytics Engine SQL API ${result.status}: ${result.text.slice(0, 400)}`);
  }
  return JSON.parse(result.text).data ?? [];
}
const rows = fromLogs ? await logRows() : await engineRows();

const rooms = new Map();
for (const row of rows) {
  const list = rooms.get(row.room) ?? [];
  list.push(row);
  rooms.set(row.room, list);
}
const n = v => Number(v) || 0;
const kb = bytes => `${Math.round(n(bytes) / 1024)}`;
const lines = [`# Co-op rooms, last ${hours} h${room ? ` matching ${room}` : ""}${fromLogs ? " (Workers Logs)" : ""}`, "",
  `${rooms.size} room(s), ${rows.length} stats line(s). Flags: **slow** = under 29 ticks/s at some second, **backed up** = a player's send buffer over 64 KB.`, ""];
for (const [id, list] of [...rooms].sort((a, b) => String(b[1].at(-1).timestamp).localeCompare(String(a[1].at(-1).timestamp)))) {
  const first = list[0], last = list.at(-1), name = list.find(r => r.squad)?.squad;
  const slow = list.filter(r => r.kind === "minute" && n(r.tpsMin) < 29).length;
  const backed = list.filter(r => n(r.bufferedMax) > 64 * 1024).length;
  lines.push(`## ${id}${name ? ` (${name})` : ""} · ${last.map || "lobby"} ${n(last.teamSize)} a side`, "",
    `${first.timestamp} to ${last.timestamp} UTC · ${list.length} line(s) · slow minutes ${slow} · backed-up minutes ${backed}`, "",
    "| UTC | Kind | Tick | Players | Ping max ms | Ticks/s mean (min) | KB/s out per player | Send buffer max KB | |",
    "|---|---|---|---|---|---|---|---|---|");
  for (const r of list) {
    const flags = [n(r.tpsMin) < 29 && r.kind === "minute" ? "slow" : "", n(r.bufferedMax) > 64 * 1024 ? "backed up" : ""].filter(Boolean).join(", ");
    lines.push(`| ${String(r.timestamp).slice(11, 19)} | ${r.kind} | ${n(r.tick)} | ${n(r.players)} | ${n(r.pingMax)} | ${n(r.tps).toFixed(1)} (${n(r.tpsMin).toFixed(1)}) | ${n(r.kbOut).toFixed(0)} | ${kb(r.bufferedMax)} | ${flags} |`);
  }
  lines.push("");
}
const report = lines.join("\n");
console.log(report);
if (out) {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "summary.md"), report);
  writeFileSync(join(out, "lines.json"), JSON.stringify(rows.map(r => {
    let parsed = r.line;
    try { parsed = JSON.parse(r.line); } catch { /* cut at 15 KB: keep the text */ }
    return { at: r.timestamp, room: r.room, squad: r.squad || undefined, kind: r.kind, line: parsed };
  }), null, 1));
}
