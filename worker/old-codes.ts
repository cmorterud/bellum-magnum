// Clears the codes that were made from players' addresses without a key, before
// 30 December 2026 (worker/player-codes.ts). A public battle kept the code of a
// player it voted out for good, and only the statistics still know which
// battles those were. The squad lobby asks a day after it first runs this code,
// when no room runs the old one any more, and a few times over, since Cloudflare
// often answers with rows missing. This file can go once that is done.
const hour = 60 * 60_000;
export const oldCodeSweeps = { afterMs: 25 * hour, everyMs: hour, times: 6 };

export interface OldCodesEnv {
  ANALYTICS_SQL?: AnalyticsSQLBinding;
  COOP_ROOMS?: { getByName(name: string): { clearOldBans(): Promise<void> } };
}

export async function clearOldCodes(env: OldCodesEnv): Promise<number> {
  if (!env.ANALYTICS_SQL || !env.COOP_ROOMS) return 0;
  const { data } = await env.ANALYTICS_SQL.query<{ room: string }>({
    query: `SELECT blob3 AS room FROM coop_room_stats WHERE blob1 = 'fairPlay' AND blob3 LIKE 'pb-%' AND blob4 LIKE '%"passed":true%' GROUP BY room LIMIT 1000`,
  });
  const rooms = data.map((row) => row.room);
  for (const room of rooms) await env.COOP_ROOMS.getByName(room).clearOldBans();
  return rooms.length;
}
