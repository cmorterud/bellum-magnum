// Temporary: which form of the health page's question the live database takes. Prints errors and row counts only.
const { CLOUDFLARE_ACCOUNT_ID: a, CLOUDFLARE_API_TOKEN: token } = process.env;
const start = new Date(Date.now() - 7 * 86400e3).toISOString();
const from = "FROM events.analyticsEngine.visits WHERE timestamp >= $from AND blob1 = 'notes'";
const latest = (cols) => cols.map(([c, n]) => `argMax(${c}, timestamp) AS ${n}`).join(", ");
const nums = [["double6", "seconds"], ["double7", "shots"], ["double8", "hits"], ["double9", "kills"], ["double10", "deaths"], ["double11", "flags"], ["double12", "calls"]];
const tail = "GROUP BY visit, battle ORDER BY battle DESC LIMIT 500";
const asks = {
  whole: `SELECT index1 AS visit, double5 AS battle, argMax(blob8, timestamp) AS text, ${latest(nums)} ${from} ${tail}`,
  textOnly: `SELECT index1 AS visit, double5 AS battle, argMax(blob8, timestamp) AS text ${from} ${tail}`,
  numbersOnly: `SELECT index1 AS visit, double5 AS battle, ${latest(nums)} ${from} ${tail}`,
  oneNumber: `SELECT index1 AS visit, double5 AS battle, argMax(double6, timestamp) AS seconds ${from} ${tail}`,
  noOrder: `SELECT index1 AS visit, double5 AS battle, argMax(blob8, timestamp) AS text, ${latest(nums)} ${from} GROUP BY visit, battle LIMIT 500`,
  approx: `SELECT index1 AS visit, double5 AS battle, argMax(blob8, timestamp) AS text, ${nums.map(([c, n]) => `APPROX_MAX(${c}) AS ${n}`).join(", ")} ${from} ${tail}`,
  otherNames: `SELECT index1 AS visit, double5 AS battle, argMax(blob8, timestamp) AS words, ${latest(nums.map(([c, n]) => [c, "n_" + n]))} ${from} ${tail}`,
  raw: `SELECT index1 AS visit, double5 AS battle, blob8 AS text, ${nums.map(([c, n]) => `${c} AS ${n}`).join(", ")} ${from} ORDER BY timestamp DESC LIMIT 1000`,
};
for (const [name, query] of Object.entries(asks)) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${a}/analytics/sql`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, params: { from: start } }),
  });
  const text = await r.text();
  let rows;
  try {
    const j = JSON.parse(text);
    rows = (j.data ?? j.result?.data)?.length;
  } catch {}
  console.log(`TRY ${name}: ${r.status} ${rows ?? text.slice(0, 500).replaceAll(a, "account")}`);
}
