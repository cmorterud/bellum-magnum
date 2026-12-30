import { describe, expect, it } from "vitest";
import { browserFamily, dataPoint, fieldReportRequest, osFamily } from "./field-reports";
import type { BattleReport, ErrorReport, FieldContext } from "../src/field-reports";

const context: FieldContext = {
  build: "abc1234",
  platform: "site",
  map: "ypres",
  mode: "offensive",
  quality: "high",
  gpu: "ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)",
  coop: true,
  teamSize: 16,
  dpr: 2,
  cores: 8,
  memory: 0,
};
const battle: BattleReport = {
  kind: "battle",
  context,
  seconds: 300,
  frames: 18_000,
  hitches: [3, 1, 0, 0],
  worstMs: 310,
  p50Ms: 17,
  p95Ms: 21,
  p99Ms: 40,
  worstAt: 42,
  worstWorkMs: 200,
  worstDrawMs: 60,
  pageReadyMs: 3100,
};

function env() {
  const points: AnalyticsEngineDataPoint[] = [];
  return {
    points,
    env: {
      COOP_ORIGIN: "https://bellummagnum.com",
      FIELD_REPORTS: { writeDataPoint: (p?: AnalyticsEngineDataPoint) => p && points.push(p) },
    },
  };
}
const post = (body: string, origin = "https://bellummagnum.com", ip = "1.2.3.4") =>
  new Request("https://bellummagnum.com/field-report", {
    method: "POST",
    body,
    headers: {
      Origin: origin,
      "CF-Connecting-IP": ip,
      "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140 Safari/537.36",
    },
  });

describe("field report endpoint", () => {
  it("keeps a valid report as one data point", async () => {
    const { env: e, points } = env();
    const response = await fieldReportRequest(post(JSON.stringify(battle)), e);
    expect(response?.status).toBe(204);
    expect(points).toHaveLength(1);
    expect(points[0].blobs?.slice(0, 9)).toEqual(["battle", "abc1234", "site", "ypres", "offensive", "high", "Apple M3", "chrome", "mac"]);
    expect(points[0].doubles).toEqual([1, 16, 2, 8, 0, 300, 18_000, 3, 1, 0, 0, 310, 17, 21, 40, 3100, 42, 200, 60]);
  });

  it("refuses other origins, bad bodies and floods", async () => {
    const { env: e, points } = env();
    expect((await fieldReportRequest(post(JSON.stringify(battle), "https://evil.example"), e))?.status).toBe(403);
    expect((await fieldReportRequest(post("{", undefined, "5.5.5.5"), e))?.status).toBe(400);
    expect((await fieldReportRequest(post(JSON.stringify({ ...battle, seconds: 1 }), undefined, "5.5.5.5"), e))?.status).toBe(422);
    expect((await fieldReportRequest(post("x".repeat(5000), undefined, "5.5.5.5"), e))?.status).toBe(413);
    let last = 0;
    for (let i = 0; i < 40; i++) last = (await fieldReportRequest(post(JSON.stringify(battle), undefined, "9.9.9.9"), e))!.status;
    expect(last).toBe(429);
    expect(points.length).toBeLessThanOrEqual(30);
  });

  it("ignores other paths", async () => {
    expect(await fieldReportRequest(new Request("https://bellummagnum.com/war-office"), env().env)).toBeNull();
  });

  it("lays out error rows", () => {
    const error: ErrorReport = { kind: "error", context, message: "TypeError: x", where: "main.js:1:2", stack: "at f", at: 12, count: 2 };
    const p = dataPoint(error, "firefox", "windows", "DE");
    expect(p.blobs).toEqual([
      "error",
      "abc1234",
      "site",
      "ypres",
      "offensive",
      "high",
      "Apple M3",
      "firefox",
      "windows",
      "DE",
      "TypeError: x",
      "main.js:1:2",
      "at f",
    ]);
    expect(p.doubles).toEqual([1, 16, 2, 8, 0, 12, 2]);
  });

  it("reduces the User-Agent to families", () => {
    expect(browserFamily("Mozilla/5.0 (Windows NT 10.0) Gecko/20100101 Firefox/140.0")).toBe("firefox");
    expect(browserFamily("Mozilla/5.0 Chrome/140 Safari/537.36 Edg/140")).toBe("edge");
    expect(browserFamily("Mozilla/5.0 (iPhone) Version/18 Mobile Safari/604.1")).toBe("safari");
    expect(osFamily("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe("ios");
    expect(osFamily("Mozilla/5.0 (X11; CrOS x86_64)")).toBe("chromeos");
  });
});
