#!/usr/bin/env node
// Past co-op rooms from Workers Analytics Engine (dataset coop_room_stats,
// written by worker/coop.ts logStats: one point a minute and one at round
// end, kept three months).
//
//   CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... \
//     node tools/coop-rooms.mjs [--hours 24] [--room <id piece or squad name>] [--out dir]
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

const where = [`timestamp > NOW() - INTERVAL '${hours}' HOUR`];
if (room) where.push(`(startsWith(index1, '${room}') OR blob3 = '${room}')`);
const sql = `SELECT timestamp, index1 AS room, blob1 AS kind, blob2 AS map, blob3 AS squad, double1 AS tick, double2 AS teamSize,
  double3 AS players, double4 AS pingMax, double5 AS tps, double6 AS tpsMin, double7 AS kbOut, double8 AS bufferedMax, blob4 AS line
  FROM coop_room_stats WHERE ${where.join(" AND ")} ORDER BY timestamp FORMAT JSON`;
const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`,
  { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: sql });
const text = await response.text();
if (!response.ok) {
  // A dataset nobody has written to yet does not exist.
  if (/unknown table|does not exist/i.test(text)) { console.log(`No co-op room stats yet (nothing written in the last ${hours} h).`); process.exit(0); }
  throw new Error(`Analytics Engine SQL API ${response.status}: ${text.slice(0, 400)}`);
}
const rows = JSON.parse(text).data ?? [];

const rooms = new Map();
for (const row of rows) {
  const list = rooms.get(row.room) ?? [];
  list.push(row);
  rooms.set(row.room, list);
}
const n = v => Number(v) || 0;
const kb = bytes => `${Math.round(n(bytes) / 1024)}`;
const lines = [`# Co-op rooms, last ${hours} h${room ? ` matching ${room}` : ""}`, "",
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
