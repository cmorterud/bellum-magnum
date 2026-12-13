// Which Cloudflare log APIs this token can read (temporary probe).
const { CLOUDFLARE_ACCOUNT_ID: a, CLOUDFLARE_API_TOKEN: t } = process.env;
const call = async (label, url, body, json) => {
  const r = await fetch(url, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${t}`, ...(json ? { "Content-Type": "application/json" } : {}) }, body });
  console.log(`== ${label}: ${r.status}\n${(await r.text()).slice(0, 1500)}\n`);
};
const sql = q => call(q.slice(0, 90), "https://api.cloudflare.com/client/v4/analytics/sql", q);
await sql(`SELECT count() AS n FROM logs.workersLogs WHERE accountTag = '${a}' AND timestamp >= NOW() - INTERVAL '1' HOUR`);
await sql(`SELECT timestamp, scriptName FROM logs.workersLogs WHERE accountTag = '${a}' AND timestamp >= NOW() - INTERVAL '1' HOUR LIMIT 2`);
await sql(`SELECT timestamp, message FROM logs.workersLogs WHERE accountTag = '${a}' AND timestamp >= NOW() - INTERVAL '1' HOUR LIMIT 2`);
await sql(`SELECT count() AS n FROM events.httpRequests WHERE accountTag = '${a}' AND timestamp >= NOW() - INTERVAL '1' HOUR`);
await call("token verify", "https://api.cloudflare.com/client/v4/user/tokens/verify");
await call("telemetry keys", `https://api.cloudflare.com/client/v4/accounts/${a}/workers/observability/telemetry/keys`, JSON.stringify({}), true);
const now = Date.now();
await call("telemetry query", `https://api.cloudflare.com/client/v4/accounts/${a}/workers/observability/telemetry/query`, JSON.stringify({
  queryId: "coop-rooms", view: "events", limit: 3, timeframe: { from: now - 3600e3, to: now },
  parameters: { datasets: ["cloudflare-workers"], filters: [{ key: "$metadata.service", operation: "eq", type: "string", value: "sector-control-coop" }] } }), true);
