// POST /csp-report: what the site's Content Security Policy would have
// blocked (worker/_headers sends it as Content-Security-Policy-Report-Only,
// security review 2026-12-20). Kept in the field_reports dataset under the
// index "csp", three months; tools/field-reports.mjs groups them. Once a
// few weeks show only expected lines, the policy can be enforced.
//
// Browsers send these themselves, without the page's scripts, so there is no
// Origin check; a body cap and a per-address limit bound what anyone can add.
// Only coarse fields are kept: the directive, the blocked source's origin
// (or a keyword such as "inline"), the page's path and a short sample.
import { browserFamily, osFamily, type FieldReportsEnv } from "./field-reports";
import { callerAddress } from "./limits";
import { RateLimit } from "../src/war-tally";

const maxBytes = 8 * 1024;
const perAddress = new RateLimit(20, 10 * 60_000);

// Cloudflare's own bot-detection snippet, which its edge adds to every page
// as an inline script (see docs/DEPLOY.md). Expected, so not kept.
const edgeSnippet = /^window\.__CF\$cv\$params/;

type Violation = { directive: string; blocked: string; page: string; sample: string };

const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** A source as its origin only ("https://x.com"), or the keyword the browser gave ("inline", "eval"). */
export function blockedSource(uri: string): string {
  try {
    const url = new URL(uri);
    return url.protocol === "http:" || url.protocol === "https:" || url.protocol === "wss:" || url.protocol === "ws:"
      ? url.origin
      : url.protocol.replace(/:$/, "");
  } catch {
    return uri.replace(/[^a-z-]/gi, "").slice(0, 24);
  }
}

const pagePath = (uri: string) => {
  try {
    return new URL(uri).pathname.slice(0, 100);
  } catch {
    return "";
  }
};

/** The violations in a report body: the old report-uri shape ({"csp-report": …}) or a Reporting API list. */
export function readViolations(body: unknown): Violation[] {
  const raw: Record<string, unknown>[] = [];
  if (Array.isArray(body)) {
    for (const r of body.slice(0, 10))
      if (
        r &&
        typeof r === "object" &&
        (r as { type?: unknown }).type === "csp-violation" &&
        typeof (r as { body?: unknown }).body === "object"
      )
        raw.push((r as { body: Record<string, unknown> }).body);
  } else if (body && typeof body === "object" && typeof (body as Record<string, unknown>)["csp-report"] === "object") {
    raw.push((body as Record<string, Record<string, unknown>>)["csp-report"]);
  }
  return raw
    .map((r) => ({
      directive: text(r["effective-directive"] ?? r.effectiveDirective ?? r["violated-directive"], 40).split(" ")[0],
      blocked: blockedSource(text(r["blocked-uri"] ?? r.blockedURL, 300)),
      page: pagePath(text(r["document-uri"] ?? r.documentURL, 300)),
      sample: text(r["script-sample"] ?? r.sample, 60),
    }))
    .filter((v) => v.directive && !edgeSnippet.test(v.sample));
}

/** Handles /csp-report; returns null for any other path. */
export async function cspReportRequest(request: Request, env: FieldReportsEnv): Promise<Response | null> {
  if (new URL(request.url).pathname !== "/csp-report") return null;
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (Number(request.headers.get("Content-Length") ?? 0) > maxBytes) return new Response("Too large", { status: 413 });
  if (!perAddress.take(callerAddress(request), Date.now())) return new Response("Too many reports", { status: 429 });
  const body = await request.text();
  if (body.length > maxBytes) return new Response("Too large", { status: 413 });
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return new Response("Not JSON", { status: 400 });
  }
  const ua = request.headers.get("User-Agent") ?? "";
  try {
    for (const v of readViolations(parsed))
      env.FIELD_REPORTS?.writeDataPoint({
        indexes: ["csp"],
        blobs: ["csp", v.directive, v.blocked, v.page, v.sample, browserFamily(ua), osFamily(ua)],
        doubles: [1],
      });
  } catch {
    /* a lost report is fine */
  }
  return new Response(null, { status: 204 });
}
