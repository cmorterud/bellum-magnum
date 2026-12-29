#!/usr/bin/env node
// Past co-op rooms from Workers Analytics Engine (dataset coop_room_stats,
// written by worker/coop.ts logStats: one point a minute and one at round
// end, kept three months).
//
//   CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... \
//     node tools/coop-rooms.mjs [--hours 24] [--room <id piece or squad name>] [--out dir] [--logs]
//
// --logs reads Workers Logs instead (Workers Observability API): the same
// coopRoom lines from before Analytics Engine, kept only days.
//
// The token needs Account > Account Analytics > Read, and Workers
// Observability > Read for --logs. Prints a Markdown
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

// Workers Logs through the Workers Observability query API: the coopRoom
// lines are structured JSON, kept whole in each event's `source` (the SQL
// API's logs.workersLogs leaves `message` empty for them). Six-hour windows,
// up to 2,000 events each.
async function logRows() {
  const rows = [],
    end = Date.now(),
    step = 6 * 3600e3;
  const list = (v) => (Array.isArray(v) ? v.map(Number).filter(Number.isFinite) : []);
  for (let from = end - hours * 3600e3; from < end; from += step) {
    const result = await api(`https://api.cloudflare.com/client/v4/accounts/${account}/workers/observability/telemetry/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        queryId: "coop-rooms",
        view: "events",
        limit: 2000,
        timeframe: { from, to: Math.min(end, from + step) },
        parameters: {
          datasets: ["cloudflare-workers"],
          filters: [{ key: "$metadata.service", operation: "eq", type: "string", value: "sector-control-coop" }],
        },
      }),
    });
    if (!result.ok) throw new Error(`Workers Observability ${result.status}: ${result.text.slice(0, 600)}`);
    const events = JSON.parse(result.text).result?.events?.events ?? [];
    if (events.length >= 2000) console.error(`warning: ${new Date(from).toISOString()} window hit 2,000 events; some lines missing`);
    for (const event of events) {
      const line = event.source;
      if (line?.fairPlay) {
        rows.push({
          timestamp: new Date(event.timestamp).toISOString().replace("T", " ").slice(0, 19),
          room: String(event.$workers?.durableObjectId ?? "?").slice(0, 16),
          kind: "fairPlay",
          map: line.map ?? "",
          squad: "",
          tick: line.tick,
          line: JSON.stringify(line),
        });
        continue;
      }
      if (!line?.coopRoom) continue;
      const c = line.coopRoom,
        m = line.lastMinute ?? line.roundEnded;
      rows.push({
        timestamp: new Date(event.timestamp).toISOString().replace("T", " ").slice(0, 19),
        room: String(event.$workers?.durableObjectId ?? "?").slice(0, 16),
        kind: line.roundEnded ? "roundEnded" : "minute",
        map: c.map ?? "",
        squad: "",
        tick: c.tick,
        teamSize: c.teamSize,
        players: c.playersConnected,
        pingMax: Math.max(0, ...list(c.pings)),
        tps: m?.ticksPerSecond?.mean ?? 0,
        tpsMin: m?.ticksPerSecond?.min ?? 0,
        kbOut: m?.kbOutPerSecondPerPlayer ?? 0,
        bufferedMax: Math.max(0, ...list(m?.bufferedMaxBytes)),
        line: JSON.stringify(line),
      });
    }
  }
  return rows.filter((r) => !room || r.room.startsWith(room)).sort((x, y) => x.timestamp.localeCompare(y.timestamp));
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

// Fair play lines (worker/coop.ts logFairPlay: reports, votes, flags) get their own table.
const fairPlay = rows.filter((r) => r.kind === "fairPlay");
// Where each battle's server ran and where its players came in (worker/battles/server-place.ts).
const servers = rows.filter((r) => r.kind === "server");
const rooms = new Map();
for (const row of rows) {
  if (row.kind === "fairPlay" || row.kind === "server") continue;
  const list = rooms.get(row.room) ?? [];
  list.push(row);
  rooms.set(row.room, list);
}
const n = (v) => Number(v) || 0;
// A room that averages more than 31 steps a second is one stepping 60 times.
const slowMinute = (r) => r.kind === "minute" && n(r.tpsMin) < (n(r.tps) > 31 ? 60 : 30) * 0.97;
const kb = (bytes) => `${Math.round(n(bytes) / 1024)}`;
const lines = [
  `# Co-op rooms, last ${hours} h${room ? ` matching ${room}` : ""}${fromLogs ? " (Workers Logs)" : ""}`,
  "",
  `${rooms.size} room(s), ${rows.length} stats line(s). Flags: **slow** = under 97% of the steps due (60 a second; 30 before 2026-12-22, or with COOP_TICK_RATE=30) at some second, **backed up** = a player's send buffer over 64 KB.`,
  "",
];
for (const [id, list] of [...rooms].sort((a, b) => String(b[1].at(-1).timestamp).localeCompare(String(a[1].at(-1).timestamp)))) {
  const first = list[0],
    last = list.at(-1),
    name = list.find((r) => r.squad)?.squad;
  const slow = list.filter(slowMinute).length;
  const backed = list.filter((r) => n(r.bufferedMax) > 64 * 1024).length;
  lines.push(
    `## ${id}${name ? ` (${name})` : ""} · ${last.map || "lobby"} ${n(last.teamSize)} a side`,
    "",
    `${first.timestamp} to ${last.timestamp} UTC · ${list.length} line(s) · slow minutes ${slow} · backed-up minutes ${backed}`,
    "",
    "| UTC | Kind | Tick | Players | Ping max ms | Ticks/s mean (min) | KB/s out per player | Send buffer max KB | |",
    "|---|---|---|---|---|---|---|---|---|",
  );
  for (const r of list) {
    const flags = [slowMinute(r) ? "slow" : "", n(r.bufferedMax) > 64 * 1024 ? "backed up" : ""].filter(Boolean).join(", ");
    lines.push(
      `| ${String(r.timestamp).slice(11, 19)} | ${r.kind} | ${n(r.tick)} | ${n(r.players)} | ${n(r.pingMax)} | ${n(r.tps).toFixed(1)} (${n(r.tpsMin).toFixed(1)}) | ${n(r.kbOut).toFixed(0)} | ${kb(r.bufferedMax)} | ${flags} |`,
    );
  }
  lines.push("");
}
if (servers.length) {
  lines.push(
    `## Battle servers (${servers.length})`,
    "",
    "Where Cloudflare ran each battle's server, the data centers its players came in through (the first is who it was started for), and their round trips at the last look.",
    "",
    "| UTC, stopped | Map | Server | Players came in at | Round trips, ms |",
    "|---|---|---|---|---|",
  );
  for (const r of servers) {
    const { server, entries, pings } = JSON.parse(r.line);
    const place = [server?.location, server?.region, server?.country].filter(Boolean).join(", ");
    lines.push(
      `| ${String(r.timestamp).slice(0, 19)} | ${r.map || "lobby"} | ${place || "unknown"} | ${entries.join(", ")} | ${pings.join(", ")} |`,
    );
  }
  lines.push("");
}
if (fairPlay.length) {
  lines.push(
    `## Fair play (${fairPlay.length})`,
    "",
    "Reports, votes and flags from public battles (src/coop/fair-play.ts). Seats only; no names or addresses are kept.",
    "",
    "| UTC | Room | Map | What | Detail |",
    "|---|---|---|---|---|",
  );
  for (const r of fairPlay) {
    let l = {};
    try {
      l = JSON.parse(r.line);
    } catch {
      /* cut at 15 KB */
    }
    const what =
      l.fairPlay === "report"
        ? `report on seat ${l.target}: ${l.reason} (${l.result})`
        : l.fairPlay === "vote"
          ? `vote on seat ${l.target}: ${l.reason}, ${l.passed ? "passed" : "failed"} ${l.yes}/${l.needed}${l.server ? " (called by the room)" : ""}`
          : `flag seat ${l.seat}: ${l.flag}`;
    const record = l.record
      ? `shots ${l.record.shots} hits ${l.record.hits} heads ${l.record.heads} kills ${l.record.kills} team kills ${l.record.teamKills}`
      : "";
    lines.push(`| ${String(r.timestamp).slice(11, 19)} | ${r.room} | ${r.map || ""} | ${what} | ${record} |`);
  }
  lines.push("");
}
const report = lines.join("\n");
console.log(report);
if (out) {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "summary.md"), report);
  writeFileSync(
    join(out, "lines.json"),
    JSON.stringify(
      rows.map((r) => {
        let parsed = r.line;
        try {
          parsed = JSON.parse(r.line);
        } catch {
          /* cut at 15 KB: keep the text */
        }
        return { at: r.timestamp, room: r.room, squad: r.squad || undefined, kind: r.kind, line: parsed };
      }),
      null,
      1,
    ),
  );
}
