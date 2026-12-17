import { describe, expect, it } from "vitest";
import { countEndpoint, countUrl, eventName } from "./analytics";

const live = { code: "sector-control", hostname: "codymorterud.com", search: "?map=verdun", webdriver: false };

describe("play counts", () => {
  it("counts on the public site when a site code is configured", () => {
    expect(countEndpoint(live)).toBe("https://sector-control.goatcounter.com/count");
  });

  it("sends nothing without a code, locally, from automated browsers or review URLs", () => {
    expect(countEndpoint({ ...live, code: undefined })).toBeUndefined();
    expect(countEndpoint({ ...live, code: "" })).toBeUndefined();
    expect(countEndpoint({ ...live, code: "evil.example/x" })).toBeUndefined();
    expect(countEndpoint({ ...live, hostname: "127.0.0.1" })).toBeUndefined();
    expect(countEndpoint({ ...live, hostname: "localhost" })).toBeUndefined();
    expect(countEndpoint({ ...live, webdriver: true })).toBeUndefined();
    for (const search of ["?autoplay", "?demo", "?playtest&renderReview", "?coop=x&coopReview", "?perf"])
      expect(countEndpoint({ ...live, search })).toBeUndefined();
  });

  it("builds tidy event paths", () => {
    expect(eventName("match", "verdun", "offensive")).toBe("match/verdun/offensive");
    expect(eventName("finish", "ypres", "ctf", "Victory")).toBe("finish/ypres/ctf/victory");
    expect(eventName("training", undefined, "Fire & Move")).toBe("training/fire-move");
  });

  it("marks events and passes the referrer for visits", () => {
    const event = new URL(countUrl("https://x.goatcounter.com/count", "match/verdun/offensive", { event: true }));
    expect(event.searchParams.get("p")).toBe("match/verdun/offensive");
    expect(event.searchParams.get("e")).toBe("true");
    const visit = new URL(
      countUrl("https://x.goatcounter.com/count", "/sector-control/", { event: false, referrer: "https://reddit.com/" }),
    );
    expect(visit.searchParams.has("e")).toBe(false);
    expect(visit.searchParams.get("r")).toBe("https://reddit.com/");
  });
});
