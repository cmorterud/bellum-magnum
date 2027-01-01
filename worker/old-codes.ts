// Codes from before players' codes had a key (worker/player-codes.ts) lie where
// they were written until something deletes them. The Training board clears its
// own. The rooms that once banned somebody are the ones whose battle voted him
// out, and the fair-play records, kept three months, say which those were.
//
// The first go, in the release of 2026-12-30, cleared none: its question left
// out the dataset's full name and a first day, and Cloudflare refuses both. So
// the squad lobby asks again, a few times over, since Cloudflare often answers
// with rows missing, and /old-codes says how it went. All this can go once it
// has said that nothing is left.
const minute = 60_000;
export const oldCodeSweeps = { everyMs: 10 * minute, times: 6 };
const asks = 5,
  keptMs = 90 * 24 * 60 * minute;

export interface OldCodesEnv {
  ANALYTICS_SQL?: AnalyticsSQLBinding;
  COOP_ROOMS?: { getByName(name: string): { clearOldBans(): Promise<boolean> } };
}

/** How one go went. Numbers only: no room, player or code. */
export interface OldCodesTold {
  /** Fair-play records found. None means that the answer can't be trusted. */
  records: number;
  /** Battles that voted somebody out, and how many of them no longer say which they were. */
  battles: number;
  unnamed: number;
  /** Rooms that still held an old code, now deleted, and rooms that couldn't be asked. */
  cleared: number;
  failed: number;
  /** Questions Cloudflare refused. */
  refused: number;
}

export async function clearOldCodes(env: OldCodesEnv, now: number): Promise<OldCodesTold> {
  const told: OldCodesTold = { records: 0, battles: 0, unnamed: 0, cleared: 0, failed: 0, refused: 0 };
  const from = "FROM events.analyticsEngine.coop_room_stats WHERE timestamp >= $from AND blob1 = 'fairPlay'",
    params = { from: new Date(now - keptMs).toISOString() };
  const ask = async <T extends Record<string, unknown>>(query: string): Promise<T[]> => {
    try {
      return (await env.ANALYTICS_SQL!.query<T>({ query, params })).data;
    } catch (error) {
      console.warn("Old codes not asked for", error);
      told.refused++;
      return [];
    }
  };
  const rooms = new Set<string>();
  for (let i = 0; i < asks; i++) {
    const [count] = await ask<{ records: number }>(`SELECT COUNT(*) AS records ${from}`);
    told.records = Math.max(told.records, Number(count?.records ?? 0));
    for (const row of await ask<{ room: string }>(
      `SELECT blob3 AS room, COUNT(*) AS votes ${from} AND blob4 LIKE '%"passed":true%' GROUP BY room LIMIT 1000`,
    ))
      rooms.add(row.room ?? "");
  }
  told.battles = rooms.size;
  for (const room of rooms) {
    if (!room) told.unnamed++;
    else
      try {
        if (await env.COOP_ROOMS!.getByName(room).clearOldBans()) told.cleared++;
      } catch (error) {
        console.warn("Old codes not cleared", error);
        told.failed++;
      }
  }
  return told;
}

/** GET /old-codes: how the clearing went, for us to look up; null for any other path. */
export async function oldCodesRequest(
  request: Request,
  env: {
    SQUAD_LOBBY: { getByName(name: string): { oldCodes(): unknown } };
    TRAINING_BOARD: { getByName(name: string): { oldCodes(): unknown } };
  },
  course: string,
): Promise<Response | null> {
  if (new URL(request.url).pathname !== "/old-codes") return null;
  if (request.method !== "GET") return new Response("Method not allowed", { status: 405 });
  // An object can run its old code for up to a day after a release, and then can't say.
  const said = async (ask: () => unknown) => {
    try {
      return await ask();
    } catch {
      return null;
    }
  };
  return Response.json(
    {
      battles: await said(() => env.SQUAD_LOBBY.getByName("lobby").oldCodes()),
      training: await said(() => env.TRAINING_BOARD.getByName(course).oldCodes()),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
