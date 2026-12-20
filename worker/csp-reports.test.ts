import { describe, expect, it } from "vitest";
import { blockedSource, cspReportRequest, readViolations } from "./csp-reports";

const report = (r: Record<string, unknown>) => ({ "csp-report": { "document-uri": "https://bellummagnum.com/armory/?x=1", ...r } });
const post = (body: unknown, ip = "5.6.7.8") =>
  new Request("https://bellummagnum.com/csp-report", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "Content-Type": "application/csp-report", "CF-Connecting-IP": ip, "User-Agent": "Mozilla/5.0 Firefox/150.0" },
  });

describe("CSP reports", () => {
  it("keeps only the origin of a blocked address, or the browser's keyword", () => {
    expect(blockedSource("https://evil.example/path/x.js?q=1")).toBe("https://evil.example");
    expect(blockedSource("inline")).toBe("inline");
    expect(blockedSource("data:image/png;base64,AAAA")).toBe("data");
  });

  it("reads both report shapes and drops Cloudflare's own inline snippet", () => {
    expect(readViolations(report({ "effective-directive": "script-src-elem", "blocked-uri": "https://x.example/a.js" }))).toEqual([
      { directive: "script-src-elem", blocked: "https://x.example", page: "/armory/", sample: "" },
    ]);
    expect(
      readViolations([
        {
          type: "csp-violation",
          body: { effectiveDirective: "img-src", blockedURL: "https://i.example/p.png", documentURL: "https://bellummagnum.com/" },
        },
        { type: "deprecation", body: {} },
      ]),
    ).toEqual([{ directive: "img-src", blocked: "https://i.example", page: "/", sample: "" }]);
    expect(
      readViolations(
        report({ "effective-directive": "script-src-elem", "blocked-uri": "inline", "script-sample": "window.__CF$cv$params={r:'a'}" }),
      ),
    ).toEqual([]);
    expect(readViolations({ nonsense: true })).toEqual([]);
  });

  it("writes a row per violation and answers 204; ignores other paths", async () => {
    const points: AnalyticsEngineDataPoint[] = [];
    const env = { FIELD_REPORTS: { writeDataPoint: (p?: AnalyticsEngineDataPoint) => p && points.push(p) } };
    const response = await cspReportRequest(
      post(report({ "effective-directive": "connect-src", "blocked-uri": "wss://other.example/x" })),
      env,
    );
    expect(response?.status).toBe(204);
    expect(points[0]).toEqual({
      indexes: ["csp"],
      blobs: ["csp", "connect-src", "wss://other.example", "/armory/", "", "firefox", "other"],
      doubles: [1],
    });
    expect(await cspReportRequest(new Request("https://bellummagnum.com/elsewhere", { method: "POST" }), env)).toBeNull();
    expect((await cspReportRequest(post("not json", "9.9.9.9"), env))?.status).toBe(400);
    expect((await cspReportRequest(post("x".repeat(9000), "9.9.9.8"), env))?.status).toBe(413);
  });

  it("limits how many reports one address sends", async () => {
    const env = { FIELD_REPORTS: { writeDataPoint: () => {} } };
    const statuses = [];
    for (let i = 0; i < 22; i++)
      statuses.push((await cspReportRequest(post(report({ "effective-directive": "img-src" }), "1.1.1.1"), env))?.status);
    expect(statuses.slice(0, 20).every((s) => s === 204)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
  });
});
