// Reads Workers Analytics Engine with a token that needs only Account Analytics: Read.
//
// Cloudflare answers about half the time from a copy that lacks rows, has none
// or holds some twice, and doesn't say so (measured 2026-12-29: one 12 hours of
// field reports read four times gave 21, 21, 21 and 0 battles, and 0 to 3
// server errors where an hour before there were 17). So each question is asked
// several times and the answers are put together.
const tries = 4,
  moreTries = 6;

/** The rows of a query; none for a dataset nobody has written to yet. */
export async function rows(sql, env = process.env, ask = once) {
  const answers = await Promise.all(Array.from({ length: tries }, () => ask(sql, env)));
  const first = JSON.stringify(answers[0]);
  if (!answers[0].length || answers.some((a) => JSON.stringify(a) !== first))
    answers.push(...(await Promise.all(Array.from({ length: moreTries }, () => ask(sql, env)))));
  return /\bGROUP BY\b/i.test(sql) ? likeliest(answers) : together(answers);
}

/** What comes up most often; of two as common, the one with the larger `size`. */
function usual(values, size) {
  const times = new Map();
  for (const v of values) times.set(v, (times.get(v) ?? 0) + 1);
  return [...times].sort((a, b) => b[1] - a[1] || size(b[0]) - size(a[0]))[0]?.[0];
}

/** Totals: a row's numbers differ between answers, so one whole answer has to do. An empty one only if all are. */
export function likeliest(answers) {
  const full = answers.filter((a) => a.length).map((a) => JSON.stringify(a));
  return JSON.parse(usual(full, (text) => text.length) ?? "[]");
}

/** Single reports: every one that any answer holds, as many times as most of the answers that hold it say, or fewer. Newest first. */
export function together(answers) {
  const found = new Map();
  for (const answer of answers) {
    const here = new Map();
    for (const row of answer) {
      const key = JSON.stringify(row);
      here.set(key, (here.get(key) ?? 0) + 1);
    }
    for (const [key, times] of here) found.set(key, [...(found.get(key) ?? []), times]);
  }
  return [...found]
    .flatMap(([key, times]) => Array.from({ length: usual(times, (n) => -n) }, () => JSON.parse(key)))
    .sort((a, b) => String(b.timestamp ?? "").localeCompare(String(a.timestamp ?? "")));
}

async function once(sql, { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token }) {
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
