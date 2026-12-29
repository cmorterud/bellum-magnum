// Temporary: which form of the health page's question the live database takes. Prints errors and row counts only.
const { CLOUDFLARE_ACCOUNT_ID: a, CLOUDFLARE_API_TOKEN: token } = process.env;
const start = new Date(Date.now() - 7 * 86400e3).toISOString();
const from = "FROM events.analyticsEngine.visits WHERE timestamp >= $from AND blob1 = 'notes'";
const latest = (cols) => cols.map(([c, n]) => `argMax(${c}, timestamp) AS ${n}`).join(", ");
const nums = [["double6", "seconds"], ["double7", "shots"], ["double8", "hits"], ["double9", "kills"], ["double10", "deaths"], ["double11", "flags"], ["double12", "calls"]];
const tail = "GROUP BY visit, battle ORDER BY battle DESC LIMIT 500";
const head = `SELECT index1 AS visit, double5 AS battle, argMax(blob8, timestamp) AS text, ${latest(nums)}`;
const asks = {
  byColumn: `${head} ${from} GROUP BY visit, battle ORDER BY double5 DESC LIMIT 500`,
  allColumns: `${head} ${from} GROUP BY index1, double5 ORDER BY double5 DESC LIMIT 500`,
  byLast: `${head}, APPROX_MAX(double5) AS began ${from} GROUP BY visit, battle ORDER BY began DESC LIMIT 500`,
  byTime: `${head}, APPROX_MAX(timestamp) AS told ${from} GROUP BY visit, battle ORDER BY told DESC LIMIT 500`,
};
for (const [name, query] of Object.entries(asks)) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${a}/analytics/sql`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, params: { from: start } }),
  });
  const text = await r.text();
  let rows, shape;
  try {
    const j = JSON.parse(text);
    shape = JSON.stringify((j.data ?? j.result?.data)?.map((r) => [r.battle, r.seconds, String(r.text).length]));
    rows = (j.data ?? j.result?.data)?.length;
  } catch {}
  console.log(`TRY ${name}: ${r.status} ${rows ?? text.slice(0, 500).replaceAll(a, "account")} ${shape ?? ""}`);
}
