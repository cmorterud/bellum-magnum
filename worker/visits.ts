import { chipName } from "./chip-name";
import { browserFamily, osFamily } from "./field-reports";
import { playerArea } from "./health-places";
import { callerAddress, overLimit } from "./limits";
import { type ErrorWatchEnv, type Later, tellRelease } from "./trouble";
import { originAllowed, requestOrigin } from "./origins";
import { isTestRun } from "../src/test-run";
import { maxVisitBytes, minuteNumbers, visitPath, visitProblem, type VisitEvent } from "../src/visit-events";
import { RateLimit } from "../src/war-tally";

// POST /visit: one thing that happened in a visit (src/visits.ts), kept three
// months as one Analytics Engine data point. The owner's page reads them back
// (worker/health.ts). The player's country is stored with it, in the
// United States and Canada also west, middle or east (worker/health-places.ts),
// but no address, and nothing that links one visit to the next.
export interface VisitsEnv extends ErrorWatchEnv {
  VISITS?: AnalyticsEngineDataset;
  // Cloudflare's rate limiter (wrangler.jsonc "ratelimits"); missing in unit tests.
  VISITS_LIMIT?: globalThis.RateLimit;
  COOP_ORIGIN?: string;
}
const localOrigins = new Set(["http://127.0.0.1:5173", "http://localhost:5173", "http://127.0.0.1:4173", "http://localhost:4173"]);
// A page says about two things a minute; a household behind one address fits.
const perAddress = new RateLimit(60, 60_000);

/** The row for a checked event. worker/health-queries.ts reads these by position. */
export function visitPoint(e: VisitEvent, browser: string, os: string, nowMs: number, area = ""): AnalyticsEngineDataPoint {
  const at = Math.round(nowMs / 1000 - e.ago);
  return {
    indexes: [e.visit],
    blobs: [e.step, e.build, e.kind, e.map, e.mode, browser, os, e.text, chipName(e.gpu), e.quality, e.from ?? "", area, e.server ?? ""],
    // When it happened; when this browser last did it, 0 for never. The last: seconds a "minute" covers, 0 for not said.
    doubles: [at, e.since < 0 ? 0 : at - e.since, e.load, e.ago, ...minuteNumbers.map((_, i) => e.n[i] ?? 0), e.played ?? 0],
  };
}

/** Handles /visit; returns null for any other path. */
export async function visitRequest(request: Request, env: VisitsEnv, later: Later = () => {}): Promise<Response | null> {
  if (new URL(request.url).pathname !== visitPath) return null;
  const origin = requestOrigin(request) ?? "";
  if (!(env.COOP_ORIGIN ? originAllowed(env.COOP_ORIGIN, origin) : localOrigins.has(origin)))
    return new Response("Origin not allowed", { status: 403 });
  const headers = { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers });
  if (Number(request.headers.get("Content-Length") ?? 0) > maxVisitBytes) return new Response("Too large", { status: 413, headers });
  const address = callerAddress(request);
  if (!perAddress.take(address, Date.now()) || (await overLimit(env.VISITS_LIMIT, `visits:${address}`)))
    return new Response("Too many events", { status: 429, headers });
  const body = await request.text();
  if (body.length > maxVisitBytes) return new Response("Too large", { status: 413, headers });
  let event: unknown;
  try {
    event = JSON.parse(body);
  } catch {
    return new Response("Not JSON", { status: 400, headers });
  }
  const problem = visitProblem(event);
  if (problem) return new Response(problem, { status: 422, headers });
  const ua = request.headers.get("User-Agent") ?? "";
  // Our own tests get a yes and leave nothing.
  if (isTestRun(ua, (event as VisitEvent).build)) return new Response(null, { status: 204, headers });
  tellRelease(env, later);
  try {
    env.VISITS?.writeDataPoint(
      visitPoint(event as VisitEvent, browserFamily(ua), osFamily(ua), Date.now(), playerArea((request as { cf?: unknown }).cf)),
    );
  } catch {
    return new Response("Not kept", { status: 503, headers });
  }
  return new Response(null, { status: 204, headers });
}
