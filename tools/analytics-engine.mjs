// Reads Workers Analytics Engine with a token that needs only Account Analytics: Read.
/** The rows of a query; none for a dataset nobody has written to yet. */
export async function rows(sql, { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env) {
  if (!account || !token) throw new Error("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (Account Analytics: Read)");
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: sql,
  });
  const text = await response.text();
  if (!response.ok) {
    if (/unknown table|does not exist/i.test(text)) return [];
    throw new Error(`Analytics Engine SQL API ${response.status}: ${text.slice(0, 400)}`);
  }
  return JSON.parse(text).data ?? [];
}
