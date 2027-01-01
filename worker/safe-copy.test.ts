import { describe, expect, it } from "vitest";
import { freshRecord, loadRecord, saveRecord } from "../src/career";
import { addKill, pickFitting, readFittings } from "../src/fitting-record";
import { addDeeds, pickMastery, readMastery } from "../src/mastery-record";
import { bringBack, copyOf, keepCopy, takeCopy } from "../src/safe-copy";
import { maxCopyBytes } from "../src/safe-copy-rules";
import { saveKeys } from "../src/save-store";
import { safeCopyRequest } from "./safe-copy";

const site = "https://bellummagnum.com",
  url = new URL("/safe-copy", site),
  env = { COOP_ORIGIN: site };
const storage = () => {
  const kept = new Map<string, string>();
  return { available: true, kept, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
};
/** A browser that keeps cookies as told and talks to the real handler. */
function browser() {
  let cookie = "";
  const sent: string[] = [];
  const net = (async (to: URL, init: RequestInit = {}) => {
    const request = new Request(to, {
      ...init,
      headers: { "Sec-Fetch-Site": "same-origin", ...(cookie && { Cookie: `other=1; ${cookie}` }) },
    });
    sent.push(request.method);
    const reply = (await safeCopyRequest(request, env))!,
      set = reply.headers.get("Set-Cookie");
    if (set) cookie = set.split(";")[0];
    return reply;
  }) as typeof fetch;
  return { net, sent, cookie: () => cookie };
}
const veteran = (battles = 9) => ({ ...freshRecord(), battles, merit: 5000, ribbons: ["first-action"] });

describe("the safety copy of progress", () => {
  it("brings rank and class choices back after the browser emptied its storage", async () => {
    const { net } = browser(),
      before = storage(),
      record = veteran();
    saveRecord(record, before);
    addDeeds("bigCharge", 5, before);
    pickMastery("sapper", "bigCharge", before);
    for (let i = 0; i < 12; i++) addKill("boltAction", before);
    pickFitting("boltAction", "sling", before);
    expect(await bringBack(before, url, net)).toBe(false);
    await keepCopy(before, url, net);
    const after = storage();
    saveRecord(freshRecord(), after);
    expect(await bringBack(after, url, net)).toBe(true);
    expect(loadRecord(after)).toEqual(record);
    expect(readMastery(after)).toEqual({ done: { bigCharge: 5 }, picked: ["bigCharge"] });
    expect(readFittings(after)).toEqual({ kills: { boltAction: 12 }, picked: ["boltAction:sling"] });
    // Asked once: the next visit doesn't add it a second time.
    expect(await bringBack(after, url, net)).toBe(false);
  });

  it("sends nothing until it has asked, so a new record never replaces the old copy", async () => {
    const { net, sent, cookie } = browser(),
      s = storage();
    saveRecord(veteran(), s);
    await keepCopy(s, url, net);
    expect(sent).toEqual([]);
    await bringBack(s, url, net);
    await keepCopy(s, url, net);
    expect(sent).toEqual(["GET", "POST"]);
    expect(cookie()).toMatch(/^progress=/);
    // Where the server can't be reached nothing is marked as asked.
    const cut = storage();
    await expect(bringBack(cut, url, (() => Promise.reject(Error("offline"))) as typeof fetch)).rejects.toThrow();
    expect(cut.getItem(saveKeys.safeCopy)).toBeNull();
  });

  it("adds a battle fought before the answer came, and leaves the same soldier alone", () => {
    const s = storage(),
      here = veteran(1);
    saveRecord(here, s);
    expect(takeCopy({ career: here }, s)).toBe(false);
    expect(takeCopy({ career: veteran(9) }, s)).toBe(true);
    expect(loadRecord(s).battles).toBe(10);
    for (const broken of [null, 3, {}, { career: 7 }, { career: {} }]) expect(takeCopy(broken, s)).toBe(false);
  });

  it("always fits in a cookie", async () => {
    const log = Array.from({ length: 12 }, () => ({
      at: new Date().toISOString(),
      map: "a-map-with-a-long-name",
      result: "victory" as const,
      merit: 123456,
    }));
    const text = copyOf(
      { ...veteran(), log, ribbons: Array(30).fill("a-ribbon-with-a-name"), bars: Array(14).fill("spring-offensive") },
      { done: {}, picked: [] },
      {
        kills: { boltAction: 99999, selfLoader: 99999, scopedRifle: 99999, lightGun: 99999 },
        picked: ["boltAction:bigMagazine", "selfLoader:bigMagazine", "scopedRifle:bigMagazine", "lightGun:bigMagazine"],
      },
    );
    expect(text.length).toBeLessThanOrEqual(maxCopyBytes);
    const reply = await safeCopyRequest(new Request(url, { method: "POST", body: text, headers: { Origin: site } }), env);
    expect(reply!.headers.get("Set-Cookie")!.length).toBeLessThan(4096);
    expect(reply!.headers.get("Set-Cookie")).toMatch(/Path=\/safe-copy; Secure; HttpOnly; SameSite=Strict/);
  });

  it("answers nobody else's page and takes nothing that is no record", async () => {
    const ask = (init: RequestInit) => safeCopyRequest(new Request(url, init), env);
    expect((await ask({ headers: { Origin: "https://example.org" } }))!.status).toBe(403);
    expect((await ask({}))!.status).toBe(403);
    const headers = { Origin: site };
    expect((await ask({ headers }))!.status).toBe(204);
    expect((await ask({ headers: { ...headers, Cookie: "progress=%%%" } }))!.status).toBe(204);
    expect((await ask({ headers: { ...headers, Cookie: "progress=abc" } }))!.status).toBe(204);
    expect((await ask({ method: "POST", headers, body: "[]" }))!.status).toBe(400);
    expect((await ask({ method: "POST", headers, body: "x".repeat(maxCopyBytes + 1) }))!.status).toBe(413);
    expect((await ask({ method: "DELETE", headers }))!.status).toBe(405);
    expect(await safeCopyRequest(new Request(site), env)).toBeNull();
  });
});
