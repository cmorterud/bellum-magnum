// Where a battle's server ran and where its players came in, to see whether
// Cloudflare puts servers near them: it promises neither that a container runs
// near its Durable Object nor near anybody. Data centres only, never an address.
import { serverPattern } from "../../src/visit-events";

export type ServerPlaceEnv = { CLOUDFLARE_LOCATION?: string; CLOUDFLARE_REGION?: string; CLOUDFLARE_COUNTRY_A2?: string };
export const serverPlace = (env: ServerPlaceEnv) => ({
  location: env.CLOUDFLARE_LOCATION ?? null,
  region: env.CLOUDFLARE_REGION ?? null,
  country: env.CLOUDFLARE_COUNTRY_A2 ?? null,
});
/** The same for the players' pages, which tell it to the owner's health page: "ord06 US". */
export function serverLine({ CLOUDFLARE_LOCATION: at = "", CLOUDFLARE_COUNTRY_A2: country }: ServerPlaceEnv): string | undefined {
  const line = [at.toLowerCase(), country].filter(Boolean).join(" ");
  return serverPattern.test(line) ? line : undefined;
}
export type RoomStatus = { map: string | null; pings: (number | null)[] };
/** What a look at the server answers (battle-server.ts, alarm). */
export type ServerLook = RoomStatus & { used: boolean; server: ReturnType<typeof serverPlace> };

/** What is remembered of a battle until its server stops. tried: the places it could have run in, and how far each was: from the first player to its object, and from there to it. entries: the first is the player it was started for. object: where the Durable Object is that every player's line passes through. */
export type Whereabouts = {
  object?: string;
  tried?: string[];
  entries?: string[];
  map?: string;
  pings?: number[];
  server?: ServerLook["server"];
};
/** The data centre this code runs in, which a Durable Object isn't told. */
export async function dataCentre(): Promise<string> {
  try {
    const answer = await fetch("https://cloudflare.com/cdn-cgi/trace", { signal: AbortSignal.timeout(3_000) });
    return /^colo=([A-Z]{3})$/m.exec(await answer.text())?.[1] ?? "";
  } catch {
    return "";
  }
}
const mostEntries = 32;
export const cameIn = (seen: Whereabouts, entry: string): Whereabouts =>
  (seen.entries?.length ?? 0) < mostEntries ? { ...seen, entries: [...(seen.entries ?? []), entry] } : seen;
/** The last look that found players measured is the one that counts. A server started before a deploy may tell less. */
export function looked(seen: Whereabouts, { map, pings = [], server }: Partial<ServerLook>): Whereabouts {
  const measured = pings.filter((ping) => ping !== null);
  return { ...seen, ...(server ? { server } : {}), ...(map ? { map } : {}), ...(measured.length ? { pings: measured } : {}) };
}

/** One line a server in coop_room_stats, laid out as the room's own (worker/room-points.ts). */
export function whereaboutsPoint(room: string, seen: Whereabouts): AnalyticsEngineDataPoint {
  const pings = seen.pings ?? [];
  return {
    indexes: [room.slice(0, 16)],
    blobs: [
      "server",
      seen.map ?? "",
      "",
      JSON.stringify({ server: seen.server, object: seen.object, tried: seen.tried, entries: seen.entries ?? [], pings }),
    ],
    doubles: [0, 0, seen.entries?.length ?? 0, Math.max(0, ...pings)],
  };
}
