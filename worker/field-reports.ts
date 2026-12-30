import { chipName } from "./chip-name";
import { originAllowed, requestOrigin } from "./origins";
import { hitchBands, maxReportBytes, reportProblem, type FieldReport } from "../src/field-reports";
import { isTestRun } from "../src/test-run";
import { tellWatch, type ErrorWatchEnv, type Later } from "./trouble";
import { RateLimit } from "../src/war-tally";

// POST /field-report: a player's browser reports a script error or how
// smoothly a battle ran (src/field-reports.ts). Each report becomes one
// Analytics Engine data point, kept three months; tools/field-reports.mjs
// reads them back. No address or identifier is stored: the country and the
// browser family come from Cloudflare's request data, and that is all.
export interface FieldReportsEnv extends ErrorWatchEnv {
  FIELD_REPORTS?: AnalyticsEngineDataset;
  COOP_ORIGIN?: string;
}
const localOrigins = new Set(["http://127.0.0.1:5173", "http://localhost:5173", "http://127.0.0.1:4173", "http://localhost:4173"]);
// A page sends at most five errors and one summary per battle. Generous for
// a household behind one address, small enough that a flood costs little.
const perAddress = new RateLimit(30, 10 * 60_000);

/** A coarse browser name from the User-Agent; never the string itself. */
export function browserFamily(ua: string): string {
  if (/Edg\//.test(ua)) return "edge";
  if (/OPR\/|Opera/.test(ua)) return "opera";
  if (/Firefox\//.test(ua)) return "firefox";
  if (/SamsungBrowser/.test(ua)) return "samsung";
  if (/Chrome\//.test(ua)) return "chrome";
  if (/Safari\//.test(ua)) return "safari";
  return "other";
}
export function osFamily(ua: string): string {
  if (/iPhone|iPad|iPod/.test(ua)) return "ios";
  if (/Android/.test(ua)) return "android";
  if (/CrOS/.test(ua)) return "chromeos";
  if (/Mac OS X|Macintosh/.test(ua)) return "mac";
  if (/Windows/.test(ua)) return "windows";
  if (/Linux/.test(ua)) return "linux";
  return "other";
}

/** The Analytics Engine row for a checked report. Blob and double order is read by tools/field-reports.mjs. */
export function dataPoint(report: FieldReport, browser: string, os: string, country: string): AnalyticsEngineDataPoint {
  const c = report.context;
  const shared = [report.kind, c.build, c.platform, c.map, c.mode, c.quality, chipName(c.gpu), browser, os, country];
  const machine = [c.coop ? 1 : 0, c.teamSize, c.dpr, c.cores, c.memory];
  if (report.kind === "error")
    return {
      indexes: [report.kind],
      blobs: [...shared, report.message, report.where, report.stack],
      doubles: [...machine, report.at, report.count],
    };
  // Laid out as an error is, so one question reads both.
  if (report.kind === "lost")
    return {
      indexes: [report.kind],
      blobs: [...shared, `The page closed without warning (${report.stage})`, "", ""],
      doubles: [...machine, report.seconds, 1],
    };
  return {
    indexes: [report.kind],
    blobs: shared,
    doubles: [
      ...machine,
      report.seconds,
      report.frames,
      ...hitchBands.map((_, i) => report.hitches[i]),
      report.worstMs,
      report.p50Ms,
      report.p95Ms,
      report.p99Ms,
      report.pageReadyMs,
      report.worstAt ?? 0,
      report.worstWorkMs ?? 0,
      report.worstDrawMs ?? 0,
    ],
  };
}

/** Handles /field-report; returns null for any other path. */
export async function fieldReportRequest(request: Request, env: FieldReportsEnv, later: Later = () => {}): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== "/field-report") return null;
  const origin = requestOrigin(request) ?? "";
  const allowed = env.COOP_ORIGIN ? originAllowed(env.COOP_ORIGIN, origin) : localOrigins.has(origin);
  if (!allowed) return new Response("Origin not allowed", { status: 403 });
  const headers = { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
  if (request.method === "OPTIONS")
    return new Response(null, {
      status: 204,
      headers: {
        ...headers,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "86400",
      },
    });
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers });
  if (Number(request.headers.get("Content-Length") ?? 0) > maxReportBytes) return new Response("Too large", { status: 413, headers });
  if (!perAddress.take(request.headers.get("CF-Connecting-IP") ?? "local", Date.now()))
    return new Response("Too many reports", { status: 429, headers });
  const body = await request.text();
  if (body.length > maxReportBytes) return new Response("Too large", { status: 413, headers });
  let report: unknown;
  try {
    report = JSON.parse(body);
  } catch {
    return new Response("Not JSON", { status: 400, headers });
  }
  const problem = reportProblem(report);
  if (problem) return new Response(problem, { status: 422, headers });
  const ua = request.headers.get("User-Agent") ?? "";
  // Our own tests get a yes and leave nothing.
  if (isTestRun(ua, (report as FieldReport).context.build)) return new Response(null, { status: 204, headers });
  const country = String((request as { cf?: { country?: unknown } }).cf?.country ?? "");
  const point = dataPoint(report as FieldReport, browserFamily(ua), osFamily(ua), country.slice(0, 2));
  try {
    env.FIELD_REPORTS?.writeDataPoint(point);
  } catch {
    return new Response("Not kept", { status: 503, headers });
  }
  const { kind, context } = report as FieldReport;
  if (kind !== "battle") {
    const [message, location, stack] = (point.blobs ?? []).slice(10).map(String);
    const browser = `${browserFamily(ua)} on ${osFamily(ua)}`;
    tellWatch(env, { kind, message, location, stack, map: context.map, browser, build: context.build }, later);
  }
  return new Response(null, { status: 204, headers });
}
